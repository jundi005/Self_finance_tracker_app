import { supabase } from './lib/supabaseClient';

async function test() {
    const { data, error } = await supabase.from('finance_records').select('date').limit(1);
    console.log(data);
}
test();
