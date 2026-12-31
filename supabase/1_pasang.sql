-- =====================================================================
-- KASHARI: PASANG
-- Jalankan seluruh isi berkas ini sekaligus di Supabase > SQL Editor.
-- Aman dijalankan ulang. Tidak menghapus tabel atau data lama.
-- Semua perubahan batal bila satu langkah gagal.
-- =====================================================================
begin;

-- Berhenti lebih awal bila tipe id tidak sesuai perkiraan.
do $$
declare t text;
begin
  select string_agg(table_name || '.' || column_name || ' = ' || data_type, ', ') into t
  from information_schema.columns
  where table_schema = 'public' and data_type <> 'uuid'
    and ((column_name = 'id' and table_name in ('profiles','finance_records','business_records','wallet_accounts',
          'wallet_transfers','debts','debt_payments','finance_categories','monthly_budgets','business_names','todos','ideas'))
      or (column_name in ('user_id','wallet_account_id') and table_name in ('finance_records','business_records','wallet_accounts','debts')));
  if t is not null then
    raise exception 'Pemasangan dihentikan, tidak ada yang berubah. Tipe kolom berbeda dari perkiraan: %', t;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 1. TABEL
-- ---------------------------------------------------------------------
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text, full_name text, role text default 'user', status text default 'trial',
  trial_ends_at timestamptz, premium_ends_at timestamptz, created_at timestamptz default now()
);
create table if not exists wallet_accounts (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  name text not null, balance numeric not null default 0, is_archived boolean default false, created_at timestamptz default now()
);
create table if not exists finance_categories (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  name text not null, budget numeric default 0, created_at timestamptz default now()
);
create table if not exists monthly_budgets (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid not null references finance_categories(id) on delete cascade,
  month int not null, year int not null, amount numeric not null, calendar_type text not null default 'gregorian', created_at timestamptz default now()
);
create table if not exists business_names (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade, name text not null
);
create table if not exists finance_records (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  date date not null, type text not null, category text, amount numeric not null, notes text,
  wallet_account_id uuid references wallet_accounts(id), created_at timestamptz default now()
);
create table if not exists business_records (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  date date not null, type text not null, business_name text, amount numeric not null, notes text,
  wallet_account_id uuid references wallet_accounts(id), created_at timestamptz default now()
);
create table if not exists wallet_transfers (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  from_account_id uuid references wallet_accounts(id), to_account_id uuid references wallet_accounts(id),
  amount numeric not null, created_at timestamptz default now()
);
create table if not exists debts (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  person_name text not null, type text not null, amount numeric not null, remaining_amount numeric not null,
  due_date date, notes text, status text not null default 'active', created_at timestamptz default now()
);
create table if not exists debt_payments (
  id uuid primary key default gen_random_uuid(), debt_id uuid not null references debts(id) on delete cascade,
  amount numeric not null, date date not null, wallet_account_id uuid, created_at timestamptz default now()
);
create table if not exists todos (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  text text not null, is_completed boolean default false, due_date date, reminder_time time, agenda text, created_at timestamptz default now()
);
create table if not exists ideas (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  title text not null, description text, is_checked boolean default false, created_at timestamptz default now()
);

-- Tabel baru
create table if not exists app_settings (
  id boolean primary key default true check (id),
  monthly_price numeric not null default 15000 check (monthly_price >= 0),
  yearly_price numeric not null default 150000 check (yearly_price >= 0),
  trial_days int not null default 30 check (trial_days between 0 and 365),
  whatsapp text not null default '082134342089',
  bank_name text not null default '', bank_account text not null default '', bank_holder text not null default '',
  bot_username text not null default ''
);
insert into app_settings (id) values (true) on conflict do nothing;

create table if not exists user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  calendar text not null default 'gregorian' check (calendar in ('gregorian','hijri')),
  timezone text not null default 'Asia/Jakarta' check (timezone in ('Asia/Jakarta','Asia/Makassar','Asia/Jayapura')),
  remind_budget boolean not null default true, remind_routine boolean not null default true,
  remind_debt boolean not null default true, weekly_summary boolean not null default false,
  onboarded boolean not null default false
);
create table if not exists wallet_adjustments (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  wallet_account_id uuid not null references wallet_accounts(id) on delete cascade,
  amount numeric not null, date date not null default current_date, created_at timestamptz not null default now()
);
create table if not exists payments (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  plan text not null check (plan in ('month','year')), amount numeric not null,
  previous_status text, previous_ends_at timestamptz, ends_at timestamptz not null,
  created_by uuid, created_at timestamptz not null default now()
);
create table if not exists routines (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  frequency text not null check (frequency in ('daily','weekly','monthly')),
  days int[] , day_of_month int check (day_of_month between 1 and 31), time time,
  remind boolean not null default true, is_active boolean not null default true,
  legacy_key text, created_at timestamptz not null default now(), unique (user_id, legacy_key)
);
create table if not exists routine_logs (
  routine_id uuid not null references routines(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null, created_at timestamptz not null default now(), primary key (routine_id, log_date)
);
create table if not exists telegram_links (
  user_id uuid primary key references auth.users(id) on delete cascade,
  chat_id text not null unique, telegram_name text, reminders boolean not null default true, linked_at timestamptz not null default now()
);
create table if not exists telegram_codes (
  code text primary key, user_id uuid not null references auth.users(id) on delete cascade, expires_at timestamptz not null
);
create table if not exists reminder_log (
  user_id uuid not null references auth.users(id) on delete cascade, key text not null,
  sent_at timestamptz not null default now(), primary key (user_id, key)
);

-- Kolom tambahan di tabel lama
alter table telegram_links add column if not exists last_transaction_id uuid;
alter table profiles add column if not exists avatar_url text;
alter table wallet_accounts add column if not exists is_archived boolean default false;
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'wallet_accounts' and column_name = 'kind') then
    alter table wallet_accounts add column kind text not null default 'bank';
    update wallet_accounts set kind = case when name ~* '(tunai|cash|dompet)' then 'cash' when name ~* '(gopay|ovo|dana|shopee|linkaja|wallet)' then 'ewallet' else 'bank' end;
  end if;
end $$;
alter table wallet_accounts add column if not exists opening_balance numeric;
alter table wallet_transfers add column if not exists date date;
alter table wallet_transfers add column if not exists notes text;
alter table debts add column if not exists wallet_account_id uuid;
alter table debts add column if not exists start_date date;
alter table debts add column if not exists remind boolean not null default true;
alter table debt_payments add column if not exists user_id uuid;
update debt_payments p set user_id = d.user_id from debts d where d.id = p.debt_id and p.user_id is null;
alter table monthly_budgets alter column calendar_type set default 'gregorian';
update monthly_budgets set calendar_type = 'gregorian' where calendar_type is null;
alter table todos add column if not exists due_date date;
alter table ideas add column if not exists description text;

create index if not exists finance_records_user_date on finance_records (user_id, date);
create index if not exists business_records_user_date on business_records (user_id, date);
create index if not exists routine_logs_user_date on routine_logs (user_id, log_date);
create index if not exists debt_payments_debt on debt_payments (debt_id);

-- ---------------------------------------------------------------------
-- 2. HAK AKSES
-- ---------------------------------------------------------------------
create or replace function is_admin() returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from profiles where id = auth.uid() and role = 'admin') $$;

create or replace function _has_access(p_user uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = p_user and (
    role = 'admin'
    or (status = 'premium' and (premium_ends_at is null or premium_ends_at > now()))
    or (coalesce(status, 'trial') <> 'premium' and trial_ends_at > now())))
$$;
create or replace function has_access() returns boolean language sql stable security definer set search_path = public as
$$ select _has_access(auth.uid()) $$;

create or replace function _require_access(p_user uuid) returns void language plpgsql stable security definer set search_path = public as $$
begin
  if p_user is null then raise exception 'BELUM_MASUK'; end if;
  if not _has_access(p_user) then raise exception 'LANGGANAN_HABIS'; end if;
end $$;

-- Hapus semua aturan lama di tabel aplikasi, lalu pasang aturan seragam.
do $$
declare p record; t text;
  milik text[] := array['wallet_accounts','finance_categories','monthly_budgets','business_names','finance_records','business_records',
    'wallet_transfers','debts','debt_payments','todos','ideas','agendas','daily_tasks','daily_task_templates','weekly_tasks','monthly_tasks',
    'notifications','schedule_time_blocks','weekly_schedules','daily_schedule_logs','wallet_history','wallet_adjustments','routines','routine_logs'];
  khusus text[] := array['profiles','app_settings','user_settings','payments','telegram_links','telegram_codes','reminder_log'];
begin
  for p in select schemaname, tablename, policyname from pg_policies where schemaname = 'public' and tablename = any (milik || khusus) loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
  foreach t in array milik loop
    if to_regclass('public.' || t) is not null and exists (select 1 from information_schema.columns
        where table_schema = 'public' and table_name = t and column_name = 'user_id') then
      execute format('alter table public.%I enable row level security', t);
      execute format('revoke all on public.%I from anon', t);
      execute format('grant select, insert, update, delete on public.%I to authenticated', t);
      execute format('grant all on public.%I to service_role', t);
      execute format('create policy baca on public.%I for select to authenticated using (user_id = (select auth.uid()))', t);
      execute format('create policy tambah on public.%I for insert to authenticated with check (user_id = (select auth.uid()) and (select has_access()))', t);
      execute format('create policy ubah on public.%I for update to authenticated using (user_id = (select auth.uid()) and (select has_access())) with check (user_id = (select auth.uid()))', t);
      execute format('create policy hapus on public.%I for delete to authenticated using (user_id = (select auth.uid()) and (select has_access()))', t);
    end if;
  end loop;
  foreach t in array khusus loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

grant select on profiles, payments, telegram_links to authenticated;
grant update (status, premium_ends_at, trial_ends_at) on profiles to authenticated;
create policy baca on profiles for select to authenticated using (id = (select auth.uid()) or (select is_admin()));
create policy admin_ubah on profiles for update to authenticated using ((select is_admin())) with check ((select is_admin()));
create policy baca on payments for select to authenticated using (user_id = (select auth.uid()) or (select is_admin()));

grant select, update on app_settings to authenticated;
grant select (id, monthly_price, yearly_price, trial_days, whatsapp, bot_username) on app_settings to anon;
create policy baca on app_settings for select to anon, authenticated using (true);
create policy admin_ubah on app_settings for update to authenticated using ((select is_admin())) with check ((select is_admin()));

grant select, insert, update on user_settings to authenticated;
create policy milik on user_settings for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant update (reminders), delete on telegram_links to authenticated;
create policy milik on telegram_links for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
-- telegram_codes dan reminder_log sengaja tanpa aturan: hanya bisa diakses server.

