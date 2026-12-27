-- Kashari: super admin, paket, widget, dan email langganan, 27 Desember 2026.
-- Isi: tim admin dengan tiga peran, masa aktif bebas, nonaktifkan akun, paket sendiri, ringkasan pendapatan, widget yang bisa digulir, dan daftar email.
-- Cara: buka Supabase, SQL Editor, New query, tempel seluruh isi berkas ini, lalu Run. Aman dijalankan lebih dari sekali.
-- Bila ada galat, tidak ada yang berubah. Di akhir muncul tabel pemeriksaan; semuanya harus LOLOS.
begin;
-- ---------------------------------------------------------------------
-- 14. TIM ADMIN, PENGELOLAAN PENGGUNA, PAKET, DAN EMAIL
-- ---------------------------------------------------------------------
-- role 'admin' berarti anggota tim. "peran" menentukan izinnya; kosong berarti super, supaya admin lama tidak terkunci.
alter table profiles add column if not exists peran text check (peran in ('super','admin','petugas')), add column if not exists nonaktif_sejak timestamptz,
  add column if not exists harga_khusus jsonb not null default '{}', add column if not exists terakhir_dibuka timestamptz;
update profiles set peran = 'super' where role = 'admin' and peran is null;
grant select (peran, nonaktif_sejak, terakhir_dibuka) on profiles to authenticated;
revoke update on profiles from authenticated; drop policy if exists admin_ubah on profiles;
-- Dibaca aplikasi untuk mengetahui bahwa halaman admin yang baru sudah bisa dipakai.
alter table app_settings add column if not exists versi int not null default 8;

create table if not exists catatan_admin (user_id uuid primary key references auth.users(id) on delete cascade, isi text not null check (length(isi) <= 1000), diubah timestamptz not null default now());
create table if not exists riwayat_admin (
  id bigint generated always as identity primary key, waktu timestamptz not null default now(), pelaku uuid, pelaku_nama text not null default '',
  sasaran uuid, sasaran_nama text not null default '', isi text not null, rinci text not null default ''
);
create index if not exists riwayat_admin_waktu on riwayat_admin (waktu desc); create index if not exists riwayat_admin_sasaran on riwayat_admin (sasaran);
-- Pendapatan dari akun yang sudah dihapus: hanya jumlah per bulan, tanpa nama.
create table if not exists pendapatan_arsip (bulan date primary key, jumlah numeric not null default 0, banyak int not null default 0);
create table if not exists paket (
  id text primary key check (id ~ '^[a-z0-9]{1,20}$'), nama text not null check (length(trim(nama)) between 1 and 40), lama int not null check (lama between 1 and 3650), satuan text not null check (satuan in ('hari','bulan')),
  harga numeric not null check (harga between 1 and 1000000000 and harga = trunc(harga)), harga_promo numeric check (harga_promo > 0 and harga_promo < harga and harga_promo = trunc(harga_promo)),
  keterangan text not null default '' check (length(keterangan) <= 80), tampil boolean not null default true, paling_hemat boolean not null default false, created_at timestamptz not null default now(),
  check (satuan = 'hari' or lama <= 120)
);
create unique index if not exists paket_paling_hemat on paket (paling_hemat) where paling_hemat;
insert into paket (id, nama, lama, satuan, harga, harga_promo, keterangan)
  select 'month', 'Bulanan', 1, 'bulan', greatest(monthly_price, 1), case when promo_monthly > 0 and promo_monthly < monthly_price then promo_monthly end, 'Bisa berhenti kapan saja' from app_settings
  union all select 'year', 'Tahunan', 12, 'bulan', greatest(yearly_price, 1), case when promo_yearly > 0 and promo_yearly < yearly_price then promo_yearly end, '' from app_settings on conflict do nothing;
-- Harga yang sudah dijanjikan dipindah ke satu tempat untuk semua paket.
update profiles set harga_khusus = jsonb_strip_nulls(jsonb_build_object('month', kunci_bulanan, 'year', kunci_tahunan)) where harga_khusus = '{}' and (kunci_bulanan is not null or kunci_tahunan is not null);
alter table payments drop constraint if exists payments_plan_check; alter table payments drop constraint if exists payments_plan_wajar; alter table payments add constraint payments_plan_wajar check (length(plan) <= 20);
alter table payment_requests drop constraint if exists payment_requests_plan_check; alter table payment_requests drop constraint if exists payment_requests_plan_wajar; alter table payment_requests add constraint payment_requests_plan_wajar check (length(plan) <= 20);

