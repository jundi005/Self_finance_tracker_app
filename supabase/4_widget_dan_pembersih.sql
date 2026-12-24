-- Pembaruan Kashari: sambungan widget HP dan pembersih riwayat jadwal.
-- Jalankan sesudah 2_perbarui.sql, seluruh isinya sekaligus, di Supabase > SQL Editor. Aman dijalankan ulang.
-- Pengujian memakai akun tiruan dan selalu dibatalkan. Hasil yang benar: 6 baris LOLOS.
begin;

-- ---------------------------------------------------------------------
-- 9. WIDGET HP
-- Widget memegang kunci sendiri yang hanya bisa membaca tugas dan rutinitas, mencentangnya, dan melihat total saldo.
-- Yang disimpan di sini hanya sidik kuncinya, bukan kuncinya.
-- ---------------------------------------------------------------------
create table if not exists widget_devices (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  name text not null default 'HP Android', token_hash text not null unique, created_at timestamptz not null default now(), last_used timestamptz not null default now()
);
create index if not exists widget_devices_user on widget_devices (user_id);
-- Kode sekali pakai, berlaku 5 menit. "challenge" memastikan hanya aplikasi yang memintanya yang bisa menukarnya.
create table if not exists widget_codes (code_hash text primary key, user_id uuid not null references auth.users(id) on delete cascade, device_id uuid not null, name text not null, challenge text not null, expires_at timestamptz not null);
alter table widget_devices enable row level security; alter table widget_codes enable row level security;
revoke all on widget_devices, widget_codes from anon, authenticated;
grant all on widget_devices, widget_codes to service_role;
grant select (id, name, created_at, last_used), delete on widget_devices to authenticated;
drop policy if exists milik on widget_devices; create policy milik on widget_devices for all to authenticated using (user_id = (select auth.uid()));

create or replace function _sidik(p text) returns text language sql immutable set search_path = public as $$ select encode(sha256(convert_to(p, 'UTF8')), 'hex') $$;
create or replace function _acak() returns text language sql volatile set search_path = public as $$ select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') $$;

create or replace function create_widget_code(p_challenge text, p_name text default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare k text := _acak(); d uuid := gen_random_uuid();
begin
  if auth.uid() is null then raise exception 'BELUM_MASUK'; end if;
  if p_challenge is null or p_challenge !~ '^[0-9a-f]{64}$' then raise exception 'Permintaan tidak dikenal. Ulangi dari widget'; end if;
  delete from widget_codes where user_id = auth.uid() or expires_at < now();
  insert into widget_codes values (_sidik(k), auth.uid(), d, coalesce(nullif(left(trim(p_name), 40), ''), 'HP Android'), p_challenge, now() + interval '5 minutes');
  return jsonb_build_object('kode', k, 'id', d);
end $$;
create or replace function widget_claim(p_code text, p_verifier text) returns text language plpgsql security definer set search_path = public as $$
declare c record; t text := _acak();
begin
  delete from widget_codes where code_hash = _sidik(p_code) and expires_at > now() returning * into c;
  if not found or c.challenge <> _sidik(p_verifier) then return null; end if;
  insert into widget_devices (id, user_id, name, token_hash) values (c.device_id, c.user_id, c.name, _sidik(t));
  delete from widget_devices where user_id = c.user_id and id not in (select id from widget_devices where user_id = c.user_id order by last_used desc limit 5);
  return t;
end $$;
create or replace function _widget_user(p_token text) returns uuid language sql stable security definer set search_path = public as $$ select user_id from widget_devices where token_hash = _sidik(p_token) $$;

-- Tanpa hasil (null) berarti sambungan sudah diputus.
create or replace function widget_data(p_token text) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := _widget_user(p_token); h date;
begin
  if u is null then return null; end if;
  update widget_devices set last_used = now() where token_hash = _sidik(p_token) and last_used < now() - interval '1 hour';
  select (now() at time zone timezone)::date into h from user_settings where user_id = u;
  h := coalesce(h, (now() at time zone 'Asia/Jakarta')::date);
  return jsonb_build_object('hari', h, 'aktif', _has_access(u),
    'jumlah', (select count(*) from todos where user_id = u and not coalesce(is_completed, false)),
    'terlambat', (select count(*) from todos where user_id = u and not coalesce(is_completed, false) and due_date::date < h),
    'tugas', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'nama', left(x.text, 120), 'sisa', x.sisa) order by x.no), '[]') from
      (select id, text, due_date::date - h as sisa, row_number() over (order by due_date nulls last, created_at) as no from todos where user_id = u and not coalesce(is_completed, false) order by no limit 20) x),
    'rutinitas', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'nama', left(r.name, 120), 'jam', to_char(r.time, 'HH24.MI'), 'selesai', exists (select 1 from routine_logs g where g.routine_id = r.id
        and g.log_date = case when r.frequency = 'monthly' then date_trunc('month', h)::date else h end)) order by r.time nulls last, r.created_at), '[]')
      from routines r where r.user_id = u and r.is_active and ((r.frequency = 'daily' and (r.days is null or extract(dow from h)::int = any (r.days)))
        or (r.frequency = 'weekly' and r.days is not null and extract(dow from h)::int = any (r.days))
        or (r.frequency = 'monthly' and r.day_of_month is not null and extract(day from h) = least(r.day_of_month, extract(day from date_trunc('month', h) + interval '1 month - 1 day'))))));