-- Fungsi SQL bebas sangat berbahaya bila ada. Fungsi transfer lama diganti versi yang memeriksa pemilik.
do $$
declare f record;
begin
  for f in select oid::regprocedure as sig from pg_proc where pronamespace = 'public'::regnamespace
      and proname in ('exec_sql', 'execute_sql', 'transfer_balance') loop
    execute 'drop function ' || f.sig;
  end loop;
end $$;

create or replace function save_profile(p_name text, p_avatar text default null) returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'BELUM_MASUK'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Nama wajib diisi'; end if;
  update profiles set full_name = left(trim(p_name), 80), avatar_url = coalesce(left(p_avatar, 500), avatar_url) where id = auth.uid();
end $$;

-- Akun baru: profil, pengaturan, dan kategori awal.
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
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

-- Lengkapi akun yang sudah ada.
insert into profiles (id, email, full_name, role, status, trial_ends_at)
select u.id, u.email, u.raw_user_meta_data->>'full_name', 'user', 'trial', now() + interval '30 days' from auth.users u on conflict (id) do nothing;
insert into user_settings (user_id, onboarded)
select u.id, exists (select 1 from wallet_accounts w where w.user_id = u.id) from auth.users u on conflict do nothing;

-- Sistem saldo lama: pemicu otomatis dan fungsi kembar yang bertabrakan dengan yang baru.
-- Kode aslinya disalin dulu ke cadangan.kode_lama, jadi bisa dilihat atau dikembalikan.
create schema if not exists cadangan;
create table if not exists cadangan.kode_lama (nama text primary key, isi text not null, disimpan timestamptz not null default now());
revoke all on schema cadangan from public;
do $lama$
declare x record; f regprocedure; n text;
begin
  for x in select t.tgname, t.tgrelid::regclass as tabel, pg_get_triggerdef(t.oid) as isi from pg_trigger t join pg_class c on c.oid = t.tgrelid
    where not t.tgisinternal and c.relnamespace = 'public'::regnamespace and t.tgname in
      ('trg_business_name_after','trg_business_name_before','trg_business_records_balance','trg_finance_category_after','trg_finance_category_before',
       'trg_finance_records_balance','trg_finance_records_debt_guard','trg_wallet_delete_guard') loop
    insert into cadangan.kode_lama (nama, isi) values ('pemicu ' || x.tabel || ' / ' || x.tgname, x.isi) on conflict (nama) do nothing;
    execute format('drop trigger %I on %s', x.tgname, x.tabel);
  end loop;
  foreach n in array array['get_balance_history(integer)','create_debt(text,text,numeric,date,text,uuid)','delete_debt(uuid,boolean)','pay_debt(uuid,numeric,uuid)',
      '_apply_record_to_balance()','_business_name_after()','_business_name_before()','_finance_category_after()','_finance_category_before()',
      '_guard_debt_linked_record()','_guard_wallet_delete()','_signed_amount(text,numeric)'] loop
    f := to_regprocedure('public.' || n);
    if f is not null then
      insert into cadangan.kode_lama (nama, isi) values ('fungsi ' || n, pg_get_functiondef(f)) on conflict (nama) do nothing;
      execute 'drop function ' || f;
    end if;
  end loop;
end $lama$;

-- ---------------------------------------------------------------------
-- 3. SALDO
-- Semua perubahan uang lewat fungsi di bawah: transaksi dan saldo berubah
-- bersamaan, atau batal bersamaan. Fungsi berawalan "_" hanya untuk server.
-- ---------------------------------------------------------------------
create or replace function _wallet_add(p_user uuid, p_wallet uuid, p_delta numeric) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_wallet is null or p_delta = 0 then return; end if;
  update wallet_accounts set balance = balance + p_delta where id = p_wallet and user_id = p_user;
  if not found then raise exception 'Rekening tidak ditemukan'; end if;
end $$;

create or replace function _check_amount(p numeric) returns void language plpgsql immutable as $$
begin
  if p > 1000000000000 then raise exception 'Nominal paling besar Rp1.000.000.000.000'; end if;
  if p is null or p <= 0 or p <> trunc(p) then raise exception 'Nominal harus lebih dari 0 dan tanpa koma'; end if;
end $$;

create or replace function _save_transaction(p_user uuid, p_id uuid, p_date date, p_type text, p_amount numeric, p_wallet uuid,
  p_category text, p_business text, p_notes text, p_edit boolean) returns uuid
language plpgsql security definer set search_path = public as $$
declare o_type text; o_amount numeric; o_wallet uuid; o_created timestamptz; o_kind text; n int;
begin
  perform _require_access(p_user);
  perform _check_amount(p_amount);
  if p_type is null or p_type not in ('income','expense') then raise exception 'Jenis transaksi tidak dikenal'; end if;
  if p_date is null then raise exception 'Tanggal wajib diisi'; end if;
  if p_wallet is null then raise exception 'Pilih rekening lebih dulu'; end if;
  if coalesce(trim(p_category), '') = '' and coalesce(trim(p_business), '') = '' then raise exception 'Pilih kategori lebih dulu'; end if;

  if p_edit then
    select 'personal', type, amount, wallet_account_id, created_at into o_kind, o_type, o_amount, o_wallet, o_created
      from finance_records where id = p_id and user_id = p_user for update;
    if not found then
      select 'business', type, amount, wallet_account_id, created_at into o_kind, o_type, o_amount, o_wallet, o_created
        from business_records where id = p_id and user_id = p_user for update;
      if not found then raise exception 'Transaksi tidak ditemukan'; end if;
    end if;
    perform _wallet_add(p_user, o_wallet, case when o_type = 'income' then -o_amount else o_amount end);
    if o_kind = 'personal' then delete from finance_records where id = p_id; else delete from business_records where id = p_id; end if;
  elsif exists (select 1 from business_records where id = p_id) or exists (select 1 from finance_records where id = p_id) then
    return p_id; -- sudah tersimpan sebelumnya, misalnya karena tombol ditekan dua kali
  end if;

  if coalesce(trim(p_business), '') <> '' then
    -- Jenis ditulis lewat format(%L) supaya cocok dengan kolom bertipe teks maupun pilihan tetap (enum).
    execute format('insert into business_records (id, user_id, date, type, business_name, amount, notes, wallet_account_id, created_at)
      values ($1, $2, $3, %L, $4, $5, $6, $7, $8) on conflict (id) do nothing', p_type)
      using p_id, p_user, p_date, trim(p_business), p_amount, left(trim(coalesce(p_notes, '')), 500), p_wallet, coalesce(o_created, now());
  else
    execute format('insert into finance_records (id, user_id, date, type, category, amount, notes, wallet_account_id, created_at)
      values ($1, $2, $3, %L, $4, $5, $6, $7, $8) on conflict (id) do nothing', p_type)
      using p_id, p_user, p_date, trim(p_category), p_amount, left(trim(coalesce(p_notes, '')), 500), p_wallet, coalesce(o_created, now());
  end if;
  get diagnostics n = row_count;
  if n = 1 then perform _wallet_add(p_user, p_wallet, case when p_type = 'income' then p_amount else -p_amount end); end if;
  return p_id;
end $$;
create or replace function save_transaction(p_id uuid, p_date date, p_type text, p_amount numeric, p_wallet uuid,
  p_category text default null, p_business text default null, p_notes text default null, p_edit boolean default false) returns uuid
language sql security definer set search_path = public as
$$ select _save_transaction(auth.uid(), p_id, p_date, p_type, p_amount, p_wallet, p_category, p_business, p_notes, p_edit) $$;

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
create or replace function delete_transaction(p_id uuid) returns void language sql security definer set search_path = public as $$ select _delete_transaction(auth.uid(), p_id) $$;

create or replace function create_wallet(p_id uuid, p_name text, p_kind text, p_balance numeric) returns uuid
language plpgsql security definer set search_path = public as $$
begin
  perform _require_access(auth.uid());
  if coalesce(trim(p_name), '') = '' then raise exception 'Nama rekening wajib diisi'; end if;
  if p_balance is null or abs(p_balance) > 1000000000000 then raise exception 'Saldo tidak valid'; end if;
  insert into wallet_accounts (id, user_id, name, kind, balance, opening_balance)
  values (p_id, auth.uid(), left(trim(p_name), 60), coalesce(p_kind, 'bank'), p_balance, p_balance) on conflict (id) do nothing;
  return p_id;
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
create or replace function delete_transfer(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); r record;
begin
  perform _require_access(u);
  delete from wallet_transfers where id = p_id and user_id = u returning * into r;
  if not found then raise exception 'Data pindah saldo tidak ditemukan'; end if;
  perform _wallet_add(u, r.from_account_id, r.amount);
  perform _wallet_add(u, r.to_account_id, -r.amount);
end $$;
-- Dipakai aplikasi versi lama selama masa peralihan.
create function transfer_balance(from_id uuid, to_id uuid, amount_to_transfer numeric) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform _require_access(auth.uid());
  perform _check_amount(amount_to_transfer);
  perform _wallet_add(auth.uid(), from_id, -amount_to_transfer);
  perform _wallet_add(auth.uid(), to_id, amount_to_transfer);
end $$;

-- Hutang: "payable" uang masuk lalu dibayar keluar, "receivable" sebaliknya.
create or replace function save_debt(p_id uuid, p_type text, p_person text, p_amount numeric, p_due date default null, p_notes text default null,
  p_wallet uuid default null, p_date date default current_date, p_remind boolean default true, p_edit boolean default false) returns uuid
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); d record; paid numeric; s int;
begin
  perform _require_access(u);
  perform _check_amount(p_amount);
  if p_type is null or p_type not in ('payable','receivable') then raise exception 'Jenis hutang tidak dikenal'; end if;
  if coalesce(trim(p_person), '') = '' then raise exception 'Nama orang wajib diisi'; end if;
  if p_edit then
    select * into d from debts where id = p_id and user_id = u for update;
    if not found then raise exception 'Data hutang tidak ditemukan'; end if;
    paid := d.amount - d.remaining_amount;
    if p_amount < paid then raise exception 'Jumlah tidak boleh kurang dari yang sudah dibayar'; end if;
    if p_type <> d.type and paid > 0 then raise exception 'Jenis tidak bisa diubah setelah ada pembayaran'; end if;
    perform _wallet_add(u, d.wallet_account_id, case when d.type = 'payable' then -d.amount else d.amount end);
    update debts set type = p_type, person_name = trim(p_person), amount = p_amount, remaining_amount = p_amount - paid,
      status = case when p_amount = paid then 'paid' else 'active' end, due_date = p_due, notes = p_notes,
      wallet_account_id = p_wallet, start_date = p_date, remind = p_remind where id = p_id;
  else
    insert into debts (id, user_id, type, person_name, amount, remaining_amount, status, due_date, notes, wallet_account_id, start_date, remind)
    values (p_id, u, p_type, trim(p_person), p_amount, p_amount, 'active', p_due, p_notes, p_wallet, p_date, p_remind) on conflict (id) do nothing;
    get diagnostics s = row_count;
    if s = 0 then return p_id; end if;
  end if;
  perform _wallet_add(u, p_wallet, case when p_type = 'payable' then p_amount else -p_amount end);
  return p_id;
end $$;

create or replace function pay_debt(p_id uuid, p_debt uuid, p_amount numeric, p_wallet uuid default null, p_date date default current_date) returns uuid
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); d record;
begin
  perform _require_access(u);
  perform _check_amount(p_amount);
  select * into d from debts where id = p_debt and user_id = u for update;
  if not found then raise exception 'Data hutang tidak ditemukan'; end if;
  if exists (select 1 from debt_payments where id = p_id) then return p_id; end if;
  if p_amount > d.remaining_amount then raise exception 'Pembayaran melebihi sisa hutang'; end if;
  insert into debt_payments (id, user_id, debt_id, amount, date, wallet_account_id) values (p_id, u, p_debt, p_amount, p_date, p_wallet);
  update debts set remaining_amount = remaining_amount - p_amount,
    status = case when remaining_amount = p_amount then 'paid' else 'active' end where id = p_debt;
  perform _wallet_add(u, p_wallet, case when d.type = 'payable' then -p_amount else p_amount end);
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


