import { createClient } from 'npm:@supabase/supabase-js@2';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const reply = (status: number, message: string) => Response.json({ message }, { status, headers: cors });

// Super admin menghapus akun pengguna lain. Akun anggota tim dan akun sendiri tidak bisa dihapus dari sini.
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply(405, 'Tidak didukung');
  const { data, error } = await db.auth.getUser((req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, ''));
  if (error || !data.user) return reply(401, 'Sesi berakhir');
  const id = ((await req.json().catch(() => null)) as { id?: unknown } | null)?.id, aku = data.user.id;
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/.test(id) || id === aku) return reply(400, 'Pengguna tidak dikenal');
  const peran = await db.rpc('_peran', { p_user: aku }); if (peran.error || peran.data !== 'super') return reply(403, 'Khusus super admin');
  const p = await db.from('profiles').select('email,full_name,role').eq('id', id).maybeSingle();
  if (p.error || !p.data) return reply(404, 'Pengguna tidak ditemukan');
  if (p.data.role === 'admin') return reply(409, 'Keluarkan dari tim lebih dulu');
  for (const ember of ['avatars', 'struk', 'bukti']) {
    const box = db.storage.from(ember);
    for (let i = 0; i < 50; i++) {
      const { data: files, error: e1 } = await box.list(id, { limit: 100 }); if (/not found/i.test(e1?.message ?? '') || (!e1 && !files?.length)) break;
      const e2 = e1 ?? (await box.remove(files!.map((f) => `${id}/${f.name}`))).error; if (e2) { console.error('hapus-pengguna', ember, e2.message); return reply(500, 'Berkas belum terhapus'); }
    }
  }
  const wipe = await db.rpc('_delete_user_data', { p_user: id }); if (wipe.error) { console.error('hapus-pengguna', wipe.error.message); return reply(500, 'Data belum terhapus'); }
  const del = await db.auth.admin.deleteUser(id); if (del.error) { console.error('hapus-pengguna', del.error.message); return reply(500, 'Akun belum terhapus'); }
  await db.from('riwayat_admin').insert({ pelaku: aku, pelaku_nama: data.user.user_metadata?.full_name || data.user.email || 'Super admin', isi: 'menghapus akun satu pengguna' });
  return reply(200, 'Akun terhapus');
});