end $$;
-- Saldo hanya diminta saat tombol mata ditekan.
create or replace function widget_saldo(p_token text) returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(sum(w.balance), 0) from (select _widget_user(p_token) as id) u left join wallet_accounts w on w.user_id = u.id and not coalesce(w.is_archived, false) where u.id is not null having count(u.id) > 0
$$;
create or replace function widget_centang(p_token text, p_jenis text, p_id uuid, p_selesai boolean, p_hari date) returns text language plpgsql security definer set search_path = public as $$
declare u uuid := _widget_user(p_token); r record; d date;
begin
  if u is null then return 'putus'; end if;
  if not _has_access(u) then return 'habis'; end if;
  if p_jenis = 'tugas' then update todos set is_completed = p_selesai where id = p_id and user_id = u; return 'ok'; end if;
  if p_hari is null or abs(p_hari - current_date) > 7 then return 'ok'; end if; -- centang lama yang baru terkirim tidak dipakai lagi
  select * into r from routines where id = p_id and user_id = u; if not found then return 'ok'; end if;
  d := case when r.frequency = 'monthly' then date_trunc('month', p_hari)::date else p_hari end;
  if p_selesai then insert into routine_logs (routine_id, user_id, log_date) values (p_id, u, d) on conflict do nothing;
  else delete from routine_logs where routine_id = p_id and user_id = u and log_date = d; end if;
  return 'ok';
end $$;

do $$
declare f record;
begin
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace
      and proname in ('_sidik','_acak','_widget_user','create_widget_code','widget_claim','widget_data','widget_saldo','widget_centang') loop
    execute 'revoke all on function ' || f.sig || ' from public, anon, authenticated';
    execute 'grant execute on function ' || f.sig || ' to service_role';
    if f.proname = 'create_widget_code' then execute 'grant execute on function ' || f.sig || ' to authenticated'; end if;
    -- Dipanggil widget tanpa sesi masuk; pengamannya adalah kunci widget sepanjang 64 karakter.
    if f.proname like 'widget\_%' then execute 'grant execute on function ' || f.sig || ' to anon, authenticated'; end if;
  end loop;
end $$;

notify pgrst, 'reload schema';
commit;

-- Riwayat jadwal dibatasi 3 hari, supaya database tidak membengkak.
do $bersih$
begin
  if to_regclass('cron.job_run_details') is null then raise notice 'pg_cron belum terpasang'; return; end if;
  delete from cron.job_run_details where start_time < now() - interval '3 days';
  perform cron.schedule('bersihkan-riwayat-jadwal', '17 3 * * *', $isi$delete from cron.job_run_details where start_time < now() - interval '3 days'$isi$);
