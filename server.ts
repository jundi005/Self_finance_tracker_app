
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Supabase Client (Admin/Service Role)
  // Note: We use process.env here. The user needs to provide these.
  const supabaseUrl = process.env.VITE_SUPABASE_URL || "";
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  app.use(express.json());

  // API Routes
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  app.post("/api/update-profile", async (req, res) => {
    const { userId, telegramChatId, telegramBotToken } = req.body;
    if (!userId) return res.status(400).json({ error: "Missing userId" });

    const { error } = await supabase
      .from("profiles")
      .update({ telegram_chat_id: telegramChatId, telegram_bot_token: telegramBotToken })
      .eq("id", userId);

    if (error) {
      console.error("Error updating profile:", error);
      return res.status(500).json({ error: error.message });
    }
    res.json({ success: true });
  });

  // Telegram Webhook Handler
  app.post("/api/telegram-webhook", async (req, res) => {
    const update = req.body;
    console.log("Received Telegram Update:", JSON.stringify(update));

    if (update.message && update.message.text) {
      const chatId = update.message.chat.id.toString();
      const text = update.message.text.trim();

      try {
        // 1. Find user by telegram_chat_id
        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("id")
          .eq("telegram_chat_id", chatId)
          .single();

        if (profileError || !profile) {
          console.error("User not found for chat id:", chatId);
          return res.status(200).send("OK"); // Respond OK to Telegram to stop retries
        }

        const userId = profile.id;

        // 2. Parse command
        // Patterns: 
        // "ide: My new idea"
        // "todo: Buy groceries"
        // "agenda: Meeting tomorrow"
        
        const lowerText = text.toLowerCase();
        
        if (lowerText.startsWith("ide:") || lowerText.startsWith("idea:")) {
          const content = text.split(":").slice(1).join(":").trim();
          if (content) {
            await supabase.from("ideas").insert({
              user_id: userId,
              title: content,
              is_checked: false
            });
          }
        } else if (lowerText.startsWith("todo:")) {
          const content = text.split(":").slice(1).join(":").trim();
          if (content) {
            await supabase.from("todos").insert({
              user_id: userId,
              text: content,
              is_completed: false
            });
          }
        } else if (lowerText.startsWith("agenda:")) {
          const content = text.split(":").slice(1).join(":").trim();
          if (content) {
            await supabase.from("agendas").insert({
              user_id: userId,
              name: content
            });
          }
        } else {
            // Default: save as a Todo if no prefix
            await supabase.from("todos").insert({
                user_id: userId,
                text: text,
                is_completed: false
            });
        }

      } catch (err) {
        console.error("Error processing telegram webhook:", err);
      }
    }

    res.status(200).send("OK");
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*all", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  

// Background Notification Polling
const notifiedKeys = new Set();

async function checkNotifications() {
    try {
        const now = new Date();
        const dateStr = now.toLocaleDateString('en-CA');
        const currentDay = now.getDay();
        
        // Fetch users with telegram config
        const { data: users, error: usersError } = await supabase
            .from('profiles')
            .select('id, telegram_chat_id, telegram_bot_token')
            .not('telegram_chat_id', 'is', null)
            .not('telegram_bot_token', 'is', null);
            
        if (usersError || !users) return;
        
        for (const user of users) {
            const userId = user.id;
            const chatId = user.telegram_chat_id;
            const botToken = user.telegram_bot_token;
            
            if (!chatId || !botToken) continue;
            
            const sendMsg = async (text) => {
                try {
                    await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML' })
                    });
                } catch (e) {
                    console.error("Failed to send telegram msg:", e);
                }
            };

            // 1. Check Schedules
            const { data: schedules } = await supabase
                .from('weekly_schedules')
                .select('*, schedule_time_blocks!inner(*)')
                .eq('user_id', userId)
                .eq('day_of_week', currentDay);

            if (schedules && schedules.length > 0) {
                const { data: completedSchedules } = await supabase
                    .from('daily_schedule_logs')
                    .select('schedule_id')
                    .eq('date', dateStr)
                    .eq('is_completed', true);
                    
                const completedSet = new Set(completedSchedules?.map(s => s.schedule_id) || []);

                for (const sched of schedules) {
                    if (completedSet.has(sched.id)) continue;
                    if (!sched.schedule_time_blocks.notification_time) continue;

                    const [sHour, sMin] = sched.schedule_time_blocks.notification_time.split(':').map(Number);
                    if (now.getHours() === sHour && now.getMinutes() >= sMin && now.getMinutes() < sMin + 5) {
                        const key = `sched_${sched.id}_${dateStr}`;
                        if (!notifiedKeys.has(key)) {
                            notifiedKeys.add(key);
                            await sendMsg(`<b>Jadwal: ${sched.activity_name}</b>\n\nWaktunya untuk jadwal ini sekarang!`);
                        }
                    }
                }
            }
            
            // 2. Check Todos
            const { data: todos } = await supabase
                .from('todos')
                .select('*')
                .eq('user_id', userId)
                .eq('is_completed', false)
                .not('due_date', 'is', null)
                .not('reminder_time', 'is', null);

            if (todos) {
                for (const todo of todos) {
                    const dueDateTime = new Date(`${todo.due_date}T${todo.reminder_time}`);
                    const diffMins = (dueDateTime.getTime() - now.getTime()) / 60000;
                    
                    if (diffMins > 0 && diffMins <= 6) {
                        const key = `todo_${todo.id}_${dateStr}`;
                        if (!notifiedKeys.has(key)) {
                            notifiedKeys.add(key);
                            await sendMsg(`<b>Tugas Segera: ${todo.text}</b>\n\nAkan jatuh tempo dalam 5 menit!`);
                        }
                    }
                }
            }
        }
    } catch (err) {
        console.error("Error in checkNotifications:", err);
    }
}

setInterval(checkNotifications, 60000);
// End Polling

app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
