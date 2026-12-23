import { createClient } from 'npm:@supabase/supabase-js@2';
import { same, send } from '../_shared/bot.ts';
import { monthOf, todayIn } from '../_shared/kalender.ts';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

Deno.serve(async (req) => {
  if (!(await same(req.headers.get('x-cron-secret'), Deno.env.get('CRON_SECRET')))) return new Response('Ditolak', { status: 401 });
  const h = monthOf(todayIn('Asia/Jakarta'), 'hijri');
  const { data, error } = await db.rpc('_due_reminders', { p_hijri_month: h.month, p_hijri_year: h.year, p_hijri_start: h.start });
  if (error) { console.error('pengingat', error.message); return new Response('Gagal', { status: 500 }); }
  let sent = 0;
  for (const r of data as { user_id: string; chat_id: string; key: string; message: string }[]) {
    // Ditandai lebih dulu, supaya dua jadwal yang bertabrakan tidak mengirim dua kali.
    const mark = await db.from('reminder_log').insert({ user_id: r.user_id, key: r.key }); if (mark.error) continue;
    const res = await send(Deno.env.get('TELEGRAM_BOT_TOKEN')!, r.chat_id, r.message).catch(() => null);
    if (res?.ok) sent++;
    else if (res?.status === 403) await db.from('telegram_links').update({ reminders: false }).eq('user_id', r.user_id); // pengguna memblokir bot
    else await db.from('reminder_log').delete().eq('user_id', r.user_id).eq('key', r.key); // dicoba lagi 5 menit kemudian
    await new Promise((ok) => setTimeout(ok, 40)); // batas Telegram: 30 pesan per detik
  }
  await db.from('reminder_log').delete().lt('sent_at', new Date(Date.now() - 60 * 864e5).toISOString());
  return Response.json({ terkirim: sent });
});
