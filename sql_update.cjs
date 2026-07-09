const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

async function run() {
    const { error, data } = await supabase.rpc('exec_sql', { 
        query: `
        ALTER TABLE profiles ADD COLUMN IF NOT EXISTS telegram_chat_id TEXT;
        ALTER TABLE profiles ADD COLUMN IF NOT EXISTS telegram_bot_token TEXT;
        `
    });
    console.log(error || data || "Done");
}
run();
