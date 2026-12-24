-- Kashari: pembaruan 24 Desember 2026.
-- Isi: transaksi berulang, target tabungan, foto struk, impor Excel, bukti pembayaran, dan perbaikan hasil audit.
-- Cara: buka Supabase, SQL Editor, New query, tempel seluruh isi berkas ini, lalu Run. Aman dijalankan lebih dari sekali.
-- Bila ada galat, tidak ada yang berubah. Di akhir muncul tabel pemeriksaan; semuanya harus LOLOS.
begin;
-- ---------------------------------------------------------------------
-- 10. TRANSAKSI BERULANG, TARGET TABUNGAN, FOTO STRUK, IMPOR, DAN BUKTI PEMBAYARAN
-- ---------------------------------------------------------------------
create table if not exists recurring (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80), type text not null check (type in ('income','expense')),
  amount numeric not null check (amount > 0 and amount <= 1000000000000 and amount = trunc(amount)),
  category text check (length(category) <= 60), business text check (length(business) <= 60), wallet_account_id uuid references wallet_accounts(id) on delete set null,
  frequency text not null check (frequency in ('weekly','monthly','yearly')), next_date date not null check (next_date between '2000-01-01' and '2100-12-31'),
  anchor int not null default 1 check (anchor between 1 and 31), auto boolean not null default false, is_active boolean not null default true, created_at timestamptz not null default now()
);
create table if not exists goals (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80), target numeric not null check (target > 0 and target <= 1000000000000 and target = trunc(target)),
  saved numeric not null default 0 check (saved >= 0 and saved <= 1000000000000 and saved = trunc(saved)), due_date date check (due_date between '2000-01-01' and '2100-12-31'),
  created_at timestamptz not null default now()
);
create table if not exists receipts (
  transaction_id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade, path text not null check (length(path) <= 200), created_at timestamptz not null default now()
);
create table if not exists payment_requests (
  id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade, plan text not null check (plan in ('month','year')), amount numeric not null,
  path text not null check (length(path) <= 200), status text not null default 'menunggu' check (status in ('menunggu','disetujui','ditolak','diganti')), note text check (length(note) <= 300),
  created_at timestamptz not null default now(), decided_at timestamptz
);
create index if not exists recurring_user on recurring (user_id, next_date); create index if not exists goals_user on goals (user_id); create index if not exists receipts_user on receipts (user_id);
create index if not exists payment_requests_user on payment_requests (user_id); create unique index if not exists payment_requests_satu on payment_requests (user_id) where status = 'menunggu';
do $$
declare t text;
begin
  foreach t in array array['recurring','goals','receipts'] loop
    execute format('alter table %I enable row level security', t); execute format('revoke all on %I from anon, authenticated', t); execute format('grant select, insert, update, delete on %I to authenticated', t); execute format('grant all on %I to service_role', t);
    execute format('drop policy if exists baca on %I', t); execute format('drop policy if exists tambah on %I', t); execute format('drop policy if exists ubah on %I', t); execute format('drop policy if exists hapus on %I', t);
    execute format('create policy baca on %I for select to authenticated using (user_id = (select auth.uid()))', t);
    execute format('create policy tambah on %I for insert to authenticated with check (user_id = (select auth.uid()) and (select has_access()))', t);
    execute format('create policy ubah on %I for update to authenticated using (user_id = (select auth.uid()) and (select has_access())) with check (user_id = (select auth.uid()))', t);
    execute format('create policy hapus on %I for delete to authenticated using (user_id = (select auth.uid()) and (select has_access()))', t);
  end loop;
end $$;
revoke insert, update on receipts from authenticated;
alter table payment_requests enable row level security; revoke all on payment_requests from anon, authenticated; grant select on payment_requests to authenticated; grant all on payment_requests to service_role;
drop policy if exists baca on payment_requests; create policy baca on payment_requests for select to authenticated using (user_id = (select auth.uid()) or (select is_admin()));

-- Tanggal berikutnya. "anchor" menjaga tanggal 31 tetap di akhir bulan, tidak bergeser menjadi 28.
create or replace function _next_date(p_frequency text, p_date date, p_anchor int) returns date language sql immutable set search_path = public as $$
  select case when p_frequency = 'weekly' then p_date + 7 else (x.awal + (least(p_anchor, extract(day from x.awal + interval '1 month - 1 day')::int) - 1))::date end
  from (select (date_trunc('month', p_date) + case when p_frequency = 'yearly' then interval '1 year' else interval '1 month' end)::date as awal) x
$$;
-- Satu jatuh tempo selalu menghasilkan nomor transaksi yang sama, jadi tidak mungkin tercatat dua kali.
create or replace function _record_recurring(r recurring) returns void language plpgsql security definer set search_path = public as $$
begin
  perform _save_transaction(r.user_id, md5('berulang' || r.id || r.next_date)::uuid, r.next_date, r.type, r.amount, r.wallet_account_id, case when coalesce(r.business, '') = '' then coalesce(r.category, 'Lain-lain') end, r.business, r.name, false);
