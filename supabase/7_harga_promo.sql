-- Kashari: harga promo, 25 Desember 2026.
-- Isi: harga normal, harga promo dengan tanggal berakhir, dan harga tetap untuk pendaftar selama promo.
-- Cara: buka Supabase, SQL Editor, New query, tempel seluruh isi berkas ini, lalu Run. Aman dijalankan lebih dari sekali.
-- Bila ada galat, tidak ada yang berubah. Di akhir muncul tabel pemeriksaan; semuanya harus LOLOS.
begin;
-- ---------------------------------------------------------------------
-- 13. HARGA PROMO
-- ---------------------------------------------------------------------
-- monthly_price dan yearly_price adalah harga normal. Harga promo berlaku sampai tanggal promo_until (WIB).
alter table app_settings add column if not exists promo_monthly numeric check (promo_monthly >= 0), add column if not exists promo_yearly numeric check (promo_yearly >= 0), add column if not exists promo_until date;
grant select (promo_monthly, promo_yearly, promo_until) on app_settings to anon;
-- Harga yang dijanjikan kepada satu pengguna. Hanya server yang bisa mengisinya.
alter table profiles add column if not exists kunci_bulanan numeric, add column if not exists kunci_tahunan numeric;

create or replace function _promo_aktif(a app_settings) returns boolean language sql stable set search_path = public, pg_temp as $$
  select coalesce(a.promo_until >= (now() at time zone 'Asia/Jakarta')::date and a.promo_monthly is not null and a.promo_yearly is not null, false) $$;
-- Harga untuk seorang pengguna: yang paling murah di antara harga normal, promo yang sedang berjalan, dan harga yang sudah dijanjikan.
create or replace function _harga(p_user uuid, p_plan text) returns numeric language sql stable security definer set search_path = public, pg_temp as $$
  select case when p_plan = 'year' then least(a.yearly_price, case when _promo_aktif(a) then a.promo_yearly end, p.kunci_tahunan)
    else least(a.monthly_price, case when _promo_aktif(a) then a.promo_monthly end, p.kunci_bulanan) end
  from app_settings a left join profiles p on p.id = p_user $$;
create or replace function my_prices() returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('month', _harga(auth.uid(), 'month'), 'year', _harga(auth.uid(), 'year'), 'tetap', exists (select 1 from profiles where id = auth.uid() and kunci_bulanan is not null)) $$;
-- Yang mendaftar selama promo tetap membayar harga promo setelah promonya berakhir.
create or replace function _kunci_harga() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare a app_settings;
begin
  select * into a from app_settings limit 1;
  if _promo_aktif(a) then new.kunci_bulanan := a.promo_monthly; new.kunci_tahunan := a.promo_yearly; end if;
  return new;
end $$;
drop trigger if exists kunci_harga on profiles;
create trigger kunci_harga before insert on profiles for each row execute function _kunci_harga();

create or replace function admin_extend(p_user uuid, p_plan text) returns timestamptz language plpgsql security definer set search_path = public, pg_temp as $$
declare p record; e timestamptz;
begin
  if not is_admin() then raise exception 'Khusus admin'; end if;
  if p_plan is null or p_plan not in ('month','year') then raise exception 'Paket tidak dikenal'; end if;
  select * into p from profiles where id = p_user for update;
  if not found then raise exception 'Pengguna tidak ditemukan'; end if;
  if p.status = 'premium' and p.premium_ends_at is null then raise exception 'Akun ini sudah aktif tanpa batas waktu'; end if;
  e := greatest(now(), case when p.status = 'premium' then p.premium_ends_at else p.trial_ends_at end)
       + case when p_plan = 'year' then interval '1 year' else interval '1 month' end;
  insert into payments (user_id, plan, amount, previous_status, previous_ends_at, ends_at, created_by) values (p_user, p_plan, _harga(p_user, p_plan), p.status, p.premium_ends_at, e, auth.uid());
  update profiles set status = 'premium', premium_ends_at = e where id = p_user;
  return e;