-- Satu daftar transaksi. "is_debt" menandai catatan hutang lama agar tidak dihitung sebagai pemasukan atau pengeluaran.
drop view if exists wallet_check; drop view if exists wallet_mutations; drop view if exists transactions;
create view transactions with (security_invoker = true) as
  select id, user_id, 'personal'::text as kind, date::date as date, type::text as type, coalesce(category, 'Lain-lain')::text as category, null::text as business,
    amount::numeric as amount, coalesce(notes, '')::text as notes, wallet_account_id, created_at, coalesce(category, '') = 'Debt' as is_debt from finance_records
  union all
  select id, user_id, 'business', date::date, type::text, business_name::text, business_name::text,
    amount::numeric, coalesce(notes, '')::text, wallet_account_id, created_at, false from business_records;

create view wallet_mutations with (security_invoker = true) as
  select id, user_id, wallet_account_id, date, 'transaksi'::text as source, case when notes = '' then category else notes end as title, category as detail,
    case when type = 'income' then amount else -amount end as amount, created_at from transactions
  union all select id, user_id, from_account_id, coalesce(date, created_at::date), 'pindah', 'Pindah saldo keluar', coalesce(notes, ''), -amount, created_at from wallet_transfers
  union all select id, user_id, to_account_id, coalesce(date, created_at::date), 'pindah', 'Pindah saldo masuk', coalesce(notes, ''), amount, created_at from wallet_transfers
  union all select id, user_id, wallet_account_id, coalesce(start_date, created_at::date), 'hutang', case when type = 'payable' then 'Hutang dari ' else 'Piutang ke ' end || person_name, '',
    case when type = 'payable' then amount else -amount end, created_at from debts where wallet_account_id is not null
  union all select p.id, p.user_id, p.wallet_account_id, p.date::date, 'bayar', case when d.type = 'payable' then 'Bayar hutang ke ' else 'Terima piutang dari ' end || d.person_name, '',
    case when d.type = 'payable' then -p.amount else p.amount end, p.created_at from debt_payments p join debts d on d.id = p.debt_id where p.wallet_account_id is not null
  union all select id, user_id, wallet_account_id, date, 'sesuaikan', 'Penyesuaian saldo', '', amount, created_at from wallet_adjustments;

-- Saldo awal rekening lama dihitung mundur dari saldo sekarang, sehingga saldo yang tampil tidak berubah.
update wallet_accounts w set opening_balance = w.balance - coalesce((select sum(m.amount) from wallet_mutations m where m.wallet_account_id = w.id), 0)
where w.opening_balance is null;

-- "difference" harus selalu 0.
create view wallet_check with (security_invoker = true) as
  select w.id, w.user_id, w.name, w.balance, w.balance - w.opening_balance - coalesce((select sum(m.amount) from wallet_mutations m where m.wallet_account_id = w.id), 0) as difference
  from wallet_accounts w;
revoke all on transactions, wallet_mutations, wallet_check from anon;
grant select on transactions, wallet_mutations, wallet_check to authenticated, service_role;

-- ---------------------------------------------------------------------
-- 4. RUTINITAS: gabungan checklist, mingguan, bulanan, dan schedule lama
-- log_date: tanggalnya (harian atau hari tertentu), Senin pekan itu (mingguan bebas), atau tanggal 1 (bulanan).
-- ---------------------------------------------------------------------
do $$
begin
  if to_regclass('public.daily_task_templates') is not null then
    insert into routines (user_id, name, frequency, time, legacy_key)
    select distinct on (user_id, task_name) user_id, left(task_name, 200), 'daily', nullif(reminder_time::text, '')::time, 'd:' || task_name
    from daily_task_templates where coalesce(task_name, '') <> '' order by user_id, task_name, created_at on conflict do nothing;
  end if;
  if to_regclass('public.daily_tasks') is not null then
    insert into routines (user_id, name, frequency, is_active, legacy_key)
    select distinct user_id, left(task_name, 200), 'daily', false, 'd:' || task_name from daily_tasks where is_checked and coalesce(task_name, '') <> '' on conflict do nothing;
    insert into routine_logs (routine_id, user_id, log_date)
    select r.id, r.user_id, t.date::date from daily_tasks t join routines r on r.user_id = t.user_id and r.legacy_key = 'd:' || t.task_name where t.is_checked on conflict do nothing;
  end if;
  if to_regclass('public.weekly_tasks') is not null then
    insert into routines (user_id, name, frequency, legacy_key)
    select distinct user_id, left(task_name, 200), 'weekly', 'w:' || task_name from weekly_tasks where coalesce(task_name, '') <> '' on conflict do nothing;
    insert into routine_logs (routine_id, user_id, log_date)
    select r.id, r.user_id, to_date(t.year || '-' || t.week_number, 'IYYY-IW') from weekly_tasks t join routines r on r.user_id = t.user_id and r.legacy_key = 'w:' || t.task_name
    where t.is_checked and t.week_number between 1 and 53 on conflict do nothing;
  end if;
  if to_regclass('public.monthly_tasks') is not null then
    insert into routines (user_id, name, frequency, legacy_key)
    select distinct user_id, left(task_name, 200), 'monthly', 'm:' || task_name from monthly_tasks where coalesce(task_name, '') <> '' on conflict do nothing;
    insert into routine_logs (routine_id, user_id, log_date)
    select r.id, r.user_id, make_date(t.year, t.month, 1) from monthly_tasks t join routines r on r.user_id = t.user_id and r.legacy_key = 'm:' || t.task_name
    where t.is_checked and t.month between 1 and 12 on conflict do nothing;
  end if;
  if to_regclass('public.weekly_schedules') is not null and to_regclass('public.schedule_time_blocks') is not null then
    insert into routines (user_id, name, frequency, days, time, legacy_key)
    select s.user_id, left(s.activity_name, 200), 'weekly', array_agg(distinct s.day_of_week order by s.day_of_week), min(b.notification_time::text)::time, 's:' || s.time_block_id || ':' || s.activity_name
    from weekly_schedules s join schedule_time_blocks b on b.id = s.time_block_id where coalesce(trim(s.activity_name), '') <> ''
    group by s.user_id, s.time_block_id, s.activity_name on conflict do nothing;
    if to_regclass('public.daily_schedule_logs') is not null then
      insert into routine_logs (routine_id, user_id, log_date)
      select r.id, r.user_id, l.date::date from daily_schedule_logs l join weekly_schedules s on s.id = l.schedule_id
      join routines r on r.user_id = s.user_id and r.legacy_key = 's:' || s.time_block_id || ':' || s.activity_name where l.is_completed on conflict do nothing;
    end if;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 5. ADMIN DAN LANGGANAN
-- ---------------------------------------------------------------------
create or replace function admin_extend(p_user uuid, p_plan text) returns timestamptz language plpgsql security definer set search_path = public as $$
declare p record; e timestamptz; a numeric;
begin
  if not is_admin() then raise exception 'Khusus admin'; end if;
  if p_plan is null or p_plan not in ('month','year') then raise exception 'Paket tidak dikenal'; end if;
  select * into p from profiles where id = p_user for update;
  if not found then raise exception 'Pengguna tidak ditemukan'; end if;
  if p.status = 'premium' and p.premium_ends_at is null then raise exception 'Akun ini sudah aktif tanpa batas waktu'; end if;
  e := greatest(now(), case when p.status = 'premium' then p.premium_ends_at else p.trial_ends_at end)
       + case when p_plan = 'year' then interval '1 year' else interval '1 month' end;
  select case when p_plan = 'year' then yearly_price else monthly_price end into a from app_settings;
  insert into payments (user_id, plan, amount, previous_status, previous_ends_at, ends_at, created_by) values (p_user, p_plan, a, p.status, p.premium_ends_at, e, auth.uid());
  update profiles set status = 'premium', premium_ends_at = e where id = p_user;
  return e;