end $$;
create or replace function _run_recurring(p_user uuid) returns int language plpgsql security definer set search_path = public as $$
declare r recurring; h date; n int := 0; i int;
begin
  if not _has_access(p_user) then return 0; end if;
  select (now() at time zone timezone)::date into h from user_settings where user_id = p_user; h := coalesce(h, (now() at time zone 'Asia/Jakarta')::date);
  for r in select * from recurring where user_id = p_user and auto and is_active and next_date <= h order by next_date for update skip locked loop
    begin
      i := 0;
      while r.next_date <= h and i < 60 loop
        perform _record_recurring(r); r.next_date := _next_date(r.frequency, r.next_date, r.anchor); i := i + 1;
      end loop;
      update recurring set next_date = r.next_date where id = r.id; n := n + i;
    exception when others then raise notice 'berulang %: %', r.id, sqlerrm; -- misalnya rekeningnya sudah dihapus; tetap tampil terlambat di aplikasi
    end;
  end loop;
  return n;
end $$;
create or replace function run_recurring() returns int language sql security definer set search_path = public as $$ select _run_recurring(auth.uid()) $$;
create or replace function _run_all_recurring() returns int language sql security definer set search_path = public as $$
  select coalesce(sum(_run_recurring(x.user_id)), 0)::int from (select distinct user_id from recurring where auto and is_active and next_date <= current_date + 1) x
$$;
create or replace function record_recurring(p_id uuid, p_date date, p_skip boolean default false) returns date language plpgsql security definer set search_path = public as $$
declare r recurring; d date;
begin
  perform _require_access(auth.uid());
  select * into r from recurring where id = p_id and user_id = auth.uid() for update;
  if not found then raise exception 'Data tidak ditemukan'; end if;
  if r.next_date <> p_date then return r.next_date; end if; -- sudah dicatat dari perangkat lain
  if not p_skip then perform _record_recurring(r); end if;
  d := _next_date(r.frequency, r.next_date, r.anchor); update recurring set next_date = d where id = p_id; return d;
end $$;
create or replace function adjust_goal(p_id uuid, p_amount numeric) returns numeric language plpgsql security definer set search_path = public as $$
declare s numeric;
begin
  perform _require_access(auth.uid()); perform _check_amount(abs(p_amount));
  update goals set saved = saved + p_amount where id = p_id and user_id = auth.uid() and saved + p_amount >= 0 returning saved into s;
  if s is null then raise exception 'Jumlah yang diambil melebihi yang terkumpul'; end if; return s;
end $$;
create or replace function save_receipt(p_id uuid, p_path text) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid();
begin
  perform _require_access(u);
  if p_path is null or p_path !~ ('^' || u || '/[0-9a-zA-Z-]{1,80}\.jpg$') then raise exception 'Foto tidak dikenal'; end if;
  if not exists (select 1 from finance_records where id = p_id and user_id = u) and not exists (select 1 from business_records where id = p_id and user_id = u) then raise exception 'Transaksi tidak ditemukan'; end if;
  if (select count(*) from receipts where user_id = u) >= 2000 then raise exception 'Batas 2.000 foto struk sudah tercapai'; end if;
  insert into receipts (transaction_id, user_id, path) values (p_id, u, p_path) on conflict (transaction_id) do update set path = excluded.path, created_at = now() where receipts.user_id = u;
end $$;
create or replace function delete_transaction(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
begin perform _delete_transaction(auth.uid(), p_id); delete from receipts where transaction_id = p_id and user_id = auth.uid(); end $$;

-- Impor: baris yang sama tidak masuk dua kali. Dengan p_keep, saldo sekarang tidak berubah karena saldo awal ikut disesuaikan.
create or replace function import_transactions(p_rows jsonb, p_keep boolean default true) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); x jsonb; k uuid; c text; b text; a text; w uuid; masuk int := 0; lewat int := 0; ubah jsonb := '{}'; v numeric; g record;
begin
  perform _require_access(u);
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 500 then raise exception 'Data impor terlalu besar'; end if;
  for x in select * from jsonb_array_elements(p_rows) loop
    w := (x->>'w')::uuid; c := left(trim(coalesce(x->>'c', '')), 60); b := left(trim(coalesce(x->>'b', '')), 60);
    if (x->>'d')::date not between '1990-01-01' and current_date + 366 then raise exception 'Tanggal % di luar jangkauan', x->>'d'; end if;
    if b <> '' then
      select name into a from business_names where user_id = u and lower(name) = lower(b) limit 1;
      if a is null then insert into business_names (user_id, name) values (u, b); else b := a; end if;
    else
      if c = '' or lower(c) = 'debt' then c := 'Lain-lain'; end if;
      if x->>'t' = 'expense' then
        select name into a from finance_categories where user_id = u and lower(name) = lower(c) limit 1;
        if a is null then insert into finance_categories (user_id, name, budget) values (u, c, 0); else c := a; end if;
      end if;
    end if;
    k := md5(concat_ws('|', u, x->>'d', x->>'t', x->>'a', w, lower(c), lower(b), x->>'n', x->>'k'))::uuid;
    if exists (select 1 from finance_records where id = k) or exists (select 1 from business_records where id = k) then lewat := lewat + 1; continue; end if;
    perform _save_transaction(u, k, (x->>'d')::date, x->>'t', (x->>'a')::numeric, w, nullif(c, ''), nullif(b, ''), x->>'n', false);
    v := case when x->>'t' = 'income' then 1 else -1 end * (x->>'a')::numeric; ubah := jsonb_set(ubah, array[w::text], to_jsonb(coalesce((ubah->>(w::text))::numeric, 0) + v)); masuk := masuk + 1;
  end loop;
  if p_keep then
    for g in select key::uuid as id, value::numeric as n from jsonb_each_text(ubah) loop
      update wallet_accounts set balance = balance - g.n, opening_balance = opening_balance - g.n where id = g.id and user_id = u;
    end loop;
  end if;
  return jsonb_build_object('masuk', masuk, 'lewat', lewat);