end $$;
create or replace function request_payment(p_id uuid, p_plan text, p_path text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'BELUM_MASUK'; end if;
  if p_plan is null or p_plan not in ('month','year') then raise exception 'Paket tidak dikenal'; end if;
  if p_path is null or p_path !~ ('^' || u || '/[0-9a-zA-Z-]{1,80}\.jpg$') then raise exception 'Bukti transfer belum terunggah'; end if;
  if (select count(*) from payment_requests where user_id = u and created_at > now() - interval '1 day') >= 5 then raise exception 'Terlalu banyak kiriman hari ini. Hubungi admin lewat WhatsApp'; end if;
  update payment_requests set status = 'diganti', decided_at = now() where user_id = u and status = 'menunggu' and id <> p_id;
  insert into payment_requests (id, user_id, plan, amount, path) values (p_id, u, p_plan, _harga(u, p_plan), p_path) on conflict (id) do nothing;
end $$;
-- Disetujui dengan jumlah yang tertera saat bukti dikirim, walau harganya berubah sebelum sempat diperiksa.
create or replace function admin_decide_payment(p_id uuid, p_ok boolean, p_note text default null) returns timestamptz language plpgsql security definer set search_path = public, pg_temp as $$
declare r payment_requests; e timestamptz;
begin
  if not is_admin() then raise exception 'Khusus admin'; end if;
  select * into r from payment_requests where id = p_id for update;
  if not found then raise exception 'Kiriman tidak ditemukan'; end if;
  if r.status <> 'menunggu' then raise exception 'Kiriman ini sudah diproses'; end if;
  if p_ok then
    e := admin_extend(r.user_id, r.plan);
    update payments set amount = r.amount where user_id = r.user_id and ends_at = e;
  end if;
  update payment_requests set status = case when p_ok then 'disetujui' else 'ditolak' end, note = nullif(left(trim(coalesce(p_note, '')), 300), ''), decided_at = now() where id = p_id;
  return e;
end $$;
do $$ declare f record; begin
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname in ('_promo_aktif','_harga','_kunci_harga','my_prices','admin_extend','request_payment','admin_decide_payment') loop
    execute 'revoke all on function ' || f.sig || ' from public, anon, authenticated'; execute 'grant execute on function ' || f.sig || ' to service_role';
    if f.proname not like E'\\_%' then execute 'grant execute on function ' || f.sig || ' to authenticated'; end if;
  end loop; end $$;

-- Promo perkenalan, hanya diisi sekali. Setelah itu diatur dari halaman admin.
do $$ begin
  if exists (select 1 from app_settings where promo_until is null and monthly_price in (15000, 17500) and yearly_price = 150000) then
    -- Yang pernah membayar tetap memakai harga lama. Yang sudah mendaftar tetapi belum membayar memakai harga promo.
    update profiles p set kunci_bulanan = 15000, kunci_tahunan = 150000 where kunci_bulanan is null and exists (select 1 from payments x where x.user_id = p.id);
    update profiles set kunci_bulanan = 17500, kunci_tahunan = 150000 where kunci_bulanan is null;
    update app_settings set monthly_price = 25000, yearly_price = 220000, promo_monthly = 17500, promo_yearly = 150000, promo_until = date '2027-01-15';
  end if;
end $$;

notify pgrst, 'reload schema';
commit;

create or replace function pg_temp.uji_tujuh() returns table (nomor int, pemeriksaan text, hasil text) language plpgsql set search_path = public as $uji$
declare u uuid := gen_random_uuid(); b uuid := gen_random_uuid(); l uuid := gen_random_uuid(); m uuid := gen_random_uuid(); q uuid := gen_random_uuid(); q2 uuid := gen_random_uuid(); c text[] := '{}'; j jsonb;
begin
  begin
    update app_settings set monthly_price = 25000, yearly_price = 220000, promo_monthly = 17500, promo_yearly = 150000, promo_until = (now() at time zone 'Asia/Jakarta')::date;
    insert into auth.users (id, email) values (m, 'uji-' || m || '@contoh.invalid'), (u, 'uji-' || u || '@contoh.invalid'), (l, 'uji-' || l || '@contoh.invalid');
    update profiles set role = 'admin' where id = m; update profiles set kunci_bulanan = 15000 where id = l;
    c := c || ('Hari terakhir promo masih harga promo|' || case when _harga(u, 'month') = 17500 and _harga(u, 'year') = 150000 then 'LOLOS' else 'GAGAL' end);
    c := c || ('Pelanggan lama tetap Rp15.000|' || case when _harga(l, 'month') = 15000 then 'LOLOS' else 'GAGAL' end);
    perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true); perform set_config('request.jwt.claim.sub', u::text, true);
    perform request_payment(q, 'year', u || '/bukti.jpg');
    update app_settings set promo_until = (now() at time zone 'Asia/Jakarta')::date - 1;
    insert into auth.users (id, email) values (b, 'uji-' || b || '@contoh.invalid');
    c := c || ('Setelah promo, pendaftar baru harga normal|' || case when _harga(b, 'month') = 25000 and _harga(b, 'year') = 220000 then 'LOLOS' else 'GAGAL' end);
    j := my_prices(); c := c || ('Pendaftar saat promo tetap harga promo|' || case when (j->>'month')::numeric = 17500 and (j->>'tetap')::boolean then 'LOLOS' else 'GAGAL' end);
    perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true); perform set_config('request.jwt.claim.sub', b::text, true);
    update app_settings set promo_until = (now() at time zone 'Asia/Jakarta')::date; perform request_payment(q2, 'month', b || '/bukti.jpg'); update app_settings set promo_until = null;
    perform set_config('request.jwt.claims', json_build_object('sub', m, 'role', 'authenticated')::text, true); perform set_config('request.jwt.claim.sub', m::text, true);
    perform admin_decide_payment(q2, true);
    c := c || ('Tercatat sesuai harga saat bukti dikirim|' || case when (select amount from payments where user_id = b) = 17500 then 'LOLOS' else 'GAGAL' end);
    raise exception 'BATALKAN_UJI';
  exception when others then if sqlerrm <> 'BATALKAN_UJI' then c := c || ('Pengujian terhenti|GAGAL: ' || sqlerrm); end if;
  end;
  return query select x.n::int, split_part(x.v, '|', 1), substr(x.v, strpos(x.v, '|') + 1) from unnest(c) with ordinality x(v, n);
end $uji$;
select * from pg_temp.uji_tujuh()
union all select 6, 'Pengguna tidak bisa mengubah harganya', case when has_column_privilege('authenticated', 'public.profiles', 'kunci_bulanan', 'update') then 'GAGAL' else 'LOLOS' end
union all select 7, 'Harga sekarang', 'Normal ' || monthly_price::int || ' dan ' || yearly_price::int || ', promo ' || coalesce(promo_monthly::int::text, '-') || ' dan ' || coalesce(promo_yearly::int::text, '-') || ' sampai ' || coalesce(to_char(promo_until, 'DD-MM-YYYY'), '-') from app_settings
order by 1;