end $$;
create or replace function admin_undo_payment(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if not is_admin() then raise exception 'Khusus admin'; end if;
  select * into r from payments where id = p_id;
  if not found then raise exception 'Pembayaran tidak ditemukan'; end if;
  if exists (select 1 from payments where user_id = r.user_id and created_at > r.created_at) then raise exception 'Batalkan pembayaran yang terbaru lebih dulu'; end if;
  update profiles set status = coalesce(r.previous_status, 'trial'), premium_ends_at = r.previous_ends_at where id = r.user_id;
  delete from payments where id = p_id;
end $$;

-- ---------------------------------------------------------------------
-- 6. TELEGRAM (satu bot resmi)
-- ---------------------------------------------------------------------
create or replace function create_telegram_code() returns text language plpgsql security definer set search_path = public as $$
declare c text := replace(gen_random_uuid()::text, '-', '');
begin
  if auth.uid() is null then raise exception 'BELUM_MASUK'; end if;
  delete from telegram_codes where user_id = auth.uid() or expires_at < now();
  insert into telegram_codes values (c, auth.uid(), now() + interval '15 minutes');
  return c;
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
  foreach t in array array['recurring','goal_moves','goals','receipts','payment_requests','reminder_log','routine_progress','telegram_codes','telegram_links','routine_logs','routines','daily_schedule_logs','weekly_schedules','schedule_time_blocks',
    'daily_tasks','daily_task_templates','weekly_tasks','monthly_tasks','notifications','agendas','todos','ideas','debt_payments','debts','wallet_adjustments','wallet_transfers',
    'finance_records','business_records','monthly_budgets','finance_categories','business_names','wallet_history','wallet_accounts','payments','user_settings'] loop
    if to_regclass('public.' || t) is not null then execute format('delete from public.%I where user_id = $1', t) using p_user; end if;
  end loop;
  delete from profiles where id = p_user;
end $$;

-- Izin fungsi: "_" hanya server, sisanya pengguna yang sudah masuk.
do $$
declare f record;
begin
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and (proname like E'\\_%' or proname in
      ('is_admin','has_access','save_transaction','delete_transaction','create_wallet','set_wallet_balance','move_balance','delete_transfer','transfer_balance','save_debt','pay_debt',
       'delete_debt_payment','delete_debt','rename_category','rename_business','admin_extend','admin_undo_payment','save_profile','create_telegram_code','handle_new_user')) loop
    execute 'revoke all on function ' || f.sig || ' from public, anon, authenticated';
    execute 'grant execute on function ' || f.sig || ' to service_role';
    if f.proname not like E'\\_%' and f.proname <> 'handle_new_user' then execute 'grant execute on function ' || f.sig || ' to authenticated'; end if;
  end loop;
end $$;

-- Foto profil: tiap pengguna hanya menulis di foldernya sendiri.
do $$
declare p record;
begin
  if to_regclass('storage.objects') is not null then
    insert into storage.buckets (id, name, public) values ('avatars', 'avatars', true) on conflict (id) do nothing;
    update storage.buckets set file_size_limit = 2097152, allowed_mime_types = array['image/jpeg','image/png','image/webp'] where id = 'avatars';
    for p in select policyname from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'sft_%' loop
      execute format('drop policy %I on storage.objects', p.policyname);
    end loop;
    create policy sft_foto_tambah on storage.objects for insert to authenticated with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
    create policy sft_foto_hapus on storage.objects for delete to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
  end if;
end $$;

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

-- ---------------------------------------------------------------------
-- 12. TABUNGAN TERPISAH, RUTINITAS BERJUMLAH, TUGAS BERNOMINAL, DAN AKSI BOT
-- ---------------------------------------------------------------------
-- Uang tabungan benar-benar keluar dari saldo rekening. Setiap gerakannya tercatat di goal_moves.
alter table goals alter column target drop not null;
alter table goals add column if not exists locked_until date check (locked_until between '2000-01-01' and '2100-12-31'), add column if not exists lock_target boolean not null default false,
  add column if not exists auto text check (auto in ('weekly','monthly','salary')), add column if not exists auto_amount numeric check (auto_amount > 0 and auto_amount <= 1000000000000 and auto_amount = trunc(auto_amount)),
  add column if not exists auto_percent int check (auto_percent between 1 and 100), add column if not exists auto_next date check (auto_next between '2000-01-01' and '2100-12-31'),
  add column if not exists auto_anchor int not null default 1 check (auto_anchor between 1 and 31), add column if not exists auto_wallet uuid references wallet_accounts(id) on delete set null;
create table if not exists goal_moves (
  id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade, goal_id uuid references goals(id) on delete set null, goal_name text not null,
  wallet_account_id uuid not null references wallet_accounts(id) on delete cascade, amount numeric not null check (amount <> 0), date date not null,
  source text not null default 'manual' check (source in ('manual','otomatis','gaji','telegram','tutup')), created_at timestamptz not null default now()
);
create index if not exists goal_moves_user on goal_moves (user_id, created_at); create index if not exists goal_moves_goal on goal_moves (goal_id); create index if not exists goal_moves_wallet on goal_moves (wallet_account_id);
alter table goal_moves enable row level security; revoke all on goal_moves from anon, authenticated; grant select on goal_moves to authenticated; grant all on goal_moves to service_role;
drop policy if exists baca on goal_moves; create policy baca on goal_moves for select to authenticated using (user_id = (select auth.uid()));
revoke update on goals from authenticated;
grant update (name, target, due_date, locked_until, lock_target, auto, auto_amount, auto_percent, auto_next, auto_anchor, auto_wallet) on goals to authenticated;
revoke delete on goals from authenticated;
drop function if exists adjust_goal(uuid, numeric);

create or replace function _hari(p_user uuid) returns date language sql stable security definer set search_path = public as $$
  select (now() at time zone coalesce((select timezone from user_settings where user_id = p_user), 'Asia/Jakarta'))::date
$$;
create or replace function _goal_move(p_user uuid, p_id uuid, p_goal uuid, p_wallet uuid, p_amount numeric, p_source text) returns numeric language plpgsql security definer set search_path = public as $$
declare g goals; b numeric;
begin
  perform _check_amount(abs(p_amount));
  if exists (select 1 from goal_moves where id = p_id) then return (select saved from goals where id = p_goal and user_id = p_user); end if;
  select * into g from goals where id = p_goal and user_id = p_user for update; if not found then raise exception 'Tabungan tidak ditemukan'; end if;
  select balance into b from wallet_accounts where id = p_wallet and user_id = p_user for update; if not found then raise exception 'Rekening tidak ditemukan'; end if;
  if p_amount > 0 and b < p_amount then raise exception 'Saldo tidak cukup'; end if;
  if p_amount < 0 then
    if (g.locked_until is not null and g.locked_until > _hari(p_user)) or (g.lock_target and g.target is not null and g.saved < g.target) then raise exception 'Tabungan ini masih terkunci'; end if;
    if g.saved + p_amount < 0 then raise exception 'Jumlah yang diambil melebihi yang terkumpul'; end if;
  end if;
  insert into goal_moves (id, user_id, goal_id, goal_name, wallet_account_id, amount, date, source) values (p_id, p_user, p_goal, g.name, p_wallet, p_amount, _hari(p_user), p_source);
  perform _wallet_add(p_user, p_wallet, -p_amount);
  update goals set saved = saved + p_amount where id = p_goal returning saved into b; return b;
end $$;
create or replace function goal_move(p_id uuid, p_goal uuid, p_wallet uuid, p_amount numeric) returns numeric language plpgsql security definer set search_path = public as $$
begin perform _require_access(auth.uid()); return _goal_move(auth.uid(), p_id, p_goal, p_wallet, p_amount, 'manual'); end $$;
create or replace function _cancel_goal_move(p_user uuid, p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare m goal_moves;
begin
  select * into m from goal_moves where id = p_id and user_id = p_user for update; if not found then raise exception 'Catatan tabungan tidak ditemukan'; end if;
  if m.goal_id is null then raise exception 'Tabungannya sudah ditutup'; end if;
  -- Batas satu hari, supaya tombol batal tidak menjadi jalan memutar untuk tabungan yang terkunci.
  if m.created_at < now() - interval '1 day' then raise exception 'Hanya catatan 24 jam terakhir yang bisa dibatalkan'; end if;
  update goals set saved = saved - m.amount where id = m.goal_id and saved - m.amount >= 0; if not found then raise exception 'Jumlah yang diambil melebihi yang terkumpul'; end if;
  delete from goal_moves where id = p_id; perform _wallet_add(p_user, m.wallet_account_id, m.amount);
end $$;
create or replace function cancel_goal_move(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
begin perform _require_access(auth.uid()); perform _cancel_goal_move(auth.uid(), p_id); end $$;
create or replace function delete_goal(p_id uuid, p_wallet uuid default null) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); s numeric;
begin
  perform _require_access(u); select saved into s from goals where id = p_id and user_id = u for update; if not found then raise exception 'Tabungan tidak ditemukan'; end if;
  if s > 0 then perform _goal_move(u, gen_random_uuid(), p_id, p_wallet, -s, 'tutup'); end if;
  delete from goals where id = p_id;
end $$;
-- Setoran berkala. Bila saldonya kurang, tanggalnya tidak maju dan dicoba lagi pada jadwal berikutnya.
create or replace function _run_savings(p_user uuid) returns int language plpgsql security definer set search_path = public as $$
declare g goals; h date := _hari(p_user); a numeric; d date; n int := 0;
begin
  if not _has_access(p_user) then return 0; end if;
  for g in select * from goals where user_id = p_user and auto in ('weekly','monthly') and auto_next <= h and auto_amount is not null and auto_wallet is not null for update skip locked loop
    begin
      a := least(g.auto_amount, coalesce(g.target - g.saved, g.auto_amount));
      if a > 0 then
        if (select balance from wallet_accounts where id = g.auto_wallet) < a then continue; end if;
        perform _goal_move(p_user, md5('tabung' || g.id || g.auto_next)::uuid, g.id, g.auto_wallet, a, 'otomatis'); n := n + 1;
      end if;
      d := g.auto_next; while d <= h loop d := _next_date(g.auto, d, g.auto_anchor); end loop;
      update goals set auto_next = d where id = g.id;
    exception when others then raise warning 'tabungan %: %', g.id, sqlerrm; end;
  end loop; return n;
end $$;
-- Sekian persen dari gaji yang baru dicatat. Gaji lama atau hasil impor tidak ikut dipotong.
create or replace function _save_from_salary(p_user uuid, p_tx uuid) returns numeric language plpgsql security definer set search_path = public as $$
declare t record; g goals; a numeric; n numeric := 0;
begin
  select amount::numeric as amount, wallet_account_id as w into t from finance_records where id = p_tx and user_id = p_user and type::text = 'income' and lower(trim(category)) in ('gaji', 'gajian') and date::date >= _hari(p_user) - 7;
  if not found then return 0; end if;
  for g in select * from goals where user_id = p_user and auto = 'salary' and auto_percent is not null order by created_at loop
    begin
      a := least(floor(t.amount * g.auto_percent / 100), coalesce(g.target - g.saved, t.amount));
      if a > 0 and not exists (select 1 from goal_moves where id = md5('gaji' || p_tx || g.id)::uuid) then perform _goal_move(p_user, md5('gaji' || p_tx || g.id)::uuid, g.id, t.w, a, 'gaji'); n := n + a; end if;
    exception when others then raise warning 'tabungan gaji %: %', g.id, sqlerrm; end;
  end loop; return n;
end $$;
create or replace function save_transaction(p_id uuid, p_date date, p_type text, p_amount numeric, p_wallet uuid,
  p_category text default null, p_business text default null, p_notes text default null, p_edit boolean default false) returns uuid language plpgsql security definer set search_path = public as $$
begin
  perform _save_transaction(auth.uid(), p_id, p_date, p_type, p_amount, p_wallet, p_category, p_business, p_notes, p_edit);
  if not p_edit then perform _save_from_salary(auth.uid(), p_id); end if; return p_id;
end $$;
create or replace function delete_transaction(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid();
begin
  -- Potongan tabungan dari gaji yang baru saja dicatat ikut dibatalkan bersama gajinya.
  perform _cancel_goal_move(u, m.id) from goal_moves m where m.user_id = u and m.source = 'gaji' and m.goal_id is not null and m.id = md5('gaji' || p_id || m.goal_id)::uuid and m.created_at > now() - interval '1 day';
  perform _delete_transaction(u, p_id); delete from receipts where transaction_id = p_id and user_id = u;
end $$;
create or replace function _record_recurring(r recurring) returns void language plpgsql security definer set search_path = public as $$
declare t uuid := md5('berulang' || r.id || r.next_date)::uuid;
begin
  perform _save_transaction(r.user_id, t, r.next_date, r.type, r.amount, r.wallet_account_id, case when coalesce(r.business, '') = '' then coalesce(r.category, 'Lain-lain') end, r.business, r.name, false);
  perform _save_from_salary(r.user_id, t);
end $$;
create or replace function run_recurring() returns int language sql security definer set search_path = public as $$ select _run_recurring(auth.uid()) + _run_savings(auth.uid()) $$;
create or replace function _run_all_recurring() returns int language sql security definer set search_path = public as $$
  select coalesce(sum(_run_recurring(x.user_id) + _run_savings(x.user_id)), 0)::int from (select user_id from recurring where auto and is_active and next_date <= current_date + 1
    union select user_id from goals where auto in ('weekly','monthly') and auto_next <= current_date + 1) x
$$;

-- Rutinitas berjumlah ("4 halaman") dan hari libur. routine_logs tetap berarti "selesai", jadi widget dan pengingat tidak berubah arti.
alter table routines add column if not exists target int check (target between 2 and 1000), add column if not exists unit text check (length(unit) <= 20);
alter table todos add column if not exists amount numeric check (amount > 0 and amount <= 1000000000000 and amount = trunc(amount));
create table if not exists routine_progress (
  routine_id uuid not null references routines(id) on delete cascade, user_id uuid not null references auth.users(id) on delete cascade, log_date date not null,
  amount int not null default 0 check (amount between 0 and 1000), skipped boolean not null default false, primary key (routine_id, log_date)
);
create index if not exists routine_progress_user on routine_progress (user_id, log_date);
alter table routine_progress enable row level security; revoke all on routine_progress from anon, authenticated; grant select on routine_progress to authenticated; grant all on routine_progress to service_role;
drop policy if exists baca on routine_progress; create policy baca on routine_progress for select to authenticated using (user_id = (select auth.uid()));
create or replace function _ikut_centang() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then delete from routine_progress where routine_id = old.routine_id and log_date = old.log_date; return old; end if;
  delete from routine_progress where routine_id = new.routine_id and log_date = new.log_date; return new;
end $$;
drop trigger if exists ikut_centang on routine_logs; create trigger ikut_centang after insert or delete on routine_logs for each row execute function _ikut_centang();
create or replace function routine_step(p_id uuid, p_date date, p_delta int) returns int language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); r routines; n int;
begin
  perform _require_access(u); select * into r from routines where id = p_id and user_id = u for update;
  if not found or r.target is null then raise exception 'Rutinitas tidak ditemukan'; end if;
  if p_date is null or abs(p_date - current_date) > 40 then raise exception 'Tanggal di luar jangkauan'; end if;
  n := case when exists (select 1 from routine_logs where routine_id = p_id and log_date = p_date) then r.target else coalesce((select amount from routine_progress where routine_id = p_id and log_date = p_date), 0) end;
  n := greatest(0, least(r.target, n + coalesce(p_delta, 0)));
  if n >= r.target then insert into routine_logs (routine_id, user_id, log_date) values (p_id, u, p_date) on conflict do nothing;
  else
    delete from routine_logs where routine_id = p_id and log_date = p_date;
    insert into routine_progress (routine_id, user_id, log_date, amount) values (p_id, u, p_date, n) on conflict (routine_id, log_date) do update set amount = excluded.amount, skipped = false;
  end if; return n;
end $$;
create or replace function routine_skip(p_id uuid, p_date date, p_on boolean) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid();
begin
  perform _require_access(u); if not exists (select 1 from routines where id = p_id and user_id = u) then raise exception 'Rutinitas tidak ditemukan'; end if;
  if p_date is null or abs(p_date - current_date) > 40 then raise exception 'Tanggal di luar jangkauan'; end if;
  delete from routine_logs where routine_id = p_id and log_date = p_date;
  if p_on then insert into routine_progress (routine_id, user_id, log_date, skipped) values (p_id, u, p_date, true) on conflict (routine_id, log_date) do update set skipped = true, amount = 0;
  else delete from routine_progress where routine_id = p_id and log_date = p_date; end if;
end $$;

-- Semua perintah bot selain transaksi biasa. Dijalankan atas nama pemilik chat dengan aturan yang sama seperti di aplikasi.
alter table telegram_links add column if not exists last_kind text not null default 'transaksi';
create or replace function _bot_aksi(p_user uuid, p_id uuid, p_jenis text, p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare d record; n int; x text; a numeric := (p->>'amount')::numeric; w uuid := (p->>'wallet')::uuid;
begin
  perform _require_access(p_user);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true); perform set_config('request.jwt.claim.sub', p_user::text, true);
  if p_jenis = 'pindah' then perform move_balance(p_id, w, (p->>'to')::uuid, a, (p->>'date')::date); 
  elsif p_jenis = 'hutang' then perform save_debt(p_id, p->>'type', left(p->>'person', 80), a, (p->>'due')::date, null, w, (p->>'date')::date);
  elsif p_jenis = 'bayar' then
    if exists (select 1 from debt_payments where id = p_id) then return '{}'; end if;
    select id, person_name, remaining_amount::numeric as sisa into d from debts where user_id = p_user and type::text = p->>'type' and remaining_amount > 0
      and (lower(person_name) = lower(p->>'person') or lower(person_name) like lower(replace(replace(p->>'person', '%', ''), '_', '')) || ' %') order by due_date nulls last, created_at limit 1;
    if not found then return jsonb_build_object('kosong', true); end if;
    if a > d.sisa then return jsonb_build_object('lebih', d.sisa, 'person', d.person_name); end if;
    perform pay_debt(p_id, d.id, a, w, (p->>'date')::date); update telegram_links set last_transaction_id = p_id, last_kind = p_jenis where user_id = p_user;
    return jsonb_build_object('person', d.person_name, 'sisa', d.sisa - a);
  elsif p_jenis = 'tabung' then perform _goal_move(p_user, p_id, (p->>'goal')::uuid, w, a, 'telegram');
  elsif p_jenis = 'gaji' then return jsonb_build_object('tabung', _save_from_salary(p_user, p_id));
  elsif p_jenis = 'selesai' then
    x := lower(trim(p->>'text'));
    select count(*) into n from todos where user_id = p_user and not coalesce(is_completed, false) and strpos(lower(text), x) > 0;
    if n = 0 then return jsonb_build_object('kosong', true); end if;
    if n > 1 and not exists (select 1 from todos where user_id = p_user and not coalesce(is_completed, false) and lower(trim(text)) = x) then
      return jsonb_build_object('banyak', (select jsonb_agg(q.text) from (select text from todos where user_id = p_user and not coalesce(is_completed, false) and strpos(lower(text), x) > 0 order by due_date nulls last limit 5) q)); end if;
    update todos set is_completed = true where id = (select id from todos where user_id = p_user and not coalesce(is_completed, false) and strpos(lower(text), x) > 0 order by lower(trim(text)) = x desc, due_date nulls last limit 1) returning text, amount into d;
    return jsonb_build_object('text', d.text, 'amount', d.amount);
  elsif p_jenis = 'batal' then
    select last_transaction_id, last_kind into d from telegram_links where user_id = p_user; if d.last_transaction_id is null then return jsonb_build_object('kosong', true); end if;
    begin
      case d.last_kind when 'pindah' then perform delete_transfer(d.last_transaction_id); when 'hutang' then perform delete_debt(d.last_transaction_id); when 'bayar' then perform delete_debt_payment(d.last_transaction_id);
        when 'tabung' then perform _cancel_goal_move(p_user, d.last_transaction_id); when 'todo' then delete from todos where id = d.last_transaction_id and user_id = p_user; when 'ide' then delete from ideas where id = d.last_transaction_id and user_id = p_user;
        else perform delete_transaction(d.last_transaction_id); end case;
    exception when others then if sqlerrm not like '%tidak ditemukan%' then raise; end if; update telegram_links set last_transaction_id = null where user_id = p_user; return jsonb_build_object('hilang', true); end;
    update telegram_links set last_transaction_id = null where user_id = p_user; return jsonb_build_object('jenis', d.last_kind);
  else raise exception 'Perintah tidak dikenal'; end if;
  update telegram_links set last_transaction_id = p_id, last_kind = p_jenis where user_id = p_user; return '{}';
end $$;
create or replace view wallet_mutations with (security_invoker = true) as
  select id, user_id, wallet_account_id, date, 'transaksi'::text as source, case when notes = '' then category else notes end as title, category as detail,
    case when type = 'income' then amount else -amount end as amount, created_at from transactions
  union all select id, user_id, from_account_id, coalesce(date, created_at::date), 'pindah', 'Pindah saldo keluar', coalesce(notes, ''), -amount, created_at from wallet_transfers
  union all select id, user_id, to_account_id, coalesce(date, created_at::date), 'pindah', 'Pindah saldo masuk', coalesce(notes, ''), amount, created_at from wallet_transfers
  union all select id, user_id, wallet_account_id, coalesce(start_date, created_at::date), 'hutang', case when type = 'payable' then 'Hutang dari ' else 'Piutang ke ' end || person_name, '',
    case when type = 'payable' then amount else -amount end, created_at from debts where wallet_account_id is not null
  union all select p.id, p.user_id, p.wallet_account_id, p.date::date, 'bayar', case when d.type = 'payable' then 'Bayar hutang ke ' else 'Terima piutang dari ' end || d.person_name, '',
    case when d.type = 'payable' then -p.amount else p.amount end, p.created_at from debt_payments p join debts d on d.id = p.debt_id where p.wallet_account_id is not null
  union all select id, user_id, wallet_account_id, date, 'sesuaikan', 'Penyesuaian saldo', '', amount, created_at from wallet_adjustments
  union all select id, user_id, wallet_account_id, date, 'tabungan', case when amount > 0 then 'Masuk tabungan' else 'Kembali dari tabungan' end, '', -amount, created_at from goal_moves;
do $$ declare f record; begin
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname in ('_hari','_goal_move','goal_move','_cancel_goal_move','cancel_goal_move','delete_goal','_run_savings','_save_from_salary',
      'save_transaction','delete_transaction','_record_recurring','run_recurring','_run_all_recurring','_ikut_centang','routine_step','routine_skip','_bot_aksi') loop
    execute 'revoke all on function ' || f.sig || ' from public, anon, authenticated'; execute 'grant execute on function ' || f.sig || ' to service_role';
    if f.proname not like E'\\_%' then execute 'grant execute on function ' || f.sig || ' to authenticated'; end if;
  end loop; end $$;

-- ---------------------------------------------------------------------
-- 8. PENGINGAT, NOTIFIKASI HP, DAN BUDGET OTOMATIS
-- ---------------------------------------------------------------------
alter table user_settings add column if not exists remind_task boolean not null default true;

-- Kunci yang dipakai server. Dibuat otomatis, tidak pernah terbaca dari aplikasi.
create table if not exists _rahasia (nama text primary key, isi text not null);
alter table _rahasia enable row level security;
revoke all on _rahasia from anon, authenticated;
grant all on _rahasia to service_role;
insert into _rahasia (nama, isi) values
  ('cron', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')),
  ('webhook', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')) on conflict (nama) do nothing;

-- Perangkat yang mengizinkan notifikasi. Alamat dibatasi ke layanan notifikasi resmi milik browser.
create table if not exists push_subscriptions (
  endpoint text primary key check (length(endpoint) <= 1000 and endpoint ~ '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)+push\.services\.mozilla\.com|web\.push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)/'),
  user_id uuid not null references auth.users(id) on delete cascade,
  p256dh text not null check (length(p256dh) between 80 and 100), auth text not null check (length(auth) between 16 and 40), created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user on push_subscriptions (user_id);
alter table push_subscriptions enable row level security;
revoke all on push_subscriptions from anon, authenticated;
grant all on push_subscriptions to service_role;

create or replace function push_public_key() returns text language sql stable security definer set search_path = public as $$ select isi from _rahasia where nama = 'vapid_publik' $$;
create or replace function save_push(p_endpoint text, p_key text, p_auth text) returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'BELUM_MASUK'; end if;
  insert into push_subscriptions (endpoint, user_id, p256dh, auth) values (p_endpoint, auth.uid(), p_key, p_auth)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
  delete from push_subscriptions where user_id = auth.uid() and endpoint not in
    (select endpoint from push_subscriptions where user_id = auth.uid() order by created_at desc limit 10);
end $$;
create or replace function delete_push(p_endpoint text) returns void language sql security definer set search_path = public as $$ delete from push_subscriptions where endpoint = p_endpoint and user_id = auth.uid() $$;

-- Budget bulan baru mengikuti bulan terakhir yang pernah diatur. Bulan yang sudah punya budget tidak disentuh.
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
create or replace function carry_budgets(p_month int, p_year int, p_calendar text) returns int language sql security definer set search_path = public as $$ select _carry_budgets(auth.uid(), p_month, p_year, p_calendar) $$;
-- Pekerjaan berkala untuk semua pengguna, dipanggil fungsi pengingat: transaksi berulang otomatis dan budget bulan baru.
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

-- Pengingat yang jatuh tempo saat ini, untuk Telegram dan notifikasi HP. Dipanggil server tiap 5 menit; reminder_log mencegah kiriman ganda.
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

do $$
declare f record;
begin
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace
      and proname in ('_carry_budgets','_carry_all','_due_reminders','carry_budgets','save_budgets','push_public_key','save_push','delete_push') loop
    execute 'revoke all on function ' || f.sig || ' from public, anon, authenticated';
    execute 'grant execute on function ' || f.sig || ' to service_role';
    if f.proname not like E'\\_%' then execute 'grant execute on function ' || f.sig || ' to authenticated'; end if;
  end loop;
end $$;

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
      (select id, text, due_date::date - h as sisa, row_number() over (order by due_date nulls last, created_at) as no from todos where user_id = u and not coalesce(is_completed, false) order by no limit 50) x),
    'rutinitas', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'nama', left(r.name, 120), 'jam', to_char(r.time, 'HH24.MI'), 'selesai', exists (select 1 from routine_logs g where g.routine_id = r.id
        and g.log_date = case when r.frequency = 'monthly' then date_trunc('month', h)::date else h end)) || case when r.target > 1 then jsonb_build_object('target', r.target,
        'jumlah', coalesce((select g.amount from routine_progress g where g.routine_id = r.id and g.log_date = case when r.frequency = 'monthly' then date_trunc('month', h)::date else h end), 0)) else '{}' end order by r.time nulls last, r.created_at), '[]')
      from routines r where r.user_id = u and r.is_active and ((r.frequency = 'daily' and (r.days is null or extract(dow from h)::int = any (r.days)))
        or (r.frequency = 'weekly' and r.days is not null and extract(dow from h)::int = any (r.days))
        or (r.frequency = 'monthly' and r.day_of_month is not null and extract(day from h) = least(r.day_of_month, extract(day from date_trunc('month', h) + interval '1 month - 1 day'))))
        and not exists (select 1 from routine_progress g where g.routine_id = r.id and g.skipped and g.log_date = case when r.frequency = 'monthly' then date_trunc('month', h)::date else h end)));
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
-- Rutinitas berjumlah dari widget. Yang dikirim jumlah akhirnya, jadi kiriman yang terulang tidak menambah dua kali.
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