end $$;

-- Kategori atau bisnis yang ganti nama ikut berganti di transaksi berulang.
create or replace function _rename_recurring(p_user uuid, p_old text, p_new text, p_business boolean) returns void language sql security definer set search_path = public as $$
  update recurring set category = case when p_business then category else p_new end, business = case when p_business then p_new else business end
  where user_id = p_user and case when p_business then business = p_old else coalesce(business, '') = '' and category = p_old and type = 'expense' end
$$;

create or replace function request_payment(p_id uuid, p_plan text, p_path text) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); a numeric;
begin
  if u is null then raise exception 'BELUM_MASUK'; end if;
  if p_plan is null or p_plan not in ('month','year') then raise exception 'Paket tidak dikenal'; end if;
  if p_path is null or p_path !~ ('^' || u || '/[0-9a-zA-Z-]{1,80}\.jpg$') then raise exception 'Bukti transfer belum terunggah'; end if;
  if (select count(*) from payment_requests where user_id = u and created_at > now() - interval '1 day') >= 5 then raise exception 'Terlalu banyak kiriman hari ini. Hubungi admin lewat WhatsApp'; end if;
  select case when p_plan = 'year' then yearly_price else monthly_price end into a from app_settings;
  update payment_requests set status = 'diganti', decided_at = now() where user_id = u and status = 'menunggu' and id <> p_id;
  insert into payment_requests (id, user_id, plan, amount, path) values (p_id, u, p_plan, a, p_path) on conflict (id) do nothing;
end $$;
create or replace function admin_decide_payment(p_id uuid, p_ok boolean, p_note text default null) returns timestamptz language plpgsql security definer set search_path = public as $$
declare r payment_requests; e timestamptz;
begin
  if not is_admin() then raise exception 'Khusus admin'; end if;
  select * into r from payment_requests where id = p_id for update;
  if not found then raise exception 'Kiriman tidak ditemukan'; end if;
  if r.status <> 'menunggu' then raise exception 'Kiriman ini sudah diproses'; end if;
  if p_ok then e := admin_extend(r.user_id, r.plan); end if;
  update payment_requests set status = case when p_ok then 'disetujui' else 'ditolak' end, note = nullif(left(trim(coalesce(p_note, '')), 300), ''), decided_at = now() where id = p_id;
  return e;
end $$;

do $$
declare f record; p record;
begin
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname in ('_next_date','_record_recurring','_run_recurring','_run_all_recurring','_rename_recurring',
      'run_recurring','record_recurring','adjust_goal','save_receipt','delete_transaction','import_transactions','request_payment','admin_decide_payment') loop
    execute 'revoke all on function ' || f.sig || ' from public, anon, authenticated'; execute 'grant execute on function ' || f.sig || ' to service_role';
    if f.proname not like E'\\_%' then execute 'grant execute on function ' || f.sig || ' to authenticated'; end if;
  end loop;
  -- Foto struk dan bukti transfer bersifat pribadi: hanya pemiliknya, dan admin khusus untuk bukti transfer.
  if to_regclass('storage.objects') is not null then
    insert into storage.buckets (id, name, public) values ('struk', 'struk', false), ('bukti', 'bukti', false) on conflict (id) do update set public = false;
    update storage.buckets set file_size_limit = 1048576, allowed_mime_types = array['image/jpeg'] where id in ('struk', 'bukti');
    for p in select policyname from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'ksh_%' loop execute format('drop policy %I on storage.objects', p.policyname); end loop;
    create policy ksh_lihat on storage.objects for select to authenticated using (bucket_id in ('avatars', 'struk', 'bukti') and (storage.foldername(name))[1] = (select auth.uid())::text);
    create policy ksh_admin on storage.objects for select to authenticated using (bucket_id = 'bukti' and (select is_admin()));
    create policy ksh_struk on storage.objects for insert to authenticated with check (bucket_id = 'struk' and (storage.foldername(name))[1] = (select auth.uid())::text and (select has_access()));
    create policy ksh_bukti on storage.objects for insert to authenticated with check (bucket_id = 'bukti' and (storage.foldername(name))[1] = (select auth.uid())::text);
    create policy ksh_hapus on storage.objects for delete to authenticated using (bucket_id = 'struk' and (storage.foldername(name))[1] = (select auth.uid())::text);
  end if;
end $$;


-- Fungsi yang diperbarui
create or replace function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, full_name, role, status, trial_ends_at)
  values (new.id, new.email, left(new.raw_user_meta_data->>'full_name', 80), 'user', 'trial',
    now() + make_interval(days => coalesce((select trial_days from app_settings), 30)))
  on conflict (id) do nothing;
  insert into user_settings (user_id) values (new.id) on conflict do nothing;
  insert into finance_categories (user_id, name, budget)
  select new.id, n, 0 from unnest(array['Jajan','Kebutuhan','Transport','Sedekah','Lain-lain']) n
  where not exists (select 1 from finance_categories where user_id = new.id);
  return new;
end $$;
create or replace function _check_amount(p numeric) returns void language plpgsql immutable as $$
begin
  if p > 1000000000000 then raise exception 'Nominal paling besar Rp1.000.000.000.000'; end if;
  if p is null or p <= 0 or p <> trunc(p) then raise exception 'Nominal harus lebih dari 0 dan tanpa koma'; end if;
