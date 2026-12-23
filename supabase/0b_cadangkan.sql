-- Menyalin semua tabel aplikasi ke tempat terpisah ("cadangan") sebelum memasang versi baru.
-- Tidak mengubah tabel asli, dan tidak bisa dibaca dari aplikasi. Bila sudah pernah dijalankan, salinan pertama dipertahankan.
create schema if not exists cadangan;
revoke all on schema cadangan from public, anon, authenticated;
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('create table if not exists cadangan.%I as table public.%I', t, t);
  end loop;
end $$;
select tablename as sudah_dicadangkan from pg_tables where schemaname = 'cadangan' order by 1;
