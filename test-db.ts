import { supabase } from './lib/supabaseClient';
import dotenv from 'dotenv';
dotenv.config();

async function run() {
    const { data: records } = await supabase.from('finance_records').select('*');
    if (!records) return console.log('no records');
    
    console.log("Records:");
    records.forEach(r => console.log(r.date, r.category, r.amount, r.type));
}
run();
