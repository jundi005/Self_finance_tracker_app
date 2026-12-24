-- Menjalankan pengingat tiap 5 menit. Sudah termasuk di 2_perbarui.sql; pakai berkas ini hanya untuk pemasangan baru.
-- Bila proyek Supabase berbeda, ganti kode "nktuilefqcwkuixesfup".
-- Jadwal pengingat tiap 5 menit. Tidak apa-apa dijalankan sebelum fungsi server dipasang.
do $jadwal$
begin
  create extension if not exists pg_cron;
  create extension if not exists pg_net;
  perform cron.schedule('pengingat-kashari', '*/5 * * * *', $isi$
    select net.http_post(url := 'https://nktuilefqcwkuixesfup.supabase.co/functions/v1/pengingat', timeout_milliseconds := 60000,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select r.isi from public._rahasia r where r.nama = 'cron')), body := '{}'::jsonb)
  $isi$);
exception when others then raise notice 'Jadwal belum terpasang: %', sqlerrm;
end $jadwal$;

-- Riwayat jadwal dibatasi 3 hari, supaya database tidak membengkak.
do $bersih$
begin
  if to_regclass('cron.job_run_details') is null then raise notice 'pg_cron belum terpasang'; return; end if;
  delete from cron.job_run_details where start_time < now() - interval '3 days';
  perform cron.schedule('bersihkan-riwayat-jadwal', '17 3 * * *', $isi$delete from cron.job_run_details where start_time < now() - interval '3 days'$isi$);
exception when others then raise notice 'Pembersih belum terpasang: %', sqlerrm;
end $bersih$;

-- Lihat semua jadwal. Yang memanggil "cron-schedule-reminder" milik versi lama: select cron.unschedule(NOMOR_JOBID);
select jobid, jobname, schedule from cron.job;