exception when others then raise notice 'Pembersih belum terpasang: %', sqlerrm;
end $bersih$;

create or replace function pg_temp.uji_widget() returns table (nomor int, pemeriksaan text, hasil text) language plpgsql set search_path = public as $uji$
declare u uuid := gen_random_uuid(); r uuid; t uuid; k jsonb; tok text; ver text := 'penguji'; c text[] := '{}'; d jsonb; h date := (now() at time zone 'Asia/Jakarta')::date;
begin
  begin
    insert into auth.users (id, email) values (u, 'uji-' || u || '@contoh.invalid');
    perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true); perform set_config('request.jwt.claim.sub', u::text, true);
    perform create_wallet(gen_random_uuid(), 'Tunai', 'cash', 75000);
    insert into todos (user_id, text, due_date) values (u, 'Terlambat', h - 2) returning id into t; insert into todos (user_id, text) values (u, 'Tanpa tenggat');
    insert into routines (user_id, name, frequency, time) values (u, 'Murajaah', 'daily', '16:00') returning id into r;
    k := create_widget_code(_sidik(ver), 'HP uji');
    c := c || ('Kode widget tidak bisa ditukar pihak lain|' || case when widget_claim(k->>'kode', 'salah') is null then 'LOLOS' else 'GAGAL' end);
    k := create_widget_code(_sidik(ver), 'HP uji'); tok := widget_claim(k->>'kode', ver);
    c := c || ('Hubungkan widget|' || case when length(tok) = 64 and widget_claim(k->>'kode', ver) is null then 'LOLOS' else 'GAGAL' end);
    d := widget_data(tok);
    c := c || ('Isi widget|' || case when (d->>'jumlah') || (d->>'terlambat') || (d->'tugas'->0->>'nama') || (d->'tugas'->0->>'sisa') || (d->'rutinitas'->0->>'jam') || widget_saldo(tok)::int = '21Terlambat-216.0075000' then 'LOLOS' else 'GAGAL: ' || d::text end);
    perform widget_centang(tok, 'tugas', t, true, h); perform widget_centang(tok, 'rutinitas', r, true, h); d := widget_data(tok);
    c := c || ('Centang dari widget|' || case when d->>'jumlah' = '1' and d->'rutinitas'->0->>'selesai' = 'true' then 'LOLOS' else 'GAGAL: ' || d::text end);
    delete from widget_devices where user_id = u;
    c := c || ('Widget diputus|' || case when widget_data(tok) is null and widget_saldo(tok) is null and widget_centang(tok, 'tugas', t, false, h) = 'putus' then 'LOLOS' else 'GAGAL' end);
    raise exception 'BATALKAN_UJI';
  exception when others then if sqlerrm <> 'BATALKAN_UJI' then c := c || ('Pengujian terhenti|GAGAL: ' || sqlerrm); end if;
  end;
  return query select x.n::int, split_part(x.v, '|', 1), substr(x.v, strpos(x.v, '|') + 1) from unnest(c) with ordinality x(v, n);
end $uji$;
select * from pg_temp.uji_widget()
union all select 6, 'Pembersih riwayat jadwal', case when to_regclass('cron.job') is null then 'BELUM: pg_cron tidak tersedia' else (xpath('/row/n/text()', query_to_xml($q$select case when count(*) filter (where jobname = 'bersihkan-riwayat-jadwal') = 1 then 'LOLOS' else 'BELUM terpasang' end
  || '. Jadwal yang ada: ' || string_agg(jobname, ', ' order by jobid) || '. Ukuran riwayat: ' || pg_size_pretty(pg_total_relation_size('cron.job_run_details')) as n from cron.job$q$, false, true, '')))[1]::text end
order by 1;