do $$
declare f record;
begin
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace
      and proname in ('_sidik','_acak','_widget_user','create_widget_code','widget_claim','widget_data','widget_saldo','widget_centang','widget_jumlah') loop
    execute 'revoke all on function ' || f.sig || ' from public, anon, authenticated';
    execute 'grant execute on function ' || f.sig || ' to service_role';
    if f.proname = 'create_widget_code' then execute 'grant execute on function ' || f.sig || ' to authenticated'; end if;
    -- Dipanggil widget tanpa sesi masuk; pengamannya adalah kunci widget sepanjang 64 karakter.
    if f.proname like 'widget\_%' then execute 'grant execute on function ' || f.sig || ' to anon, authenticated'; end if;
  end loop;
end $$;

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
    ('finance_records',50000),('business_records',50000),('wallet_transfers',20000),('wallet_adjustments',20000),('debts',5000),('debt_payments',20000),('monthly_budgets',20000),('recurring',100),('goals',100),('goal_moves',20000),('routine_progress',50000)) v(t, n) loop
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

-- ---------------------------------------------------------------------
-- 15. TITIPAN
-- ---------------------------------------------------------------------
-- Uang milik orang lain yang sedang dipegang pengguna. Boleh bercampur di rekening mana saja; yang dicatat hanya sisa tiap nama.
create table if not exists penitip (
  id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade, nama text not null check (length(trim(nama)) between 1 and 60),
  kelompok text not null default '' check (length(kelompok) <= 40), wa text not null default '' check (wa ~ '^[0-9+ ()-]{0,20}$'), arsip boolean not null default false,
  terima numeric not null default 0 check (terima >= 0), pakai numeric not null default 0 check (pakai >= 0), kembali numeric not null default 0 check (kembali >= 0),
  sisa numeric generated always as (terima - pakai - kembali) stored, terakhir date, created_at timestamptz not null default now()
);
create unique index if not exists penitip_nama on penitip (user_id, lower(nama), lower(kelompok));
create table if not exists titipan (
  id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade, penitip_id uuid not null references penitip(id) on delete cascade,
  jenis text not null check (jenis in ('terima','pakai','kembali')), jumlah numeric not null check (jumlah > 0), wallet_account_id uuid references wallet_accounts(id) on delete set null,
  date date not null, catatan text not null default '' check (length(catatan) <= 200), created_at timestamptz not null default now()
);
create index if not exists titipan_user on titipan (user_id, created_at); create index if not exists titipan_penitip on titipan (penitip_id, date desc); create index if not exists titipan_wallet on titipan (wallet_account_id);
do $$ declare t text; begin
  foreach t in array array['penitip','titipan'] loop
    execute format('alter table %I enable row level security', t); execute format('revoke all on %I from anon, authenticated', t); execute format('grant select on %I to authenticated', t); execute format('grant all on %I to service_role', t);
    execute format('drop policy if exists baca on %I', t); execute format('create policy baca on %I for select to authenticated using (user_id = (select auth.uid()))', t);
  end loop; end $$;