end $$;
create or replace function _delete_transaction(p_user uuid, p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := p_user; r record;
begin
  perform _require_access(u);
  delete from finance_records where id = p_id and user_id = u returning type::text as type, amount::numeric as amount, wallet_account_id into r;
  if not found then
    delete from business_records where id = p_id and user_id = u returning type::text as type, amount::numeric as amount, wallet_account_id into r;
    if not found then raise exception 'Transaksi tidak ditemukan'; end if;
  end if;
  perform _wallet_add(u, r.wallet_account_id, case when r.type = 'income' then -r.amount else r.amount end);
end $$;
create or replace function set_wallet_balance(p_wallet uuid, p_balance numeric) returns void
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); b numeric;
begin
  perform _require_access(u);
  if p_balance is null or abs(p_balance) > 1000000000000 then raise exception 'Saldo paling besar Rp1.000.000.000.000'; end if;
  select balance into b from wallet_accounts where id = p_wallet and user_id = u for update;
  if not found then raise exception 'Rekening tidak ditemukan'; end if;
  if b = p_balance then return; end if;
  insert into wallet_adjustments (user_id, wallet_account_id, amount, date) values (u, p_wallet, p_balance - b,
    (now() at time zone coalesce((select timezone from user_settings where user_id = u), 'Asia/Jakarta'))::date);
  update wallet_accounts set balance = p_balance where id = p_wallet;
end $$;
create or replace function move_balance(p_id uuid, p_from uuid, p_to uuid, p_amount numeric, p_date date default current_date, p_notes text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); b numeric;
begin
  perform _require_access(u);
  perform _check_amount(p_amount);
  if p_from is null or p_to is null or p_from = p_to then raise exception 'Pilih dua rekening yang berbeda'; end if;
  if exists (select 1 from wallet_transfers where id = p_id) then return p_id; end if;
  perform 1 from wallet_accounts where id in (p_from, p_to) and user_id = u order by id for update; -- urutan tetap mencegah saling tunggu
  select balance into b from wallet_accounts where id = p_from and user_id = u;
  if b is null then raise exception 'Rekening tidak ditemukan'; end if;
  if b < p_amount then raise exception 'Saldo tidak cukup'; end if;
  insert into wallet_transfers (id, user_id, from_account_id, to_account_id, amount, date, notes) values (p_id, u, p_from, p_to, p_amount, p_date, p_notes);
  perform _wallet_add(u, p_from, -p_amount);
  perform _wallet_add(u, p_to, p_amount);
  return p_id;
end $$;
create or replace function delete_debt_payment(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); r record; t text;
begin
  perform _require_access(u);
  delete from debt_payments where id = p_id and user_id = u returning * into r;
  if not found then raise exception 'Pembayaran tidak ditemukan'; end if;
  update debts set remaining_amount = remaining_amount + r.amount, status = 'active' where id = r.debt_id and user_id = u returning type into t;
  perform _wallet_add(u, r.wallet_account_id, case when t = 'payable' then r.amount else -r.amount end);
end $$;
create or replace function delete_debt(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); d record; r record;
begin
  perform _require_access(u);
  select * into d from debts where id = p_id and user_id = u for update;
  if not found then raise exception 'Data hutang tidak ditemukan'; end if;
  for r in select * from debt_payments where debt_id = p_id and user_id = u loop
    perform _wallet_add(u, r.wallet_account_id, case when d.type = 'payable' then r.amount else -r.amount end);
  end loop;
  perform _wallet_add(u, d.wallet_account_id, case when d.type = 'payable' then -d.amount else d.amount end);
  delete from debt_payments where debt_id = p_id;
  delete from debts where id = p_id;
end $$;
create or replace function rename_category(p_id uuid, p_name text) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); o text;
begin
  perform _require_access(u);
  if coalesce(trim(p_name), '') = '' then raise exception 'Nama wajib diisi'; end if;
  if exists (select 1 from finance_categories where user_id = u and lower(name) = lower(trim(p_name)) and id <> p_id) then raise exception 'Nama itu sudah dipakai'; end if;
  select name into o from finance_categories where id = p_id and user_id = u;
  if not found then raise exception 'Kategori tidak ditemukan'; end if;
  update finance_categories set name = trim(p_name) where id = p_id;
  update finance_records set category = trim(p_name) where user_id = u and category = o;
  perform _rename_recurring(u, o, trim(p_name), false);
end $$;
create or replace function rename_business(p_id uuid, p_name text) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); o text;
begin
  perform _require_access(u);
  if coalesce(trim(p_name), '') = '' then raise exception 'Nama wajib diisi'; end if;
  if exists (select 1 from business_names where user_id = u and lower(name) = lower(trim(p_name)) and id <> p_id) then raise exception 'Nama itu sudah dipakai'; end if;
  select name into o from business_names where id = p_id and user_id = u;
  if not found then raise exception 'Bisnis tidak ditemukan'; end if;
  update business_names set name = trim(p_name) where id = p_id;
  update business_records set business_name = trim(p_name) where user_id = u and business_name = o;
  perform _rename_recurring(u, o, trim(p_name), true);
end $$;
create or replace function _telegram_link(p_code text, p_chat text, p_name text) returns boolean language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  if exists (select 1 from telegram_links l join telegram_codes c on c.code = p_code where l.chat_id = p_chat and l.user_id <> c.user_id) then raise exception 'CHAT_TERPAKAI'; end if;
  delete from telegram_codes where code = p_code and expires_at > now() returning user_id into u;
  if u is null then return false; end if;
  delete from telegram_links where chat_id = p_chat and user_id <> u;
  insert into telegram_links (user_id, chat_id, telegram_name) values (u, p_chat, p_name)
  on conflict (user_id) do update set chat_id = excluded.chat_id, telegram_name = excluded.telegram_name, linked_at = now();
  return true;
