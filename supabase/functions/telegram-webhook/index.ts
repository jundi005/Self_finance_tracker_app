import { createClient } from 'npm:@supabase/supabase-js@2';
import { answer, same, send, type Update } from '../_shared/bot.ts';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

Deno.serve(async (req) => {
  // Hanya Telegram yang tahu rahasia ini (dipasang otomatis oleh fungsi pengingat).
  const given = req.headers.get('x-telegram-bot-api-secret-token');
  if (!given) return new Response('Ditolak', { status: 401 });
  if (!(await same(given, Deno.env.get('TELEGRAM_WEBHOOK_SECRET')))) {
    const { data, error } = await db.from('_rahasia').select('isi').eq('nama', 'webhook').maybeSingle();
    if (error) return new Response('Gangguan', { status: 500 }); // Telegram mengirim ulang nanti
    if (!(await same(given, data?.isi))) return new Response('Ditolak', { status: 401 });
  }
  try {
    const update = (await req.json()) as Update;
    const text = await answer(db, update);
    if (text && update.message) await send(Deno.env.get('TELEGRAM_BOT_TOKEN')!, update.message.chat.id, text);
  } catch (e) { console.error('telegram-webhook', e instanceof Error ? e.message : 'galat'); }
  return new Response('ok');
});
