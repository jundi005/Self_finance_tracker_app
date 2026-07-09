const fs = require('fs');

let code = fs.readFileSync('server.ts', 'utf-8');

// Add to /api/update-profile
code = code.replace(
  /const \{ userId, telegramChatId \} = req.body;/,
  `const { userId, telegramChatId, telegramBotToken } = req.body;`
);

code = code.replace(
  /\.update\(\{ telegram_chat_id: telegramChatId \}\)/,
  `.update({ telegram_chat_id: telegramChatId, telegram_bot_token: telegramBotToken })`
);

// Add Polling Logic
const pollingLogic = `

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
                    await fetch(\`https://api.telegram.org/bot\${botToken}/sendMessage\`, {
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
                        const key = \`sched_\${sched.id}_\${dateStr}\`;
                        if (!notifiedKeys.has(key)) {
                            notifiedKeys.add(key);
                            await sendMsg(\`<b>Jadwal: \${sched.activity_name}</b>\\n\\nWaktunya untuk jadwal ini sekarang!\`);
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
                    const dueDateTime = new Date(\`\${todo.due_date}T\${todo.reminder_time}\`);
                    const diffMins = (dueDateTime.getTime() - now.getTime()) / 60000;
                    
                    if (diffMins > 0 && diffMins <= 6) {
                        const key = \`todo_\${todo.id}_\${dateStr}\`;
                        if (!notifiedKeys.has(key)) {
                            notifiedKeys.add(key);
                            await sendMsg(\`<b>Tugas Segera: \${todo.text}</b>\\n\\nAkan jatuh tempo dalam 5 menit!\`);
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

app.listen`;

code = code.replace(/app\.listen/, pollingLogic);
fs.writeFileSync('server.ts', code);
console.log('Updated server.ts');
