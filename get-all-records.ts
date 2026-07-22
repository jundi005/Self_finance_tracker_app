import { supabase } from './lib/supabaseClient';
import dotenv from 'dotenv';
dotenv.config();

async function test() {
    const { data: records } = await supabase.from('finance_records').select('*').order('date', { ascending: false });
    if (!records) return;
    records.forEach(r => console.log(r.date, r.type, r.amount, r.category, r.notes));
}
test();