-- Izin
create or replace function _peran(p_user uuid) returns text language sql stable security definer set search_path = public, pg_temp as $$ select case when role = 'admin' then coalesce(peran, 'super') end from profiles where id = p_user $$;
create or replace function is_admin() returns boolean language sql stable security definer set search_path = public, pg_temp as $$ select _peran(auth.uid()) is not null $$;
create or replace function boleh(p_peran text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(case p_peran when 'super' then _peran(auth.uid()) = 'super' when 'admin' then _peran(auth.uid()) in ('super','admin') when 'petugas' then _peran(auth.uid()) is not null end, false) $$;
create or replace function _minta(p_peran text) returns void language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not is_admin() then raise exception 'Khusus admin'; end if;
  if not boleh(p_peran) then raise exception 'Peran Anda tidak diizinkan melakukan ini'; end if;
end $$;
create or replace function _has_access(p_user uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from profiles where id = p_user and nonaktif_sejak is null and (
    role = 'admin'
    or (status = 'premium' and (premium_ends_at is null or premium_ends_at > now()))
    or (coalesce(status, 'trial') <> 'premium' and trial_ends_at > now())))
$$;
do $$ declare t text; begin
  foreach t in array array['catatan_admin','riwayat_admin','pendapatan_arsip','paket'] loop
    execute format('alter table %I enable row level security', t); execute format('revoke all on %I from anon, authenticated', t); execute format('grant all on %I to service_role', t);
  end loop; end $$;
grant select on riwayat_admin, paket to authenticated; grant select on paket to anon;
drop policy if exists baca on riwayat_admin; create policy baca on riwayat_admin for select to authenticated using ((select boleh('super')));
drop policy if exists baca on paket; create policy baca on paket for select to authenticated using (tampil or (select is_admin()) or id in (select p.plan from payments p where p.user_id = (select auth.uid())) or id in (select q.plan from payment_requests q where q.user_id = (select auth.uid())));
drop policy if exists umum on paket; create policy umum on paket for select to anon using (tampil);
drop policy if exists baca on profiles; create policy baca on profiles for select to authenticated using (id = (select auth.uid()) or (select boleh('admin')));
drop policy if exists baca on payments; create policy baca on payments for select to authenticated using (user_id = (select auth.uid()) or (select boleh('super')));
drop policy if exists admin_ubah on app_settings; create policy admin_ubah on app_settings for update to authenticated using ((select boleh('super'))) with check ((select boleh('super')));

create or replace function _rp(n numeric) returns text language sql immutable set search_path = public, pg_temp as $$ select 'Rp' || replace(to_char(n, 'FM999,999,999,999,990'), ',', '.') $$;
create or replace function _tgl(t timestamptz) returns text language sql stable set search_path = public, pg_temp as $$
  select extract(day from x)::int || ' ' || (array['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'])[extract(month from x)::int] || ' ' || extract(year from x)::int from (select t at time zone 'Asia/Jakarta' as x) y $$;
create or replace function _sebut(p_user uuid) returns text language sql stable security definer set search_path = public, pg_temp as $$ select coalesce(nullif(trim(full_name), ''), email, 'Pengguna') from profiles where id = p_user $$;
-- "{n}" di dalam isi diganti nama sasaran saat ditampilkan, supaya namanya bisa dihapus bersama akunnya.
create or replace function _catat(p_sasaran uuid, p_isi text, p_rinci text default '') returns void language sql security definer set search_path = public, pg_temp as $$
  insert into riwayat_admin (pelaku, pelaku_nama, sasaran, sasaran_nama, isi, rinci) values (auth.uid(), coalesce(_sebut(auth.uid()), 'Sistem'), p_sasaran, coalesce(_sebut(p_sasaran), ''), p_isi, left(coalesce(p_rinci, ''), 500)) $$;

-- Paket dan harga. Paket 'month' dan 'year' juga tersalin ke app_settings, karena dipakai halaman depan.
create or replace function _promo_aktif(a app_settings) returns boolean language sql stable set search_path = public, pg_temp as $$ select coalesce(a.promo_until >= (now() at time zone 'Asia/Jakarta')::date, false) $$;
create or replace function _harga(p_user uuid, p_plan text) returns numeric language sql stable security definer set search_path = public, pg_temp as $$
  select least(k.harga, case when _promo_aktif(a) then k.harga_promo end, (p.harga_khusus->>p_plan)::numeric) from app_settings a join paket k on k.id = p_plan left join profiles p on p.id = p_user $$;
create or replace function my_prices() returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('month', _harga(auth.uid(), 'month'), 'year', _harga(auth.uid(), 'year'), 'tetap', exists (select 1 from profiles where id = auth.uid() and harga_khusus <> '{}'),
    'khusus', (select harga_khusus from profiles where id = auth.uid()), 'harga', (select jsonb_object_agg(id, _harga(auth.uid(), id)) from paket where tampil)) $$;
create or replace function _kunci_harga() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare a app_settings;
begin
  select * into a from app_settings limit 1;
  if _promo_aktif(a) then new.harga_khusus := coalesce((select jsonb_object_agg(id, harga_promo) from paket where harga_promo is not null), '{}'); end if;
  return new;
end $$;
-- Harga naik: yang pernah membeli paket itu tetap membayar harga lamanya.
create or replace function _paket_naik() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.harga > old.harga then
    update profiles set harga_khusus = harga_khusus || jsonb_build_object(old.id, least(old.harga, (harga_khusus->>old.id)::numeric)) where id in (select user_id from payments where plan = old.id);
  end if;
  return new;
end $$;
drop trigger if exists paket_naik on paket; create trigger paket_naik before update on paket for each row execute function _paket_naik();
create or replace function _paket_salin() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.id = 'month' then update app_settings set monthly_price = new.harga, promo_monthly = new.harga_promo where (monthly_price, promo_monthly) is distinct from (new.harga, new.harga_promo);
  elsif new.id = 'year' then update app_settings set yearly_price = new.harga, promo_yearly = new.harga_promo where (yearly_price, promo_yearly) is distinct from (new.harga, new.harga_promo); end if;
  return new;
end $$;
drop trigger if exists paket_salin on paket; create trigger paket_salin after insert or update on paket for each row execute function _paket_salin();
create or replace function _setelan_berubah() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare c text[] := '{}';
begin
  update paket set harga = new.monthly_price, harga_promo = new.promo_monthly where id = 'month' and (harga, harga_promo) is distinct from (new.monthly_price, new.promo_monthly);
  update paket set harga = new.yearly_price, harga_promo = new.promo_yearly where id = 'year' and (harga, harga_promo) is distinct from (new.yearly_price, new.promo_yearly);
  if auth.uid() is not null then
    if new.promo_until is distinct from old.promo_until then c := c || case when new.promo_until is null then 'Promo dimatikan' else 'Promo sampai ' || _tgl(new.promo_until::timestamp at time zone 'Asia/Jakarta') end; end if;
    if new.trial_days <> old.trial_days then c := c || ('Masa gratis ' || new.trial_days || ' hari'); end if;
    if (new.bank_name, new.bank_account, new.bank_holder) is distinct from (old.bank_name, old.bank_account, old.bank_holder) then c := c || 'Rekening tujuan diganti'::text; end if;
    if new.whatsapp <> old.whatsapp then c := c || 'Nomor WhatsApp diganti'::text; end if;
    if new.bot_username <> old.bot_username then c := c || 'Bot Telegram diganti'::text; end if;
    if c <> '{}' then perform _catat(null, 'mengubah pengaturan', array_to_string(c, ', ')); end if;
  end if;
  return new;
end $$;
drop trigger if exists setelan_berubah on app_settings; create trigger setelan_berubah after update on app_settings for each row execute function _setelan_berubah();

-- Menambah masa aktif sesuai paket dan mencatat pembayarannya. Hanya dipanggil fungsi lain yang sudah memeriksa izin.
create or replace function _perpanjang(p_user uuid, p_plan text, p_jumlah numeric) returns timestamptz language plpgsql security definer set search_path = public, pg_temp as $$
declare p profiles; k paket; e timestamptz;
begin
  select * into k from paket where id = p_plan; if not found then raise exception 'Paket tidak dikenal'; end if;
  select * into p from profiles where id = p_user for update; if not found then raise exception 'Pengguna tidak ditemukan'; end if;
  if p.status = 'premium' and p.premium_ends_at is null then raise exception 'Akun ini sudah aktif tanpa batas waktu'; end if;
  e := greatest(now(), case when p.status = 'premium' then p.premium_ends_at else p.trial_ends_at end) + case when k.satuan = 'bulan' then make_interval(months => k.lama) else make_interval(days => k.lama) end;
  insert into payments (user_id, plan, amount, previous_status, previous_ends_at, ends_at, created_by) values (p_user, p_plan, p_jumlah, p.status, p.premium_ends_at, e, auth.uid());
  update profiles set status = 'premium', premium_ends_at = e where id = p_user;
  return e;
end $$;
create or replace function admin_extend(p_user uuid, p_plan text) returns timestamptz language plpgsql security definer set search_path = public, pg_temp as $$
declare e timestamptz; a numeric := _harga(p_user, p_plan);
begin
  perform _minta('admin'); e := _perpanjang(p_user, p_plan, a);
  perform _catat(p_user, 'mengaktifkan paket untuk {n}', (select nama from paket where id = p_plan) || ' ' || _rp(a) || ', sampai ' || _tgl(e)); return e;
end $$;
-- Mengatur masa aktif dengan salah satu cara: tambah hari, pilih tanggal, atau paket. Yang gratis tidak dicatat sebagai pembayaran.
create or replace function admin_atur_masa(p_user uuid, p_hari int default null, p_tanggal date default null, p_paket text default null, p_jumlah numeric default null, p_alasan text default null) returns timestamptz language plpgsql security definer set search_path = public, pg_temp as $$
declare p profiles; k paket; e timestamptz; kini timestamptz; cara text; alasan text := left(trim(coalesce(p_alasan, '')), 200);
begin
  perform _minta('admin');
  if num_nonnulls(p_hari, p_tanggal, p_paket) <> 1 then raise exception 'Pilih satu cara mengatur masa aktif'; end if;
  if p_jumlah is not null and (p_jumlah < 1 or p_jumlah > 1000000000 or p_jumlah <> trunc(p_jumlah)) then raise exception 'Isi jumlah yang dibayar'; end if;
  select * into p from profiles where id = p_user for update; if not found then raise exception 'Pengguna tidak ditemukan'; end if;
  if p.role = 'admin' then raise exception 'Anggota tim selalu aktif, tidak perlu diatur'; end if;
  kini := case when p.status = 'premium' then p.premium_ends_at else p.trial_ends_at end;
  if p_tanggal is null and p.status = 'premium' and kini is null then raise exception 'Akun ini sudah aktif tanpa batas waktu'; end if;
  if p_hari is not null then
    if p_hari not between 1 and 3650 then raise exception 'Jumlah hari harus 1 sampai 3650'; end if;
    e := greatest(now(), kini) + make_interval(days => p_hari); cara := 'menambah ' || p_hari || ' hari untuk {n}';
  elsif p_tanggal is not null then
    if p_tanggal < (now() at time zone 'Asia/Jakarta')::date or p_tanggal > current_date + 3650 then raise exception 'Pilih tanggal mulai hari ini, paling jauh 10 tahun'; end if;
    e := ((p_tanggal + 1)::timestamp at time zone 'Asia/Jakarta') - interval '1 second'; cara := 'mengatur masa aktif {n}';
  else
    select * into k from paket where id = p_paket; if not found then raise exception 'Paket tidak dikenal'; end if;
    e := greatest(now(), kini) + case when k.satuan = 'bulan' then make_interval(months => k.lama) else make_interval(days => k.lama) end; cara := 'memberi paket ' || k.nama || ' untuk {n}';
  end if;
  if p_jumlah is not null then
    insert into payments (user_id, plan, amount, previous_status, previous_ends_at, ends_at, created_by) values (p_user, coalesce(p_paket, 'khusus'), p_jumlah, p.status, p.premium_ends_at, e, auth.uid());
    update profiles set status = 'premium', premium_ends_at = e where id = p_user;
  elsif p.status = 'premium' then update profiles set premium_ends_at = e where id = p_user;
  else update profiles set trial_ends_at = e where id = p_user; end if;
  perform _catat(p_user, cara, concat_ws(', ', case when p_jumlah is null then 'Gratis' else 'Dibayar ' || _rp(p_jumlah) end, 'sampai ' || _tgl(e), nullif(alasan, ''))); return e;
end $$;
-- Bila masa aktifnya sudah diubah lagi setelah pembayaran itu, yang dikurangi hanya lama paketnya.
create or replace function admin_undo_payment(p_id uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare r payments; p profiles;
begin
  perform _minta('super');
  select * into r from payments where id = p_id; if not found then raise exception 'Pembayaran tidak ditemukan'; end if;
  if exists (select 1 from payments where user_id = r.user_id and created_at > r.created_at) then raise exception 'Batalkan pembayaran yang terbaru lebih dulu'; end if;
  select * into p from profiles where id = r.user_id for update;
  if p.premium_ends_at = r.ends_at then update profiles set status = coalesce(r.previous_status, 'trial'), premium_ends_at = r.previous_ends_at where id = r.user_id;
  elsif p.premium_ends_at is not null then update profiles set premium_ends_at = p.premium_ends_at - (r.ends_at - greatest(r.created_at, case when r.previous_status = 'premium' then r.previous_ends_at else p.trial_ends_at end)) where id = r.user_id; end if;
  delete from payments where id = p_id; perform _catat(r.user_id, 'membatalkan pembayaran {n}', _rp(r.amount));
end $$;
create or replace function request_payment(p_id uuid, p_plan text, p_path text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'BELUM_MASUK'; end if;
  if exists (select 1 from profiles where id = u and nonaktif_sejak is not null) then raise exception 'Akun ini dinonaktifkan. Hubungi admin'; end if;
  if not exists (select 1 from paket where id = p_plan and tampil) then raise exception 'Paket ini sudah tidak tersedia. Pilih paket lain'; end if;
  if p_path is null or p_path !~ ('^' || u || '/[0-9a-zA-Z-]{1,80}\.jpg$') then raise exception 'Bukti transfer belum terunggah'; end if;
  if (select count(*) from payment_requests where user_id = u and created_at > now() - interval '1 day') >= 5 then raise exception 'Terlalu banyak kiriman hari ini. Hubungi admin lewat WhatsApp'; end if;
  update payment_requests set status = 'diganti', decided_at = now() where user_id = u and status = 'menunggu' and id <> p_id;
  insert into payment_requests (id, user_id, plan, amount, path) values (p_id, u, p_plan, _harga(u, p_plan), p_path) on conflict (id) do nothing;
end $$;
create or replace function admin_decide_payment(p_id uuid, p_ok boolean, p_note text default null) returns timestamptz language plpgsql security definer set search_path = public, pg_temp as $$
declare r payment_requests; e timestamptz; n text := nullif(left(trim(coalesce(p_note, '')), 300), '');
begin
  perform _minta('petugas');
  select * into r from payment_requests where id = p_id for update; if not found then raise exception 'Kiriman tidak ditemukan'; end if;
  if r.status <> 'menunggu' then raise exception 'Kiriman ini sudah diproses'; end if;
  if r.user_id = auth.uid() and not boleh('super') then raise exception 'Bukti Anda sendiri harus diperiksa orang lain'; end if;
  if p_ok then e := _perpanjang(r.user_id, r.plan, r.amount); end if;
  update payment_requests set status = case when p_ok then 'disetujui' else 'ditolak' end, note = n, decided_at = now() where id = p_id;
  perform _catat(r.user_id, case when p_ok then 'menyetujui bukti {n}' else 'menolak bukti {n}' end, (select nama from paket where id = r.plan) || ' ' || _rp(r.amount) || case when p_ok then '' else coalesce(', ' || n, '') end);
  return e;
end $$;
create or replace function admin_bukti() returns table (id uuid, user_id uuid, nama text, email text, paket text, amount numeric, path text, created_at timestamptz) language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform _minta('petugas');
  return query select r.id, r.user_id, coalesce(nullif(p.full_name, ''), p.email), p.email, k.nama, r.amount, r.path, r.created_at from payment_requests r join profiles p on p.id = r.user_id left join paket k on k.id = r.plan where r.status = 'menunggu' order by r.created_at;
end $$;

create or replace function admin_nonaktif(p_user uuid, p_nonaktif boolean, p_alasan text default null) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform _minta('admin');
  if exists (select 1 from profiles where id = p_user and role = 'admin') then raise exception 'Keluarkan dari tim lebih dulu'; end if;
  update profiles set nonaktif_sejak = case when p_nonaktif then coalesce(nonaktif_sejak, now()) end where id = p_user; if not found then raise exception 'Pengguna tidak ditemukan'; end if;
  perform _catat(p_user, case when p_nonaktif then 'menonaktifkan akun {n}' else 'mengaktifkan lagi akun {n}' end, left(trim(coalesce(p_alasan, '')), 200));
end $$;
create or replace function admin_catatan(p_user uuid, p_isi text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform _minta('admin');
  if trim(coalesce(p_isi, '')) = '' then delete from catatan_admin where user_id = p_user;
  else insert into catatan_admin (user_id, isi) values (p_user, left(trim(p_isi), 1000)) on conflict (user_id) do update set isi = excluded.isi, diubah = now(); end if;
end $$;
-- Harga khusus per paket untuk satu pengguna, misalnya {"month": 15000}. Nilai kosong menghapus harga khususnya.
create or replace function admin_harga(p_user uuid, p_harga jsonb) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare h jsonb := jsonb_strip_nulls(p_harga);
begin
  perform _minta('super');
  if h is null or jsonb_typeof(h) <> 'object' or exists (select 1 from jsonb_each(h) x where jsonb_typeof(x.value) <> 'number' or not exists (select 1 from paket where id = x.key)) then raise exception 'Harga tidak dikenal'; end if;
  if exists (select 1 from jsonb_each_text(h) x where x.value::numeric < 1 or x.value::numeric <> trunc(x.value::numeric)) then raise exception 'Harga harus berupa angka rupiah'; end if;
  update profiles set harga_khusus = h where id = p_user; if not found then raise exception 'Pengguna tidak ditemukan'; end if;
  perform _catat(p_user, 'mengubah harga khusus {n}', coalesce((select string_agg(k.nama || ' ' || _rp(x.value::numeric), ', ' order by k.harga) from jsonb_each_text(h) x join paket k on k.id = x.key), 'Kembali ke harga umum'));
end $$;
create or replace function admin_detail(p_user uuid) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare p profiles;
begin
  perform _minta('admin'); select * into p from profiles where id = p_user; if not found then return null; end if;
  return jsonb_build_object('id', p.id, 'email', p.email, 'full_name', p.full_name, 'role', p.role, 'peran', _peran(p.id), 'status', p.status, 'trial_ends_at', p.trial_ends_at, 'premium_ends_at', p.premium_ends_at, 'created_at', p.created_at, 'nonaktif_sejak', p.nonaktif_sejak,
    'terakhir_dibuka', p.terakhir_dibuka, 'khusus', p.harga_khusus, 'harga', (select jsonb_object_agg(id, _harga(p.id, id)) from paket), 'catatan', (select isi from catatan_admin where user_id = p.id),
    'pembayaran', (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]') from (select y.id, y.amount, y.ends_at, y.created_at, coalesce(k.nama, 'Masa aktif khusus') as paket from payments y left join paket k on k.id = y.plan where y.user_id = p.id order by y.created_at desc limit 50) x));
end $$;
create or replace function admin_ringkasan() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare kini date := date_trunc('month', now() at time zone 'Asia/Jakarta')::date;
begin
  perform _minta('super');
  return jsonb_build_object(
    'bulan', (select jsonb_agg(jsonb_build_object('bulan', b.d, 'jumlah', coalesce((select sum(amount) from payments where date_trunc('month', created_at at time zone 'Asia/Jakarta')::date = b.d), 0) + coalesce((select jumlah from pendapatan_arsip where bulan = b.d), 0)) order by b.d)
      from (select (kini - make_interval(months => g))::date as d from generate_series(0, 11) g) b),
    'pendaftar', (select count(*) from profiles where role is distinct from 'admin'),
    'membayar', (select count(*) from profiles p where role is distinct from 'admin' and exists (select 1 from payments x where x.user_id = p.id)),
    'selesai', (select count(*) from profiles p where role is distinct from 'admin' and (p.trial_ends_at < now() or exists (select 1 from payments x where x.user_id = p.id))),
    'dipakai', (select coalesce(jsonb_object_agg(x.plan, x.n), '{}') from (select plan, count(*) as n from (select distinct on (y.user_id) y.user_id, y.plan from payments y join profiles p on p.id = y.user_id and p.status = 'premium' and p.premium_ends_at > now() order by y.user_id, y.created_at desc) z group by plan) x));
end $$;
create or replace function admin_simpan_paket(p_id text, p_nama text, p_lama int, p_satuan text, p_harga numeric, p_promo numeric, p_keterangan text, p_tampil boolean, p_hemat boolean) returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare k paket; i text := coalesce(p_id, 'p' || left(replace(gen_random_uuid()::text, '-', ''), 10)); c text[] := '{}';
begin
  perform _minta('super');
  if p_promo >= p_harga then raise exception 'Harga promo harus lebih murah dari harga normal'; end if;
  if p_id is not null then select * into k from paket where id = p_id for update; if not found then raise exception 'Paket tidak dikenal'; end if; end if;
  if not p_tampil and not exists (select 1 from paket where tampil and id <> i) then raise exception 'Sisakan satu paket yang tampil'; end if;
  if p_hemat then update paket set paling_hemat = false where paling_hemat and id <> i; end if;
  if p_id is null then
    insert into paket (id, nama, lama, satuan, harga, harga_promo, keterangan, tampil, paling_hemat) values (i, trim(p_nama), p_lama, p_satuan, p_harga, p_promo, trim(coalesce(p_keterangan, '')), p_tampil, p_hemat);
    perform _catat(null, 'menambah paket ' || trim(p_nama), _rp(p_harga));
  else
    update paket set nama = trim(p_nama), lama = p_lama, satuan = p_satuan, harga = p_harga, harga_promo = p_promo, keterangan = trim(coalesce(p_keterangan, '')), tampil = p_tampil, paling_hemat = p_hemat where id = i;
    if k.harga <> p_harga then c := c || (_rp(k.harga) || ' menjadi ' || _rp(p_harga)); end if;
    if k.harga_promo is distinct from p_promo then c := c || case when p_promo is null then 'Harga promo dihapus' else 'Promo ' || _rp(p_promo) end; end if;
    if k.tampil <> p_tampil then c := c || case when p_tampil then 'Ditampilkan'::text else 'Disembunyikan' end; end if;
    if (k.lama, k.satuan) <> (p_lama, p_satuan) then c := c || ('Lama ' || p_lama || ' ' || p_satuan); end if;
    perform _catat(null, 'mengubah paket ' || trim(p_nama), array_to_string(c, ', '));
  end if;
  return i;
end $$;
-- Peran kosong berarti dikeluarkan dari tim.
create or replace function admin_tim(p_email text, p_peran text default null) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare p profiles;
begin
  perform _minta('super');
  if p_peran is not null and p_peran not in ('super','admin','petugas') then raise exception 'Peran tidak dikenal'; end if;
  select * into p from profiles where lower(email) = lower(trim(p_email)) for update; if not found then raise exception 'Belum ada akun Kashari dengan email itu'; end if;
  if p.id = auth.uid() then raise exception 'Peran Anda sendiri tidak bisa diubah'; end if;
  if p.nonaktif_sejak is not null then raise exception 'Akun itu sedang dinonaktifkan'; end if;
  if to_regclass('auth.users') is not null and p_peran is not null and exists (select 1 from auth.users where id = p.id and email_confirmed_at is null) then raise exception 'Email akun itu belum dikonfirmasi pemiliknya'; end if;
  update profiles set role = case when p_peran is null then 'user' else 'admin' end, peran = p_peran where id = p.id;
  perform _catat(p.id, case when p_peran is null then 'mengeluarkan {n} dari tim' when p.role = 'admin' then 'mengubah peran {n}' else 'menambah {n} ke tim' end, case p_peran when 'super' then 'Super admin' when 'admin' then 'Admin' when 'petugas' then 'Petugas' else '' end);
end $$;
-- Kapan aplikasi terakhir dibuka, paling sering dicatat sejam sekali.
create or replace function catat_buka() returns void language sql security definer set search_path = public, pg_temp as $$
  update profiles set terakhir_dibuka = now() where id = auth.uid() and (terakhir_dibuka is null or terakhir_dibuka < now() - interval '1 hour') $$;

-- Email langganan yang jatuh tempo. Dikirim fungsi "pengingat"; reminder_log mencegah kiriman ganda.
create or replace function _email_jatuh_tempo(p_now timestamptz default now()) returns table (user_id uuid, email text, nama text, key text, jenis text, isi jsonb) language sql stable security definer set search_path = public, pg_temp as $$
  with p as (select p.id, p.email, coalesce(trim(p.full_name), '') as nama, p.status, p.created_at, p.trial_ends_at, case when p.status = 'premium' then p.premium_ends_at else p.trial_ends_at end as habis
    from profiles p join auth.users u on u.id = p.id and u.email_confirmed_at is not null where p.role is distinct from 'admin' and p.nonaktif_sejak is null and p.email is not null),
  semua as (
    select p.id, p.email, p.nama, 'email:selamat' as key, 'selamat' as jenis, jsonb_build_object('sampai', _tgl(p.trial_ends_at)) as isi from p join auth.users u on u.id = p.id where u.email_confirmed_at > p_now - interval '1 day' and p.created_at > p_now - interval '7 days' and p.status is distinct from 'premium' and p.trial_ends_at > p_now
    union all
    select p.id, p.email, p.nama, 'email:masa:' || (p.habis at time zone 'Asia/Jakarta')::date, 'masa', jsonb_build_object('gratis', p.status is distinct from 'premium', 'sampai', _tgl(p.habis),
        'paket', (select jsonb_agg(jsonb_build_array(k.nama, _rp(_harga(p.id, k.id))) order by case when k.satuan = 'bulan' then k.lama * 30 else k.lama end) from paket k where k.tampil))
      from p where (p.habis at time zone 'Asia/Jakarta')::date - (p_now at time zone 'Asia/Jakarta')::date = 3 and (p_now at time zone 'Asia/Jakarta')::time >= '09:00'
        and not exists (select 1 from payment_requests q where q.user_id = p.id and q.status = 'menunggu')
    union all
    select p.id, p.email, p.nama, 'email:bayar:' || y.id, 'aktif', jsonb_build_object('paket', coalesce(k.nama, 'Masa aktif khusus'), 'dibayar', _rp(y.amount), 'sampai', _tgl(y.ends_at)) from p join payments y on y.user_id = p.id and y.created_at > p_now - interval '1 day' left join paket k on k.id = y.plan
    union all
    select p.id, p.email, p.nama, 'email:tolak:' || q.id, 'tolak', jsonb_build_object('alasan', coalesce(q.note, 'Bukti kurang jelas')) from p join payment_requests q on q.user_id = p.id and q.status = 'ditolak' and q.decided_at > p_now - interval '1 day'
      and not exists (select 1 from payment_requests z where z.user_id = p.id and z.created_at > q.created_at)
  )
  select s.id, s.email, s.nama, s.key, s.jenis, s.isi from semua s where not exists (select 1 from reminder_log g where g.user_id = s.id and g.key = s.key) order by s.key limit 80
$$;

create or replace function _delete_user_data(p_user uuid) returns void language plpgsql security definer set search_path = public as $$
declare t text;
begin
  insert into pendapatan_arsip select date_trunc('month', created_at at time zone 'Asia/Jakarta')::date, sum(amount), count(*) from payments where user_id = p_user group by 1 on conflict (bulan) do update set jumlah = pendapatan_arsip.jumlah + excluded.jumlah, banyak = pendapatan_arsip.banyak + excluded.banyak;
  update riwayat_admin set sasaran = null, sasaran_nama = 'pengguna yang sudah dihapus' where sasaran = p_user;
  update riwayat_admin set pelaku = null, pelaku_nama = 'Anggota yang sudah dihapus' where pelaku = p_user;
  foreach t in array array['catatan_admin','recurring','goal_moves','goals','receipts','payment_requests','reminder_log','routine_progress','telegram_codes','telegram_links','routine_logs','routines','daily_schedule_logs','weekly_schedules','schedule_time_blocks',
    'daily_tasks','daily_task_templates','weekly_tasks','monthly_tasks','notifications','agendas','todos','ideas','debt_payments','debts','wallet_adjustments','wallet_transfers',
    'finance_records','business_records','monthly_budgets','finance_categories','business_names','wallet_history','wallet_accounts','payments','user_settings'] loop
    if to_regclass('public.' || t) is not null then execute format('delete from public.%I where user_id = $1', t) using p_user; end if;
  end loop;
  delete from profiles where id = p_user;
end $$;
drop function if exists _due_reminders(timestamptz, int, int, date);
create function _due_reminders(p_now timestamptz default now(), p_hijri_month int default null, p_hijri_year int default null, p_hijri_start date default null)
returns table (user_id uuid, chat_id text, key text, title text, message text, url text) language sql stable security definer set search_path = public as $$
  with u as (
    select s.*, l.chat_id, p.role, p.status, case when p.status = 'premium' then p.premium_ends_at else p.trial_ends_at end as habis, (p_now at time zone s.timezone) as lokal
    from user_settings s join profiles p on p.id = s.user_id left join telegram_links l on l.user_id = s.user_id and l.reminders
    where p.nonaktif_sejak is null and (l.chat_id is not null or exists (select 1 from push_subscriptions q where q.user_id = s.user_id))
  ), semua_akun as (
    select *, lokal::date as hari, lokal::time as jam, extract(dow from lokal)::int as dow, (habis at time zone timezone)::date - lokal::date as sisa from u
  ), w as (select * from semua_akun where _has_access(user_id)
  ), jatuh as ( -- rutinitas yang berlaku hari ini dan belum selesai
    select w.user_id, w.chat_id, w.remind_routine, w.hari, w.jam, r.id, r.name, r.time, r.remind
    from w join routines r on r.user_id = w.user_id and r.is_active
    where ((r.frequency = 'daily' and (r.days is null or w.dow = any (r.days)))
        or (r.frequency = 'weekly' and r.days is not null and w.dow = any (r.days))
        or (r.frequency = 'monthly' and r.day_of_month is not null and extract(day from w.hari) = least(r.day_of_month, extract(day from date_trunc('month', w.hari) + interval '1 month - 1 day'))))
      and not exists (select 1 from routine_logs g where g.routine_id = r.id
        and g.log_date = case when r.frequency = 'monthly' then date_trunc('month', w.hari)::date else w.hari end)
      and not exists (select 1 from routine_progress g where g.routine_id = r.id and g.skipped
        and g.log_date = case when r.frequency = 'monthly' then date_trunc('month', w.hari)::date else w.hari end)
  ), tugas as ( -- tugas belum selesai yang tenggatnya hari ini atau sudah lewat
    select w.user_id, w.chat_id, w.hari, count(*) filter (where t.due_date::date = w.hari) as kini, count(*) filter (where t.due_date::date < w.hari) as lewat,
      array_agg(t.text order by t.created_at) filter (where t.due_date::date = w.hari) as n_kini, array_agg(t.text order by t.due_date desc) filter (where t.due_date::date < w.hari) as n_lewat
    from w join todos t on t.user_id = w.user_id and not coalesce(t.is_completed, false) and t.due_date::date <= w.hari
    where w.remind_task and w.jam >= '07:00' and w.jam < '07:15' group by w.user_id, w.chat_id, w.hari
  ), semua as (
    select user_id, chat_id, 'rutin:' || id || ':' || hari as key, 'Waktunya rutinitas' as title, 'Waktunya: ' || name || ' (' || to_char(time, 'HH24.MI') || ')' as message, '/produktivitas' as url
      from jatuh where remind and time is not null and jam >= time and jam < time + interval '15 minutes' and time < '23:45'
    union all
    select user_id, chat_id, 'malam:' || hari, 'Rutinitas belum selesai', 'Masih ada ' || count(*) || ' rutinitas hari ini yang belum selesai: ' || string_agg(name, ', ' order by name) || '.', '/produktivitas'
      from jatuh where remind_routine and jam >= '20:00' and jam < '20:15' and (time is null or time < '20:00') group by user_id, chat_id, hari
    union all
    select user_id, chat_id, 'tugas:' || hari, 'Tugas Anda',
      concat_ws(' ', case when kini > 0 then 'Tugas hari ini (' || kini || '): ' || array_to_string(n_kini[1:5], ', ') || case when kini > 5 then ', dan lainnya.' else '.' end end,
        case when lewat > 0 then 'Terlambat (' || lewat || '): ' || array_to_string(n_lewat[1:5], ', ') || case when lewat > 5 then ', dan lainnya.' else '.' end end), '/produktivitas'
      from tugas
    union all
    select w.user_id, w.chat_id, 'hutang:' || d.id || ':' || w.hari, 'Jatuh tempo',
      case when d.type = 'payable' then 'Hutang ke ' else 'Piutang dari ' end || d.person_name || ' Rp' || replace(to_char(d.remaining_amount, 'FM999,999,999,999,999'), ',', '.')
      || case d.due_date::date - w.hari when 0 then ' jatuh tempo hari ini.' when 1 then ' jatuh tempo besok.' else ' jatuh tempo 3 hari lagi.' end, '/hutang'
      from w join debts d on d.user_id = w.user_id and d.remaining_amount > 0 and d.remind and d.due_date::date - w.hari in (0, 1, 3)
      where w.remind_debt and w.jam >= '08:00' and w.jam < '08:15'
    union all
    select w.user_id, w.chat_id, 'budget:' || b.id || ':' || case when x.pakai >= b.amount then '100' else '80' end, 'Budget ' || c.name,
      'Budget ' || c.name || case when x.pakai >= b.amount then ' sudah habis' else ' sudah terpakai ' || floor(x.pakai * 100 / b.amount) || '%' end
      || ': Rp' || replace(to_char(x.pakai, 'FM999,999,999,999,999'), ',', '.') || ' dari Rp' || replace(to_char(b.amount, 'FM999,999,999,999,999'), ',', '.') || '.', '/budget'
      from w join monthly_budgets b on b.user_id = w.user_id and b.amount > 0 and b.calendar_type = w.calendar
        and ((w.calendar = 'gregorian' and b.month = extract(month from w.hari) and b.year = extract(year from w.hari))
          or (w.calendar = 'hijri' and b.month = p_hijri_month and b.year = p_hijri_year))
      join finance_categories c on c.id = b.category_id
      cross join lateral (select coalesce(sum(f.amount), 0) as pakai from finance_records f where f.user_id = w.user_id and f.type = 'expense' and f.category = c.name
        and f.date::date between case when w.calendar = 'hijri' then p_hijri_start else date_trunc('month', w.hari)::date end and w.hari) x
      where w.remind_budget and x.pakai >= b.amount * 0.8 and w.jam between '06:00' and '22:00'
    union all
    select w.user_id, w.chat_id, 'pekan:' || w.hari, 'Ringkasan 7 hari', 'Ringkasan 7 hari: masuk Rp' || replace(to_char(coalesce(sum(t.amount) filter (where t.type = 'income'), 0), 'FM999,999,999,999,990'), ',', '.')
      || ', keluar Rp' || replace(to_char(coalesce(sum(t.amount) filter (where t.type = 'expense'), 0), 'FM999,999,999,999,990'), ',', '.') || '.', '/laporan'
      from w left join transactions t on t.user_id = w.user_id and not t.is_debt and t.date between w.hari - 6 and w.hari
      where w.weekly_summary and w.dow = 0 and w.jam >= '20:00' and w.jam < '20:15' group by w.user_id, w.chat_id, w.hari
    union all
    select w.user_id, w.chat_id, 'berulang:' || r.id || ':' || w.hari, 'Transaksi berulang', 'Waktunya mencatat ' || r.name || ' Rp' || replace(to_char(r.amount, 'FM999,999,999,999,999'), ',', '.') || '.', '/berulang'
      from w join recurring r on r.user_id = w.user_id and r.is_active and not r.auto and r.next_date = w.hari where w.jam >= '08:00' and w.jam < '08:15'
    union all -- bukti transfer yang menunggu, khusus admin
    select a.user_id, a.chat_id, 'bukti:' || q.id, 'Bukti transfer masuk', coalesce(nullif(y.full_name, ''), y.email) || ' mengirim bukti paket ' || coalesce((select lower(k.nama) from paket k where k.id = q.plan), 'langganan') || '.', '/admin/bukti'
      from semua_akun a join payment_requests q on q.status = 'menunggu' join profiles y on y.id = q.user_id where a.role = 'admin'
    union all
    select a.user_id, a.chat_id, 'putusan:' || q.id, case q.status when 'disetujui' then 'Paket aktif' else 'Bukti belum diterima' end,
      case q.status when 'disetujui' then 'Pembayaran diterima. Paket Kashari Anda sudah aktif.' else 'Bukti transfer belum bisa diterima' || coalesce(': ' || q.note, '') || '. Silakan kirim ulang.' end, '/langganan'
      from semua_akun a join payment_requests q on q.user_id = a.user_id and q.status in ('disetujui','ditolak') and q.decided_at > p_now - interval '1 day'
    union all -- tetap dikirim di hari terakhir, walau masa aktifnya baru saja habis
    select user_id, chat_id, 'masa:' || hari, 'Masa aktif Kashari', case when status = 'premium' then 'Masa aktif Kashari' else 'Masa coba gratis Kashari' end || ' berakhir '
      || case sisa when 0 then 'hari ini' when 1 then 'besok' else '3 hari lagi' end || '. Pilih paket supaya tetap bisa mencatat.', '/langganan'
      from semua_akun where role is distinct from 'admin' and sisa in (0, 1, 3) and jam >= '09:00' and jam < '09:15'
  )
  -- Paling banyak 20 pesan per orang, bergiliran, supaya satu akun tidak menghabiskan jatah yang lain.
  select q.user_id, q.chat_id, q.key, q.title, left(q.message, 1500), q.url from (select s.*, row_number() over (partition by s.user_id order by s.key) as urut
    from semua s where not exists (select 1 from reminder_log g where g.user_id = s.user_id and g.key = s.key)) q where q.urut <= 20 order by q.urut, q.user_id
$$;
do $$ declare f record; begin
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname in ('_peran','is_admin','boleh','_minta','_has_access','_rp','_tgl','_sebut','_catat','_promo_aktif','_harga','my_prices','_kunci_harga','_paket_naik','_paket_salin','_setelan_berubah',
      '_perpanjang','admin_extend','admin_atur_masa','admin_undo_payment','request_payment','admin_decide_payment','admin_bukti','admin_nonaktif','admin_catatan','admin_harga','admin_detail','admin_ringkasan','admin_simpan_paket','admin_tim','catat_buka','_email_jatuh_tempo','_delete_user_data','_due_reminders') loop
    execute 'alter function ' || f.sig || ' set search_path = public, pg_temp';
    execute 'revoke all on function ' || f.sig || ' from public, anon, authenticated'; execute 'grant execute on function ' || f.sig || ' to service_role';
    if f.proname not like E'\\_%' then execute 'grant execute on function ' || f.sig || ' to authenticated'; end if;
  end loop; end $$;

-- Widget: sampai 50 tugas dan rutinitas berjumlah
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
      (select id, text, due_date::date - h as sisa, row_number() over (order by due_date nulls last, created_at) as no from todos where user_id = u and not coalesce(is_completed, false) order by no limit 50) x),
    'rutinitas', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'nama', left(r.name, 120), 'jam', to_char(r.time, 'HH24.MI'), 'selesai', exists (select 1 from routine_logs g where g.routine_id = r.id
        and g.log_date = case when r.frequency = 'monthly' then date_trunc('month', h)::date else h end)) || case when r.target > 1 then jsonb_build_object('target', r.target,
        'jumlah', coalesce((select g.amount from routine_progress g where g.routine_id = r.id and g.log_date = case when r.frequency = 'monthly' then date_trunc('month', h)::date else h end), 0)) else '{}' end order by r.time nulls last, r.created_at), '[]')
      from routines r where r.user_id = u and r.is_active and ((r.frequency = 'daily' and (r.days is null or extract(dow from h)::int = any (r.days)))
        or (r.frequency = 'weekly' and r.days is not null and extract(dow from h)::int = any (r.days))
        or (r.frequency = 'monthly' and r.day_of_month is not null and extract(day from h) = least(r.day_of_month, extract(day from date_trunc('month', h) + interval '1 month - 1 day'))))
        and not exists (select 1 from routine_progress g where g.routine_id = r.id and g.skipped and g.log_date = case when r.frequency = 'monthly' then date_trunc('month', h)::date else h end)));
