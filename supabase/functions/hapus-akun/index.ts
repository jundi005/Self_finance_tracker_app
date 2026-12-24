import { createClient } from 'npm:@supabase/supabase-js@2';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const reply = (status: number, message: string) => Response.json({ message }, { status, headers: cors });

// Hanya menghapus akun pemilik token. Tidak menerima id pengguna dari luar.
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply(405, 'Tidak didukung');
  const { data, error } = await db.auth.getUser((req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, ''));
  if (error || !data.user) return reply(401, 'Sesi berakhir');
  const id = data.user.id;
  for (const ember of ['avatars', 'struk', 'bukti']) {
    const box = db.storage.from(ember);
    for (let i = 0; i < 50; i++) {
      const { data: files, error: e1 } = await box.list(id, { limit: 100 }); if (/not found/i.test(e1?.message ?? '') || (!e1 && !files?.length)) break;
      const e2 = e1 ?? (await box.remove(files!.map((f) => `${id}/${f.name}`))).error; if (e2) { console.error('hapus-akun', ember, e2.message); return reply(500, 'Berkas belum terhapus'); }
    }
  }
  const wipe = await db.rpc('_delete_user_data', { p_user: id }); if (wipe.error) { console.error('hapus-akun', wipe.error.message); return reply(500, 'Data belum terhapus'); }
  const del = await db.auth.admin.deleteUser(id); if (del.error) { console.error('hapus-akun', del.error.message); return reply(500, 'Akun belum terhapus'); }
  return reply(200, 'Akun terhapus');
});
