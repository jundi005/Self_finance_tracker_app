// hapus-akun: tempel seluruh isinya di Supabase > Edge Functions > hapus-akun > index.ts, lalu Deploy. Matikan "Verify JWT".

// supabase/functions/hapus-akun/index.ts
import { createClient } from "npm:@supabase/supabase-js@2";
var db = createClient(Deno.env.get("SUPABASE_URL"), Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
var cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
var reply = (status, message) => Response.json({ message }, { status, headers: cors });
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply(405, "Tidak didukung");
  const { data, error } = await db.auth.getUser((req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, ""));
  if (error || !data.user) return reply(401, "Sesi berakhir");
  const id = data.user.id, box = db.storage.from("avatars");
  const { data: files } = await box.list(id);
  if (files?.length) await box.remove(files.map((f) => `${id}/${f.name}`));
  const wipe = await db.rpc("_delete_user_data", { p_user: id });
  if (wipe.error) {
    console.error("hapus-akun", wipe.error.message);
    return reply(500, "Data belum terhapus");
  }
  const del = await db.auth.admin.deleteUser(id);
  if (del.error) {
    console.error("hapus-akun", del.error.message);
    return reply(500, "Akun belum terhapus");
  }
  return reply(200, "Akun terhapus");
});