end $$;
create or replace function _delete_user_data(p_user uuid) returns void language plpgsql security definer set search_path = public as $$
declare t text;
begin
  foreach t in array array['recurring','goals','receipts','payment_requests','reminder_log','telegram_codes','telegram_links','routine_logs','routines','daily_schedule_logs','weekly_schedules','schedule_time_blocks',
    'daily_tasks','daily_task_templates','weekly_tasks','monthly_tasks','notifications','agendas','todos','ideas','debt_payments','debts','wallet_adjustments','wallet_transfers',
    'finance_records','business_records','monthly_budgets','finance_categories','business_names','wallet_history','wallet_accounts','payments','user_settings'] loop
    if to_regclass('public.' || t) is not null then execute format('delete from public.%I where user_id = $1', t) using p_user; end if;
  end loop;
  delete from profiles where id = p_user;
end $$;
create or replace function _carry_budgets(p_user uuid, p_month int, p_year int, p_calendar text) returns int language plpgsql security definer set search_path = public as $$
declare a record; n int;
begin
  if p_month is null or p_month not between 1 and 12 or p_calendar not in ('gregorian','hijri') or not _has_access(p_user) then return 0; end if;
  perform pg_advisory_xact_lock(hashtext('budget' || p_user));
  if exists (select 1 from monthly_budgets where user_id = p_user and month = p_month and year = p_year and calendar_type = p_calendar) then return 0; end if;
  select month, year, calendar_type into a from monthly_budgets where user_id = p_user
    and (calendar_type <> p_calendar or year * 12 + month < p_year * 12 + p_month)
    order by calendar_type = p_calendar desc, year desc, month desc limit 1;
  if not found then return 0; end if;
  insert into monthly_budgets (user_id, category_id, month, year, calendar_type, amount)
  select p_user, category_id, p_month, p_year, p_calendar, max(amount) from monthly_budgets
  where user_id = p_user and calendar_type = a.calendar_type and month = a.month and year = a.year group by category_id;
  get diagnostics n = row_count; return n;
exception when others then raise warning 'budget %: %', p_user, sqlerrm; return 0; -- satu akun bermasalah tidak menghentikan yang lain
end $$;
create or replace function _carry_all(p_hijri_month int, p_hijri_year int) returns int language sql security definer set search_path = public as $$
  select _run_all_recurring();
  select coalesce(sum(_carry_budgets(x.user_id, x.m, x.y, x.calendar)), 0)::int from (
    select s.user_id, s.calendar, case when s.calendar = 'hijri' then p_hijri_month else extract(month from now() at time zone s.timezone)::int end as m,
      case when s.calendar = 'hijri' then p_hijri_year else extract(year from now() at time zone s.timezone)::int end as y from user_settings s
    where exists (select 1 from telegram_links l where l.user_id = s.user_id and l.reminders) or exists (select 1 from push_subscriptions q where q.user_id = s.user_id)
  ) x where not exists (select 1 from monthly_budgets b where b.user_id = x.user_id and b.calendar_type = x.calendar and b.month = x.m and b.year = x.y)
$$;
create or replace function save_budgets(p_items jsonb, p_month int, p_year int, p_calendar text) returns void
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); i jsonb;
begin
  perform _require_access(u);
  if p_month is null or p_month not between 1 and 12 or p_year is null or p_year not between 1400 and 2100 or p_calendar not in ('gregorian','hijri') then raise exception 'Periode tidak valid'; end if;
  if jsonb_array_length(p_items) > 300 then raise exception 'Data terlalu banyak'; end if;
  perform pg_advisory_xact_lock(hashtext('budget' || u));
  for i in select * from jsonb_array_elements(p_items) loop
    if not exists (select 1 from finance_categories where id = (i->>'category_id')::uuid and user_id = u) then raise exception 'Kategori tidak ditemukan'; end if;
    delete from monthly_budgets where user_id = u and category_id = (i->>'category_id')::uuid and month = p_month and year = p_year and calendar_type = p_calendar;
    -- Nol tetap disimpan, supaya budget yang sengaja dikosongkan tidak terisi lagi dari bulan sebelumnya.
    insert into monthly_budgets (user_id, category_id, month, year, calendar_type, amount)
    values (u, (i->>'category_id')::uuid, p_month, p_year, p_calendar, greatest((i->>'amount')::numeric, 0));
  end loop;
