const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env' });

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY);

async function run() {
  const { error } = await supabase.rpc('execute_sql', {
    sql_statement: 'ALTER TABLE finance_records ADD COLUMN IF NOT EXISTS is_unbudgeted BOOLEAN DEFAULT false;'
  });
  if (error) {
    console.error('Error adding is_unbudgeted column:', error);
  } else {
    console.log('Successfully added is_unbudgeted column');
  }
}

run();
