import { createClient } from "@supabase/supabase-js";
import dotenv from 'dotenv';
dotenv.config();

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

async function test() {
    const { data, error } = await supabase
        .from('weekly_schedules')
        .select('*, schedule_time_blocks!inner(*)')
        .limit(2);
    console.log(error);
    console.dir(data, { depth: null });
}
test();