grant update (nama, kelompok, wa) on penitip to authenticated;
drop policy if exists ubah on penitip; create policy ubah on penitip for update to authenticated using (user_id = (select auth.uid()) and (select has_access())) with check (user_id = (select auth.uid()));
drop trigger if exists batas_baris on penitip; create trigger batas_baris after insert on penitip referencing new table as baru for each statement execute function _batas_baris('1000');
drop trigger if exists batas_baris on titipan; create trigger batas_baris after insert on titipan referencing new table as baru for each statement execute function _batas_baris('50000');

-- Mengubah sisa penitip dan saldo rekening bersamaan. p_arah 1 untuk mencatat, -1 untuk membatalkan.
create or replace function _titipan_hitung(t titipan, p_arah int) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update penitip set terima = terima + case when t.jenis = 'terima' then t.jumlah * p_arah else 0 end, pakai = pakai + case when t.jenis = 'pakai' then t.jumlah * p_arah else 0 end,
    kembali = kembali + case when t.jenis = 'kembali' then t.jumlah * p_arah else 0 end where id = t.penitip_id;
  update penitip set terakhir = (select max(date) from titipan where penitip_id = t.penitip_id), arsip = false where id = t.penitip_id;
  perform _wallet_add(t.user_id, t.wallet_account_id, t.jumlah * p_arah * case when t.jenis = 'terima' then 1 else -1 end);
end $$;
create or replace function _titipan_periksa(p_user uuid, p_jenis text, p_jumlah numeric, p_wallet uuid, p_date date) returns void language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform _check_amount(p_jumlah);
  if p_jenis is null or p_jenis not in ('terima','pakai','kembali') then raise exception 'Jenis catatan tidak dikenal'; end if;
  if p_date is null or p_date not between '2000-01-01' and '2100-12-31' then raise exception 'Tanggal tidak valid'; end if;
  if p_wallet is null and p_jenis <> 'terima' then raise exception 'Pilih rekening lebih dulu'; end if;
  if p_wallet is not null and not exists (select 1 from wallet_accounts where id = p_wallet and user_id = p_user) then raise exception 'Rekening tidak ditemukan'; end if;
