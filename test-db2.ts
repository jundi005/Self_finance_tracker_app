import { supabase } from './lib/supabaseClient';
import dotenv from 'dotenv';
dotenv.config();
async function test() {
    const { data, error } = await supabase.from('finance_records').select('date, created_at').limit(5);
    console.log(data);
}
test();