end $$;
drop function if exists _due_reminders(timestamptz, int, int, date);
create function _due_reminders(p_now timestamptz default now(), p_hijri_month int default null, p_hijri_year int default null, p_hijri_start date default null)
returns table (user_id uuid, chat_id text, key text, title text, message text, url text) language sql stable security definer set search_path = public as $$
  with u as (
    select s.*, l.chat_id, p.role, p.status, case when p.status = 'premium' then p.premium_ends_at else p.trial_ends_at end as habis, (p_now at time zone s.timezone) as lokal
    from user_settings s join profiles p on p.id = s.user_id left join telegram_links l on l.user_id = s.user_id and l.reminders
    where l.chat_id is not null or exists (select 1 from push_subscriptions q where q.user_id = s.user_id)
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
      from jatuh where remind_routine and jam >= '20:00' and jam < '20:15' group by user_id, chat_id, hari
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
    select a.user_id, a.chat_id, 'bukti:' || q.id, 'Bukti transfer masuk', coalesce(nullif(y.full_name, ''), y.email) || ' mengirim bukti paket ' || case q.plan when 'year' then 'tahunan' else 'bulanan' end || '.', '/admin'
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
revoke all on function _due_reminders(timestamptz, int, int, date) from public, anon, authenticated; grant execute on function _due_reminders(timestamptz, int, int, date) to service_role;

-- ---------------------------------------------------------------------
-- 11. PENGERASAN: hasil audit keamanan 24 Desember 2026
-- ---------------------------------------------------------------------
-- Uang dan budget hanya boleh ditulis lewat fungsi.
do $$ declare t text; begin
  foreach t in array array['finance_records','business_records','wallet_transfers','wallet_adjustments','wallet_history','debts','debt_payments','monthly_budgets','wallet_accounts',
    'agendas','daily_tasks','daily_task_templates','weekly_tasks','monthly_tasks','notifications','schedule_time_blocks','weekly_schedules','daily_schedule_logs'] loop
    if to_regclass('public.'||t) is not null then execute format('revoke insert, update, delete on public.%I from authenticated', t); end if;
  end loop; end $$;
grant update (name, kind, is_archived) on wallet_accounts to authenticated;

-- Bersihkan lalu batasi tanggal, tahun, dan nominal.
update debts set due_date = null where due_date not between '2000-01-01' and '2100-12-31';
update todos set due_date = null where due_date not between '2000-01-01' and '2100-12-31';
delete from monthly_budgets where year not between 1400 and 2100 or amount = 'NaN';
do $$ declare c record; begin
  for c in select * from (values
    ('debts','wajar_tempo','due_date is null or due_date between ''2000-01-01'' and ''2100-12-31'''),
    ('debts','wajar_mulai','start_date is null or start_date between ''1970-01-01'' and ''2100-12-31'''),
    ('debts','wajar_teks','length(person_name) <= 200 and length(coalesce(notes, '''')) <= 2000'),
    ('debt_payments','wajar_tanggal','date between ''1970-01-01'' and ''2100-12-31'''),
    ('finance_records','wajar_tanggal','date::date between ''1970-01-01'' and ''2100-12-31'''),
    ('business_records','wajar_tanggal','date::date between ''1970-01-01'' and ''2100-12-31'''),
    ('finance_records','wajar_teks','length(coalesce(category, '''')) <= 200'),
    ('business_records','wajar_teks','length(coalesce(business_name, '''')) <= 200'),
    ('wallet_transfers','wajar','length(coalesce(notes, '''')) <= 2000 and (date is null or date between ''1970-01-01'' and ''2100-12-31'')'),
    ('monthly_budgets','wajar','year between 1400 and 2100 and month between 1 and 12 and amount between 0 and 1000000000000'),
    ('todos','wajar_tempo','due_date is null or due_date between ''2000-01-01'' and ''2100-12-31'''),
    ('todos','wajar_teks','length(text) <= 5000 and length(coalesce(agenda, '''')) <= 500'),
    ('ideas','wajar_teks','length(title) <= 5000 and length(coalesce(description, '''')) <= 10000'),
    ('routines','wajar','coalesce(array_length(days, 1), 0) <= 7 and length(coalesce(legacy_key, '''')) <= 1000'),
    ('routine_logs','wajar','log_date between ''2000-01-01'' and ''2100-12-31'''),
    ('finance_categories','wajar_teks','length(name) <= 200'),
    ('business_names','wajar_teks','length(name) <= 200'),
    ('wallet_accounts','wajar_teks','length(name) <= 200 and length(kind) <= 20')) v(t, n, q) loop
    execute format('alter table public.%I drop constraint if exists %I', c.t, c.t || '_' || c.n);
    execute format('alter table public.%I add constraint %I check (%s) not valid', c.t, c.t || '_' || c.n, c.q);
  end loop; end $$;

-- Indeks per pengguna, supaya tidak melambat oleh data orang lain.
create index if not exists wallet_accounts_user     on wallet_accounts (user_id);
create index if not exists finance_categories_user  on finance_categories (user_id);
create index if not exists business_names_user      on business_names (user_id);
create index if not exists monthly_budgets_user     on monthly_budgets (user_id, year, month);
create index if not exists debts_user               on debts (user_id, due_date);
create index if not exists debt_payments_user       on debt_payments (user_id, date);
create index if not exists wallet_transfers_user    on wallet_transfers (user_id, created_at);
create index if not exists wallet_adjustments_user  on wallet_adjustments (user_id);
create index if not exists todos_user               on todos (user_id, due_date);
create index if not exists ideas_user               on ideas (user_id);
create index if not exists payments_user            on payments (user_id, created_at);
create index if not exists finance_records_wallet   on finance_records (wallet_account_id);
create index if not exists business_records_wallet  on business_records (wallet_account_id);
create index if not exists monthly_budgets_category on monthly_budgets (category_id);

-- Batas jumlah baris per pengguna.
create or replace function _batas_baris() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid; n bigint;
begin
  for u in select distinct user_id from baru loop
    execute format('select count(*) from public.%I where user_id = $1', tg_table_name) into n using u;
    if n > tg_argv[0]::bigint then raise exception 'Jumlah data sudah mencapai batas'; end if;
  end loop;
  return null;
end $$;
revoke all on function _batas_baris() from public, anon, authenticated;
do $$ declare c record; begin
  for c in select * from (values ('todos',5000),('ideas',2000),('routines',300),('routine_logs',100000),('finance_categories',200),('business_names',200),('wallet_accounts',100),
    ('finance_records',50000),('business_records',50000),('wallet_transfers',20000),('wallet_adjustments',20000),('debts',5000),('debt_payments',20000),('monthly_budgets',20000),('recurring',100),('goals',100)) v(t, n) loop
    execute format('drop trigger if exists batas_baris on public.%I', c.t);
    execute format('create trigger batas_baris after insert on public.%I referencing new table as baru for each statement execute function _batas_baris(%L)', c.t, c.n);
  end loop; end $$;

-- Centang rutinitas hanya untuk rutinitas sendiri; baris titipan orang lain dibuang.
delete from debt_payments p using debts d where d.id = p.debt_id and p.user_id is distinct from d.user_id;
delete from routine_logs g using routines r where r.id = g.routine_id and g.user_id <> r.user_id;
delete from monthly_budgets b using finance_categories c where c.id = b.category_id and b.user_id <> c.user_id;
drop policy if exists tambah on routine_logs; drop policy if exists ubah on routine_logs;
create policy tambah on routine_logs for insert to authenticated with check (user_id = (select auth.uid()) and (select has_access())
  and exists (select 1 from routines r where r.id = routine_id and r.user_id = (select auth.uid())));
create policy ubah on routine_logs for update to authenticated using (user_id = (select auth.uid()) and (select has_access()))
  with check (user_id = (select auth.uid()) and exists (select 1 from routines r where r.id = routine_id and r.user_id = (select auth.uid())));

-- Fungsi lama yang mengubah saldo tanpa riwayat.
drop function if exists transfer_balance(uuid, uuid, numeric);

-- Token bot lama tidak ikut terbaca.
revoke select on profiles from authenticated;
grant select (id, email, full_name, avatar_url, role, status, trial_ends_at, premium_ends_at, created_at) on profiles to authenticated;

-- Masa coba tidak mulai dari nol setelah akun dihapus lalu dibuat lagi.
create table if not exists masa_coba_terpakai (sidik text primary key, berakhir timestamptz not null);
alter table masa_coba_terpakai enable row level security;
revoke all on masa_coba_terpakai from anon, authenticated; grant all on masa_coba_terpakai to service_role;
create or replace function _ingat_masa_coba() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then
    if old.email is not null and old.trial_ends_at is not null then
      insert into masa_coba_terpakai values (_sidik(lower(old.email)), old.trial_ends_at) on conflict (sidik) do nothing;
    end if;
    return old;
  end if;
  new.trial_ends_at := least(new.trial_ends_at, (select berakhir from masa_coba_terpakai where sidik = _sidik(lower(new.email))));
  return new;
end $$;
revoke all on function _ingat_masa_coba() from public, anon, authenticated;
drop trigger if exists ingat_masa_coba on profiles;
create trigger ingat_masa_coba before insert or delete on profiles for each row execute function _ingat_masa_coba();

-- Jumlah berkas per pengguna dibatasi, supaya satu akun tidak memenuhi penyimpanan.
do $$ begin
  if to_regclass('storage.objects') is not null then
    execute $f$create or replace function foto_boleh(p_ember text, p_batas int) returns boolean language sql stable security definer set search_path = public, pg_temp as
      $q$ select (select count(*) from storage.objects where bucket_id = p_ember and (storage.foldername(name))[1] = auth.uid()::text) < p_batas $q$ $f$;
    revoke all on function foto_boleh(text, int) from public, anon; grant execute on function foto_boleh(text, int) to authenticated;
    drop policy if exists sft_foto_tambah on storage.objects; drop policy if exists ksh_struk on storage.objects; drop policy if exists ksh_bukti on storage.objects;
    create policy sft_foto_tambah on storage.objects for insert to authenticated with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text and foto_boleh('avatars', 20));
    create policy ksh_struk on storage.objects for insert to authenticated with check (bucket_id = 'struk' and (storage.foldername(name))[1] = (select auth.uid())::text and (select has_access()) and foto_boleh('struk', 2000));
    create policy ksh_bukti on storage.objects for insert to authenticated with check (bucket_id = 'bukti' and (storage.foldername(name))[1] = (select auth.uid())::text and foto_boleh('bukti', 40));
  end if; end $$;