end $$;
-- Satu catatan yang sama untuk satu atau banyak nama. p_items: [{"id", "penitip", "nama", "kelompok"}]; nama yang belum ada langsung dibuat.
-- Rekening kosong berarti uangnya sudah termasuk saldo, jadi saldo tidak berubah.
create or replace function catat_titipan(p_items jsonb, p_jenis text, p_jumlah numeric, p_wallet uuid, p_date date, p_catatan text default '') returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := auth.uid(); x record; p penitip; t titipan; n int := 0;
begin
  perform _require_access(u); perform _titipan_periksa(u, p_jenis, p_jumlah, p_wallet, p_date);
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 300 then raise exception 'Pilih nama lebih dulu'; end if;
  for x in select * from jsonb_to_recordset(p_items) as y(id uuid, penitip uuid, nama text, kelompok text) order by y.penitip loop
    if x.id is null then raise exception 'Catatan tidak valid'; end if;
    if exists (select 1 from titipan where id = x.id) then continue; end if;
    select * into p from penitip where id = x.penitip and user_id = u for update;
    if not found then
      if trim(coalesce(x.nama, '')) = '' then raise exception 'Nama tidak ditemukan'; end if;
      insert into penitip (id, user_id, nama, kelompok) values (coalesce(x.penitip, gen_random_uuid()), u, left(trim(x.nama), 60), left(trim(coalesce(x.kelompok, '')), 40))
        on conflict (user_id, lower(nama), lower(kelompok)) do update set arsip = false returning * into p;
    end if;
    if p_jenis = 'kembali' and p.sisa < p_jumlah then raise exception 'Sisa titipan % hanya %', p.nama, 'Rp' || replace(to_char(greatest(p.sisa, 0), 'FM999,999,999,999,990'), ',', '.'); end if;
    insert into titipan (id, user_id, penitip_id, jenis, jumlah, wallet_account_id, date, catatan) values (x.id, u, p.id, p_jenis, p_jumlah, p_wallet, p_date, left(trim(coalesce(p_catatan, '')), 200)) returning * into t;
    perform _titipan_hitung(t, 1); n := n + 1;
  end loop;
  return n;
end $$;
create or replace function ubah_titipan(p_id uuid, p_jumlah numeric, p_wallet uuid, p_date date, p_catatan text default '') returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := auth.uid(); t titipan;
begin
  perform _require_access(u); perform 1 from penitip p where p.id = (select penitip_id from titipan where id = p_id and user_id = u) for update;
  select * into t from titipan where id = p_id and user_id = u for update; if not found then raise exception 'Catatan titipan tidak ditemukan'; end if;
  perform _titipan_periksa(u, t.jenis, p_jumlah, p_wallet, p_date);
  if t.jenis = 'kembali' and (select sisa from penitip where id = t.penitip_id) + t.jumlah < p_jumlah then raise exception 'Jumlahnya melebihi sisa titipan'; end if;
  perform _titipan_hitung(t, -1);
  update titipan set jumlah = p_jumlah, wallet_account_id = p_wallet, date = p_date, catatan = left(trim(coalesce(p_catatan, '')), 200) where id = p_id returning * into t;
  perform _titipan_hitung(t, 1);
end $$;
create or replace function hapus_titipan(p_id uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := auth.uid(); t titipan;
begin
  perform _require_access(u); perform 1 from penitip p where p.id = (select penitip_id from titipan where id = p_id and user_id = u) for update;
  delete from titipan where id = p_id and user_id = u returning * into t; if not found then raise exception 'Catatan titipan tidak ditemukan'; end if;
  perform _titipan_hitung(t, -1);
end $$;
create or replace function tambah_penitip(p_nama text[], p_kelompok text default '') returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  perform _require_access(auth.uid());
  if coalesce(cardinality(p_nama), 0) not between 1 and 300 then raise exception 'Tulis 1 sampai 300 nama'; end if;
  insert into penitip (id, user_id, nama, kelompok) select gen_random_uuid(), auth.uid(), x.n, left(trim(coalesce(p_kelompok, '')), 40) from (select distinct on (lower(left(trim(y), 60))) left(trim(y), 60) as n from unnest(p_nama) y where trim(y) <> '') x
    on conflict (user_id, lower(nama), lower(kelompok)) do update set arsip = false where penitip.arsip;
  get diagnostics n = row_count; return n;
end $$;
-- Nama yang sudah punya riwayat hanya disembunyikan, supaya saldo rekening tetap bisa dicocokkan.
create or replace function hapus_penitip(p_id uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare p penitip;
begin
  perform _require_access(auth.uid());
  select * into p from penitip where id = p_id and user_id = auth.uid() for update; if not found then raise exception 'Nama tidak ditemukan'; end if;
  if p.sisa <> 0 then raise exception 'Selesaikan dulu sisa titipannya'; end if;
  if exists (select 1 from titipan where penitip_id = p_id) then update penitip set arsip = true where id = p_id; else delete from penitip where id = p_id; end if;
end $$;
create or replace view wallet_mutations with (security_invoker = true) as
  select id, user_id, wallet_account_id, date, 'transaksi'::text as source, case when notes = '' then category else notes end as title, category as detail,
    case when type = 'income' then amount else -amount end as amount, created_at from transactions
  union all select id, user_id, from_account_id, coalesce(date, created_at::date), 'pindah', 'Pindah saldo keluar', coalesce(notes, ''), -amount, created_at from wallet_transfers
  union all select id, user_id, to_account_id, coalesce(date, created_at::date), 'pindah', 'Pindah saldo masuk', coalesce(notes, ''), amount, created_at from wallet_transfers
  union all select id, user_id, wallet_account_id, coalesce(start_date, created_at::date), 'hutang', case when type = 'payable' then 'Hutang dari ' else 'Piutang ke ' end || person_name, '',
    case when type = 'payable' then amount else -amount end, created_at from debts where wallet_account_id is not null
  union all select p.id, p.user_id, p.wallet_account_id, p.date::date, 'bayar', case when d.type = 'payable' then 'Bayar hutang ke ' else 'Terima piutang dari ' end || d.person_name, '',
    case when d.type = 'payable' then -p.amount else p.amount end, p.created_at from debt_payments p join debts d on d.id = p.debt_id where p.wallet_account_id is not null
  union all select id, user_id, wallet_account_id, date, 'sesuaikan', 'Penyesuaian saldo', '', amount, created_at from wallet_adjustments
  union all select id, user_id, wallet_account_id, date, 'tabungan', case when amount > 0 then 'Masuk tabungan' else 'Kembali dari tabungan' end, '', -amount, created_at from goal_moves
  union all select t.id, t.user_id, t.wallet_account_id, t.date, 'titipan', case t.jenis when 'terima' then 'Terima titipan ' when 'pakai' then 'Titipan ' else 'Kembalikan titipan ' end || p.nama, t.catatan, case when t.jenis = 'terima' then t.jumlah else -t.jumlah end, t.created_at
    from titipan t join penitip p on p.id = t.penitip_id where t.wallet_account_id is not null;
-- Saldo di widget adalah uang sendiri, di luar titipan.
create or replace function widget_saldo(p_token text) returns numeric language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(sum(w.balance), 0) - coalesce((select sum(greatest(p.sisa, 0)) from penitip p where p.user_id = _widget_user(p_token)), 0)
  from (select _widget_user(p_token) as id) u left join wallet_accounts w on w.user_id = u.id and not coalesce(w.is_archived, false) where u.id is not null having count(u.id) > 0
$$;
create or replace function _delete_user_data(p_user uuid) returns void language plpgsql security definer set search_path = public as $$
declare t text;
begin
  insert into pendapatan_arsip select date_trunc('month', created_at at time zone 'Asia/Jakarta')::date, sum(amount), count(*) from payments where user_id = p_user group by 1 on conflict (bulan) do update set jumlah = pendapatan_arsip.jumlah + excluded.jumlah, banyak = pendapatan_arsip.banyak + excluded.banyak;
  update riwayat_admin set sasaran = null, sasaran_nama = 'pengguna yang sudah dihapus' where sasaran = p_user;
  update riwayat_admin set pelaku = null, pelaku_nama = 'Anggota yang sudah dihapus' where pelaku = p_user;
  foreach t in array array['titipan','penitip','catatan_admin','recurring','goal_moves','goals','receipts','payment_requests','reminder_log','routine_progress','telegram_codes','telegram_links','routine_logs','routines','daily_schedule_logs','weekly_schedules','schedule_time_blocks',
    'daily_tasks','daily_task_templates','weekly_tasks','monthly_tasks','notifications','agendas','todos','ideas','debt_payments','debts','wallet_adjustments','wallet_transfers',
    'finance_records','business_records','monthly_budgets','finance_categories','business_names','wallet_history','wallet_accounts','payments','user_settings'] loop
    if to_regclass('public.' || t) is not null then execute format('delete from public.%I where user_id = $1', t) using p_user; end if;
  end loop;
  delete from profiles where id = p_user;
end $$;
do $$ declare f record; begin
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname in ('_titipan_hitung','_titipan_periksa','catat_titipan','ubah_titipan','hapus_titipan','tambah_penitip','hapus_penitip') loop
    execute 'revoke all on function ' || f.sig || ' from public, anon, authenticated'; execute 'grant execute on function ' || f.sig || ' to service_role';
    if f.proname not like E'\\_%' then execute 'grant execute on function ' || f.sig || ' to authenticated'; end if;
  end loop; end $$;

-- ---------------------------------------------------------------------
-- 16. BLOK WAKTU, FOKUS, IDE CEPAT, DAN LAPORAN
-- ---------------------------------------------------------------------
-- Waktu yang disisihkan untuk satu kegiatan: berulang di hari tertentu, atau sekali pada satu tanggal.
create table if not exists blok_waktu (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  nama text not null check (length(trim(nama)) between 1 and 120), mulai time not null, selesai time not null, check (selesai > mulai),
  hari int[] check (hari is null or (cardinality(hari) between 1 and 7 and hari <@ array[0,1,2,3,4,5,6])), tanggal date check (tanggal between '2000-01-01' and '2100-12-31'), check ((hari is null) <> (tanggal is null)),
  ingat_mulai boolean not null default true, ingat_selesai boolean not null default true, created_at timestamptz not null default now()
);
-- Lama fokus yang benar-benar dijalani, untuk laporan.
create table if not exists fokus (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade, blok_id uuid references blok_waktu(id) on delete set null,
  nama text not null check (length(trim(nama)) between 1 and 120), hari date not null check (hari between '2000-01-01' and '2100-12-31'), menit int not null check (menit between 1 and 1440), created_at timestamptz not null default now()
);
create index if not exists blok_waktu_user on blok_waktu (user_id);
create index if not exists fokus_user on fokus (user_id, hari);
create index if not exists fokus_blok on fokus (blok_id);
do $$ declare t text; begin
  foreach t in array array['blok_waktu','fokus'] loop
    execute format('alter table public.%I enable row level security', t); execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t); execute format('grant all on public.%I to service_role', t);
    execute format('drop policy if exists baca on public.%I', t); execute format('create policy baca on public.%I for select to authenticated using (user_id = (select auth.uid()))', t);
    execute format('drop policy if exists tambah on public.%I', t); execute format('create policy tambah on public.%I for insert to authenticated with check (user_id = (select auth.uid()) and (select has_access()))', t);
    execute format('drop policy if exists ubah on public.%I', t); execute format('create policy ubah on public.%I for update to authenticated using (user_id = (select auth.uid()) and (select has_access())) with check (user_id = (select auth.uid()))', t);
    execute format('drop policy if exists hapus on public.%I', t); execute format('create policy hapus on public.%I for delete to authenticated using (user_id = (select auth.uid()) and (select has_access()))', t);
    execute format('drop trigger if exists batas_baris on public.%I', t);
    execute format('create trigger batas_baris after insert on public.%I referencing new table as baru for each statement execute function _batas_baris(%L)', t, case t when 'fokus' then 50000 else 200 end);
  end loop; end $$;

-- Kapan tugas selesai. Dicatat sendiri oleh server, dari mana pun tugasnya dicentang. Tugas lama yang sudah selesai dibiarkan kosong.
alter table todos add column if not exists selesai_pada timestamptz;
create or replace function _tugas_selesai() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if not coalesce(new.is_completed, false) then new.selesai_pada := null;
  elsif tg_op = 'INSERT' or not coalesce(old.is_completed, false) then new.selesai_pada := now();
  else new.selesai_pada := old.selesai_pada; end if;
  return new;
end $$;
revoke all on function _tugas_selesai() from public, anon, authenticated;
drop trigger if exists tugas_selesai on todos;
create trigger tugas_selesai before insert or update of is_completed, selesai_pada on todos for each row execute function _tugas_selesai();

-- Kekayaan bersih pada akhir tiap tanggal: isi rekening aktif di luar titipan, ditambah piutang, dikurangi hutang. Dihitung mundur dari keadaan sekarang.
create or replace function laporan_kekayaan(p_tanggal date[]) returns table (tanggal date, jumlah numeric) language sql stable security invoker set search_path = public, pg_temp as $$
  with awal as (select least((select min(m.date::date) from wallet_mutations m where m.user_id = auth.uid()), (select min(w.created_at)::date from wallet_accounts w where w.user_id = auth.uid())) as d)
  select t.d, coalesce((select sum(w.balance) from wallet_accounts w where w.user_id = auth.uid() and not coalesce(w.is_archived, false)), 0)
    - coalesce((select sum(m.amount) from wallet_mutations m join wallet_accounts w on w.id = m.wallet_account_id where m.user_id = auth.uid() and not coalesce(w.is_archived, false) and m.date::date > t.d), 0)
    - coalesce((select sum(greatest(p.sisa - coalesce((select sum(case when x.jenis = 'terima' then x.jumlah else -x.jumlah end) from titipan x where x.penitip_id = p.id and x.date > t.d), 0), 0)) from penitip p where p.user_id = auth.uid()), 0)
    + coalesce((select sum(case when h.type = 'receivable' then 1 else -1 end * (h.remaining_amount + coalesce((select sum(b.amount) from debt_payments b where b.debt_id = h.id and b.date::date > t.d), 0)))
        from debts h where h.user_id = auth.uid() and coalesce(h.start_date::date, h.created_at::date) <= t.d), 0)
  from (select distinct unnest(p_tanggal[1:24]) as d) t, awal where t.d >= awal.d order by 1
$$;
revoke all on function laporan_kekayaan(date[]) from public, anon; grant execute on function laporan_kekayaan(date[]) to authenticated, service_role;

-- Ide yang ditulis dari widget. "id" dibuat di HP, jadi kiriman yang terulang tidak tersimpan dua kali.
create or replace function widget_ide(p_token text, p_items jsonb) returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := _widget_user(p_token);
begin
  if u is null then return 'putus'; end if;
  if not _has_access(u) then return 'habis'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) > 50 then return 'ok'; end if;
  if (select count(*) from ideas where user_id = u) + jsonb_array_length(p_items) > 2000 then return 'penuh'; end if;
  insert into ideas (id, user_id, title, created_at) select (x->>'id')::uuid, u, left(trim(x->>'judul'), 200), clock_timestamp() + n * interval '1 millisecond'
    from jsonb_array_elements(p_items) with ordinality y(x, n) where trim(coalesce(x->>'judul', '')) <> '' and x->>'id' ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' on conflict (id) do nothing;
  return 'ok';