end $$;
create or replace function widget_jumlah(p_token text, p_id uuid, p_jumlah int, p_hari date) returns text language plpgsql security definer set search_path = public as $$
declare u uuid := _widget_user(p_token); r routines; d date; n int;
begin
  if u is null then return 'putus'; end if;
  if not _has_access(u) then return 'habis'; end if;
  if p_hari is null or abs(p_hari - current_date) > 7 or p_jumlah is null then return 'ok'; end if;
  select * into r from routines where id = p_id and user_id = u for update; if not found or r.target is null then return 'ok'; end if;
  d := case when r.frequency = 'monthly' then date_trunc('month', p_hari)::date else p_hari end; n := greatest(0, least(r.target, p_jumlah));
  if n >= r.target then insert into routine_logs (routine_id, user_id, log_date) values (p_id, u, d) on conflict do nothing;
  elsif not exists (select 1 from routine_logs where routine_id = p_id and log_date = d) then
    insert into routine_progress (routine_id, user_id, log_date, amount) values (p_id, u, d, n) on conflict (routine_id, log_date) do update set amount = greatest(routine_progress.amount, excluded.amount), skipped = false;
  end if;
  return 'ok';
end $$;
revoke all on function widget_jumlah(text, uuid, int, date) from public; grant execute on function widget_jumlah(text, uuid, int, date) to anon, authenticated, service_role;
alter function widget_data(text) set search_path = public, pg_temp; alter function widget_jumlah(text, uuid, int, date) set search_path = public, pg_temp;