-- Setelah kata sandi diganti, notifikasi dan widget di perangkat lain ikut berhenti.
create or replace function lepas_perangkat_lain(p_endpoint text default null, p_widget uuid[] default '{}') returns void language sql security definer set search_path = public as $$
  delete from push_subscriptions where user_id = auth.uid() and endpoint is distinct from p_endpoint;
  delete from widget_codes where user_id = auth.uid();
  delete from widget_devices where user_id = auth.uid() and id <> all (coalesce(p_widget, '{}'));
$$;
revoke all on function lepas_perangkat_lain(text, uuid[]) from public, anon; grant execute on function lepas_perangkat_lain(text, uuid[]) to authenticated;

-- Pengerasan: tabel sementara tidak bisa menyamar sebagai tabel aplikasi.
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig from pg_proc p where pronamespace = 'public'::regnamespace and prosecdef loop
    execute 'alter function ' || f.sig || ' set search_path = public, pg_temp';
  end loop; end $$;


notify pgrst, 'reload schema';
commit;

create or replace function pg_temp.uji_lima() returns table (nomor int, pemeriksaan text, hasil text) language plpgsql set search_path = public as $uji$
declare u uuid := gen_random_uuid(); a uuid := gen_random_uuid(); w uuid := gen_random_uuid(); r uuid := gen_random_uuid(); q uuid := gen_random_uuid(); g uuid := gen_random_uuid(); c text[] := '{}'; s numeric; j jsonb; e timestamptz;
begin
  begin
    insert into auth.users (id, email) values (u, 'uji-' || u || '@contoh.invalid'), (a, 'uji-' || a || '@contoh.invalid'); update profiles set role = 'admin' where id = a;
    perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true); perform set_config('request.jwt.claim.sub', u::text, true);
    perform create_wallet(w, 'Uji', 'cash', 1000000);
    insert into recurring (id, user_id, name, type, amount, category, wallet_account_id, frequency, next_date, anchor, auto) values (r, u, 'Kos', 'expense', 100000, 'Lain-lain', w, 'weekly', current_date - 15, 1, true);
    perform run_recurring(); perform run_recurring(); select balance into s from wallet_accounts where id = w;
    c := c || ('Transaksi berulang otomatis|' || case when s = 700000 then 'LOLOS' else 'GAGAL: saldo ' || s end);
    insert into goals (id, user_id, name, target) values (g, u, 'Umrah', 30000000);
    c := c || ('Target tabungan|' || case when adjust_goal(g, 500000) = 500000 then 'LOLOS' else 'GAGAL' end);
    j := import_transactions(jsonb_build_array(jsonb_build_object('d', '2026-01-05', 't', 'expense', 'a', 25000, 'w', w, 'c', 'Jajan', 'n', 'Bakso', 'k', 0), jsonb_build_object('d', '2026-01-06', 't', 'income', 'a', 90000, 'w', w, 'b', 'Toko', 'n', 'Jual', 'k', 0)));
    select balance into s from wallet_accounts where id = w;
    c := c || ('Impor Excel tanpa mengubah saldo|' || case when j->>'masuk' = '2' and s = 700000 then 'LOLOS' else 'GAGAL: ' || j::text || ' saldo ' || s end);
    perform delete_transaction((select id from transactions where user_id = u and notes = 'Jual')); perform delete_transaction((select id from transactions where user_id = u and notes = 'Bakso')); select balance into s from wallet_accounts where id = w;
    c := c || ('Hapus transaksi bisnis lalu pribadi|' || case when s = 635000 then 'LOLOS' else 'GAGAL: saldo ' || s end);
    c := c || ('Saldo cocok dengan riwayat|' || case when not exists (select 1 from wallet_check k where k.user_id = u and k.difference <> 0) then 'LOLOS' else 'GAGAL' end);
    perform request_payment(q, 'year', u || '/bukti.jpg');
    begin perform admin_decide_payment(q, true); c := c || '{Pengguna tidak bisa menyetujui sendiri|GAGAL}'::text[]; exception when others then c := c || ('Pengguna tidak bisa menyetujui sendiri|' || case when sqlerrm like '%Khusus admin%' then 'LOLOS' else 'GAGAL: ' || sqlerrm end); end;
    perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true); perform set_config('request.jwt.claim.sub', a::text, true);
    e := admin_decide_payment(q, true); c := c || ('Admin menyetujui bukti transfer|' || case when e > now() + interval '1 year' then 'LOLOS' else 'GAGAL' end);
    begin insert into todos (user_id, text) values (u, repeat('a', 6000)); c := c || '{Batas panjang tulisan|GAGAL}'::text[]; exception when others then c := c || '{Batas panjang tulisan|LOLOS}'::text[]; end;
    begin insert into routines (user_id, name, frequency) select u, 'x' || n, 'daily' from generate_series(1, 301) n; c := c || '{Batas jumlah data|GAGAL}'::text[]; exception when others then c := c || '{Batas jumlah data|LOLOS}'::text[]; end;
    update profiles set trial_ends_at = now() - interval '1 day' where id = u; delete from auth.users where id = u;
    insert into auth.users (id, email) values (g, 'uji-' || u || '@contoh.invalid'); c := c || ('Masa gratis tidak bisa diulang|' || case when not _has_access(g) then 'LOLOS' else 'GAGAL' end);
    perform * from _due_reminders(now(), 7, 1448, current_date - 5); c := c || '{Pengingat berjalan|LOLOS}'::text[];
    raise exception 'BATALKAN_UJI';
  exception when others then if sqlerrm <> 'BATALKAN_UJI' then c := c || ('Pengujian terhenti|GAGAL: ' || sqlerrm); end if;
  end;
  return query select x.n::int, split_part(x.v, '|', 1), substr(x.v, strpos(x.v, '|') + 1) from unnest(c) with ordinality x(v, n);
end $uji$;
select * from pg_temp.uji_lima()
union all select 12, 'Tulis langsung ke saldo ditutup', case when has_column_privilege('authenticated', 'public.wallet_accounts', 'balance', 'update') or has_table_privilege('authenticated', 'public.finance_records', 'insert') then 'GAGAL' else 'LOLOS' end
union all select 13, 'Penyimpanan foto struk dan bukti', case when to_regclass('storage.buckets') is null then 'BELUM: Storage tidak tersedia' else (xpath('/row/n/text()', query_to_xml($q$select case when count(*) = 2 then 'LOLOS' else 'GAGAL' end as n from storage.buckets where id in ('struk','bukti') and not public$q$, false, true, '')))[1]::text end
union all select 14, 'Data pengguna sekarang', 'Saldo tidak cocok dengan riwayat: ' || count(*) filter (where difference <> 0) || ' dari ' || count(*) || ' rekening' from wallet_check
order by 1;