end $$;
create or replace function widget_data(p_token text) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := _widget_user(p_token); h date; z text;
begin
  if u is null then return null; end if;
  update widget_devices set last_used = now() where token_hash = _sidik(p_token) and last_used < now() - interval '1 hour';
  select (now() at time zone timezone)::date, timezone into h, z from user_settings where user_id = u; z := coalesce(z, 'Asia/Jakarta');
  h := coalesce(h, (now() at time zone 'Asia/Jakarta')::date);
  return jsonb_build_object('hari', h, 'aktif', _has_access(u),
    'jumlah', (select count(*) from todos where user_id = u and not coalesce(is_completed, false)),
    'terlambat', (select count(*) from todos where user_id = u and not coalesce(is_completed, false) and due_date::date < h),
    'jumlah_ide', (select count(*) from ideas where user_id = u and not coalesce(is_checked, false)),
    'ide', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'nama', left(x.title, 120), 'tgl', (x.created_at at time zone z)::date, 'jam', to_char(x.created_at at time zone z, 'HH24.MI')) order by x.created_at desc), '[]') from
      (select id, title, created_at from ideas where user_id = u and not coalesce(is_checked, false) order by created_at desc limit 50) x),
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
create or replace function widget_centang(p_token text, p_jenis text, p_id uuid, p_selesai boolean, p_hari date) returns text language plpgsql security definer set search_path = public as $$
declare u uuid := _widget_user(p_token); r record; d date;
begin
  if u is null then return 'putus'; end if;
  if not _has_access(u) then return 'habis'; end if;
  if p_jenis = 'tugas' then update todos set is_completed = p_selesai where id = p_id and user_id = u; return 'ok'; end if;
  if p_jenis = 'ide' then update ideas set is_checked = p_selesai where id = p_id and user_id = u; return 'ok'; end if;
  if p_hari is null or abs(p_hari - current_date) > 7 then return 'ok'; end if; -- centang lama yang baru terkirim tidak dipakai lagi
  select * into r from routines where id = p_id and user_id = u; if not found then return 'ok'; end if;
  d := case when r.frequency = 'monthly' then date_trunc('month', p_hari)::date else p_hari end;
  if p_selesai then insert into routine_logs (routine_id, user_id, log_date) values (p_id, u, d) on conflict do nothing;
  else delete from routine_logs where routine_id = p_id and user_id = u and log_date = d; end if;
  return 'ok';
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
    union all -- blok waktu
    select w.user_id, w.chat_id, 'blok:' || b.id || ':' || w.hari || ':' || k.apa, case k.apa when 'mulai' then 'Waktunya ' else 'Selesai: ' end || left(b.nama, 80),
      case k.apa when 'mulai' then 'Waktunya: ' || b.nama || ', ' || to_char(b.mulai, 'HH24.MI') || ' sampai ' || to_char(b.selesai, 'HH24.MI') || '.' else 'Waktu untuk ' || b.nama || ' sudah selesai (' || to_char(b.selesai, 'HH24.MI') || ').' end, '/produktivitas'
      from w join blok_waktu b on b.user_id = w.user_id and (b.tanggal = w.hari or w.dow = any (b.hari))
      cross join lateral (values ('mulai', b.mulai, b.ingat_mulai), ('selesai', b.selesai, b.ingat_selesai)) k(apa, jam, ingat)
      where k.ingat and w.jam >= k.jam and w.jam < k.jam + interval '15 minutes' and k.jam < '23:45'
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
create or replace function _delete_user_data(p_user uuid) returns void language plpgsql security definer set search_path = public as $$
declare t text;
begin
  insert into pendapatan_arsip select date_trunc('month', created_at at time zone 'Asia/Jakarta')::date, sum(amount), count(*) from payments where user_id = p_user group by 1 on conflict (bulan) do update set jumlah = pendapatan_arsip.jumlah + excluded.jumlah, banyak = pendapatan_arsip.banyak + excluded.banyak;
  update riwayat_admin set sasaran = null, sasaran_nama = 'pengguna yang sudah dihapus' where sasaran = p_user;
  update riwayat_admin set pelaku = null, pelaku_nama = 'Anggota yang sudah dihapus' where pelaku = p_user;
  foreach t in array array['fokus','blok_waktu','titipan','penitip','catatan_admin','recurring','goal_moves','goals','receipts','payment_requests','reminder_log','routine_progress','telegram_codes','telegram_links','routine_logs','routines','daily_schedule_logs','weekly_schedules','schedule_time_blocks',
    'daily_tasks','daily_task_templates','weekly_tasks','monthly_tasks','notifications','agendas','todos','ideas','debt_payments','debts','wallet_adjustments','wallet_transfers',
    'finance_records','business_records','monthly_budgets','finance_categories','business_names','wallet_history','wallet_accounts','payments','user_settings'] loop
    if to_regclass('public.' || t) is not null then execute format('delete from public.%I where user_id = $1', t) using p_user; end if;
  end loop;
  delete from profiles where id = p_user;
end $$;
do $$ declare f record; begin
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname in ('widget_ide','widget_data','widget_centang','_due_reminders','_delete_user_data') loop
    execute 'alter function ' || f.sig || ' set search_path = public, pg_temp';
    execute 'revoke all on function ' || f.sig || ' from public, anon, authenticated'; execute 'grant execute on function ' || f.sig || ' to service_role';
    -- Dipanggil widget tanpa sesi masuk; pengamannya adalah kunci widget sepanjang 64 karakter.
    if f.proname like 'widget%' then execute 'grant execute on function ' || f.sig || ' to anon, authenticated'; end if;
  end loop; end $$;

notify pgrst, 'reload schema';
commit;

-- Pemeriksaan akhir. Kolom "selisih" harus 0 dan "tanpa_rls" harus 0.
select (select count(*) from transactions) as transaksi, (select count(*) from routines) as rutinitas, (select count(*) from routine_logs) as riwayat_centang,
  (select count(*) from wallet_check where difference <> 0) as selisih, (select count(*) from pg_tables where schemaname = 'public' and not rowsecurity) as tanpa_rls;
