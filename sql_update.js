const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

async function run() {
    const { error } = await supabase.rpc('exec_sql', { 
        query: `
        ALTER TABLE profiles ADD COLUMN IF NOT EXISTS telegram_chat_id TEXT;
        ALTER TABLE profiles ADD COLUMN IF NOT EXISTS telegram_bot_token TEXT;
        `
    });
    
    // If exec_sql doesn't exist, we can't do this from node. We have to update CreateUser.tsx and ask user to run it.
}
run();
