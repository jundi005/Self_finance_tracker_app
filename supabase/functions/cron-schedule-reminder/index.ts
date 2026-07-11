// @ts-nocheck
declare const Deno: any;
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3"

Deno.serve(async (req) => {
    try {
        const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
        const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
        const supabase = createClient(supabaseUrl, supabaseServiceKey)

        const options = { timeZone: 'Asia/Jakarta', hour12: false } as const;
        const formatter = new Intl.DateTimeFormat('en-US', { ...options, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
        
        const parts = formatter.formatToParts(new Date());
        const getPart = (type: string) => parts.find(p => p.type === type)?.value;
        
        const year = getPart('year');
        const month = getPart('month');
        const day = getPart('day');
        const hour = parseInt(getPart('hour') || '0', 10);
        const minute = parseInt(getPart('minute') || '0', 10);
        
        const dateStr = `${year}-${month}-${day}`;
        const jktDate = new Date(`${year}-${month}-${day}T00:00:00Z`);
        const currentDay = jktDate.getDay();

        console.log(`Running schedule check for ${dateStr} ${hour}:${minute}`);

        // Fetch users with telegram config
        const { data: users, error: usersError } = await supabase
            .from('profiles')
            .select('id, telegram_chat_id, telegram_bot_token')
            .not('telegram_chat_id', 'is', null)
            .not('telegram_bot_token', 'is', null);

        if (usersError || !users) {
            console.error("No users found or error:", usersError);
            return new Response("OK", { status: 200 });
        }

        for (const user of users) {
            const userId = user.id;
            const chatId = user.telegram_chat_id;
            const botToken = user.telegram_bot_token;
            
            if (!chatId || !botToken) continue;
            
            const sendMsg = async (text: string) => {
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
                    
                    // Trigger exactly when the minute matches
                    if (hour === sHour && minute === sMin) {
                        await sendMsg(`<b>Jadwal: ${sched.activity_name}</b>\n\nWaktunya untuk jadwal ini sekarang!`);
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
                    if (todo.due_date === dateStr && todo.reminder_time) {
                        const [tHour, tMin] = todo.reminder_time.split(':').map(Number);
                        const currentTotalMins = hour * 60 + minute;
                        const targetTotalMins = tHour * 60 + tMin;
                        
                        const diffMins = targetTotalMins - currentTotalMins;
                        
                        // Let's remind exactly at 5 minutes before or exactly on time
                        if (diffMins === 5) {
                            await sendMsg(`<b>Tugas Segera: ${todo.text}</b>\n\nAkan jatuh tempo dalam 5 menit!`);
                        } else if (diffMins === 0) {
                            await sendMsg(`<b>Tugas Waktunya: ${todo.text}</b>\n\nJatuh tempo sekarang!`);
                        }
                    }
                }
            }
        }

        return new Response("OK", { status: 200 })
    } catch (err) {
        console.error("Error in checkNotifications:", err)
        return new Response("Internal Server Error", { status: 500 })
    }
})
