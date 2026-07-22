import { supabase } from './lib/supabaseClient';
import { isSameMonth, getHijriDate } from './lib/dateUtils';
import dotenv from "dotenv";
dotenv.config();

async function test() {
    const { data: users } = await supabase.from('profiles').select('id, email').limit(1);
    if (!users || users.length === 0) return console.log('no users');
    const user = users[0];
    console.log("User:", user.email);

    const { data: records } = await supabase.from('finance_records').select('*').eq('user_id', user.id).eq('type', 'expense');
    console.log(`Found ${records?.length} expense records`);
    
    let totalSpentG = 0;
    let totalSpentH = 0;
    
    const now = new Date();
    console.log("Now:", now.toISOString());
    console.log("Hijri Now:", getHijriDate(now));

    for (const r of records || []) {
        const sameG = isSameMonth(r.date, 'gregorian');
        const sameH = isSameMonth(r.date, 'hijri');
        console.log(`Record ${r.date} | Category: ${r.category} | Amount: ${r.amount} | SameG: ${sameG} | SameH: ${sameH}`);
        if (sameG) totalSpentG += r.amount;
        if (sameH) totalSpentH += r.amount;
    }
    
    console.log(`Total Spent (Gregorian): ${totalSpentG}`);
    console.log(`Total Spent (Hijri): ${totalSpentH}`);
}
test();
