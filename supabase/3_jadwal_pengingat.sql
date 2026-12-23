-- Menjalankan pengingat Telegram tiap 5 menit. Pasang setelah Edge Function "pengingat" aktif.
-- Ganti KODE_PROYEK dan KUNCI_CRON (sama dengan secret CRON_SECRET).
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('pengingat-telegram', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://KODE_PROYEK.supabase.co/functions/v1/pengingat',
    headers := '{"Content-Type":"application/json","x-cron-secret":"KUNCI_CRON"}'::jsonb,
    body := '{}'::jsonb)
$$);
-- Jadwal lama yang memanggil "cron-schedule-reminder" perlu dihentikan. Lihat daftarnya:
select jobid, jobname, schedule, command from cron.job;
-- lalu: select cron.unschedule(NOMOR_JOBID);
