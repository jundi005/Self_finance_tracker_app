import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";
dotenv.config();

const supabaseUrl = process.env.VITE_SUPABASE_URL || "";
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function run() {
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

    console.log("Date:", dateStr, "Day:", currentDay, "Time:", hour, minute);

    const { data: users, error: usersError } = await supabase
        .from('profiles')
        .select('id, telegram_chat_id, telegram_bot_token')
        .not('telegram_chat_id', 'is', null)
        .not('telegram_bot_token', 'is', null);

    console.log("Users:", users?.length);

    if (usersError || !users) return;

    for (const user of users) {
        const { data: schedules, error: schedError } = await supabase
            .from('weekly_schedules')
            .select('*, schedule_time_blocks!inner(*)')
            .eq('user_id', user.id)
            .eq('day_of_week', currentDay);

        console.log("Schedules for user:", schedules?.length);
        console.log("Schedules details:", JSON.stringify(schedules, null, 2));
    }
}
run();