notify pgrst, 'reload schema';
commit;

create or replace function pg_temp.uji_delapan() returns table (nomor int, pemeriksaan text, hasil text) language plpgsql set search_path = public as $uji$
declare s uuid := gen_random_uuid(); a uuid := gen_random_uuid(); t uuid := gen_random_uuid(); u uuid := gen_random_uuid(); q uuid := gen_random_uuid(); r uuid := gen_random_uuid(); c text[] := '{}'; k text; e timestamptz; j jsonb;
begin
  begin
    insert into auth.users (id, email, email_confirmed_at) select x, 'uji-' || x || '@contoh.invalid', now() from unnest(array[s, a, t, u]) x;
    update profiles set role = 'admin', peran = 'super' where id = s;
    perform set_config('request.jwt.claims', json_build_object('sub', s, 'role', 'authenticated')::text, true); perform set_config('request.jwt.claim.sub', s::text, true);
    perform admin_tim('uji-' || a || '@contoh.invalid', 'admin'); perform admin_tim('uji-' || t || '@contoh.invalid', 'petugas');
    c := c || ('Super admin menambah anggota tim|' || case when _peran(a) = 'admin' and _peran(t) = 'petugas' then 'LOLOS' else 'GAGAL' end);
    begin perform admin_tim('uji-' || s || '@contoh.invalid', null); c := c || '{Peran sendiri tidak bisa diubah|GAGAL}'::text[]; exception when others then c := c || '{Peran sendiri tidak bisa diubah|LOLOS}'::text[]; end;
    k := admin_simpan_paket(null, 'Uji 3 bulan', 3, 'bulan', 70000, 50000, '', true, false);
    c := c || ('Paket baru memakai harganya sendiri|' || case when _harga(u, k) in (50000, 70000) then 'LOLOS' else 'GAGAL' end);
    perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true); perform set_config('request.jwt.claim.sub', u::text, true);
    perform request_payment(q, k, u || '/bukti.jpg');
    begin perform admin_detail(u); c := c || '{Pengguna biasa tidak bisa membuka data admin|GAGAL}'::text[]; exception when others then c := c || '{Pengguna biasa tidak bisa membuka data admin|LOLOS}'::text[]; end;
    perform set_config('request.jwt.claims', json_build_object('sub', t, 'role', 'authenticated')::text, true); perform set_config('request.jwt.claim.sub', t::text, true);
    begin perform admin_atur_masa(u, 7); c := c || '{Petugas tidak bisa mengatur masa aktif|GAGAL}'::text[]; exception when others then c := c || '{Petugas tidak bisa mengatur masa aktif|LOLOS}'::text[]; end;
    e := admin_decide_payment(q, true); c := c || ('Petugas menyetujui bukti|' || case when e > now() + interval '110 days' and (select plan from payments where user_id = u) = k then 'LOLOS' else 'GAGAL' end);
    perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true); perform set_config('request.jwt.claim.sub', a::text, true);
    c := c || ('Tambah 7 hari gratis tidak menjadi pendapatan|' || case when admin_atur_masa(u, 7) = e + interval '7 days' and (select count(*) from payments where user_id = u) = 1 then 'LOLOS' else 'GAGAL' end);
    begin perform admin_ringkasan(); c := c || '{Admin biasa tidak melihat pendapatan|GAGAL}'::text[]; exception when others then c := c || '{Admin biasa tidak melihat pendapatan|LOLOS}'::text[]; end;
    perform admin_nonaktif(u, true); c := c || ('Akun nonaktif tidak bisa mencatat|' || case when not _has_access(u) then 'LOLOS' else 'GAGAL' end); perform admin_nonaktif(u, false);
    perform set_config('request.jwt.claims', json_build_object('sub', s, 'role', 'authenticated')::text, true); perform set_config('request.jwt.claim.sub', s::text, true);
    j := admin_ringkasan(); c := c || ('Ringkasan pendapatan berjalan|' || case when jsonb_array_length(j->'bulan') = 12 and (j->'dipakai'->>k)::int = 1 then 'LOLOS' else 'GAGAL' end);
    c := c || ('Semua tindakan tercatat|' || case when (select count(*) from riwayat_admin where pelaku in (s, a, t)) >= 7 then 'LOLOS' else 'GAGAL' end);
    insert into routines (id, user_id, name, frequency, target) values (r, u, 'Murajaah', 'daily', 2); insert into widget_devices (user_id, token_hash) values (u, _sidik('uji-' || u));
    perform widget_jumlah('uji-' || u, r, 1, (now() at time zone 'Asia/Jakarta')::date); j := widget_data('uji-' || u);
    c := c || ('Widget menampilkan 1 dari 2|' || case when (j->'rutinitas'->0->>'jumlah')::int = 1 and (j->'rutinitas'->0->>'target')::int = 2 then 'LOLOS' else 'GAGAL' end);
    c := c || ('Daftar email berjalan|' || case when exists (select 1 from _email_jatuh_tempo() where user_id = u and jenis = 'aktif') then 'LOLOS' else 'GAGAL' end);
    perform * from _due_reminders(now(), 7, 1448, current_date - 5); c := c || '{Pengingat berjalan|LOLOS}'::text[];
    raise exception 'BATALKAN_UJI';
  exception when others then if sqlerrm <> 'BATALKAN_UJI' then c := c || ('Pengujian terhenti|GAGAL: ' || sqlerrm); end if;
  end;
  return query select x.n::int, split_part(x.v, '|', 1), substr(x.v, strpos(x.v, '|') + 1) from unnest(c) with ordinality x(v, n);
end $uji$;
select * from pg_temp.uji_delapan()
union all select 20, 'Super admin sekarang', coalesce(string_agg(email, ', '), 'BELUM ADA') from profiles where role = 'admin' and coalesce(peran, 'super') = 'super'
union all select 21, 'Paket sekarang', string_agg(nama || ' ' || _rp(harga) || coalesce(' (promo ' || _rp(harga_promo) || ')', ''), ', ' order by harga) from paket
order by 1;
