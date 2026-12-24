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
  values (new.id, new.email, new.raw_user_meta_data->>'full_name', 'user', 'trial',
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
  if p is null or p <= 0 or p > 1000000000000 or p <> trunc(p) then raise exception 'Nominal harus lebih dari 0 dan tanpa koma'; end if;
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
  delete from finance_records where id = p_id and user_id = u returning type, amount, wallet_account_id into r;
  if not found then
    delete from business_records where id = p_id and user_id = u returning type, amount, wallet_account_id into r;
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
  if p_balance is null or abs(p_balance) > 1000000000000 then raise exception 'Saldo tidak valid'; end if;
  select balance into b from wallet_accounts where id = p_wallet and user_id = u for update;
  if not found then raise exception 'Rekening tidak ditemukan'; end if;
  if b = p_balance then return; end if;
  insert into wallet_adjustments (user_id, wallet_account_id, amount) values (u, p_wallet, p_balance - b);
  update wallet_accounts set balance = p_balance where id = p_wallet;
end $$;

create or replace function move_balance(p_id uuid, p_from uuid, p_to uuid, p_amount numeric, p_date date default current_date, p_notes text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); b numeric;
begin
  perform _require_access(u);
  perform _check_amount(p_amount);
  if p_from = p_to then raise exception 'Pilih dua rekening yang berbeda'; end if;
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
  update debts set remaining_amount = remaining_amount + r.amount, status = 'active' where id = r.debt_id returning type into t;
  perform _wallet_add(u, r.wallet_account_id, case when t = 'payable' then r.amount else -r.amount end);
end $$;
create or replace function delete_debt(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); d record; r record;
begin
  perform _require_access(u);
  select * into d from debts where id = p_id and user_id = u for update;
  if not found then raise exception 'Data hutang tidak ditemukan'; end if;
  for r in select * from debt_payments where debt_id = p_id loop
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
  foreach t in array array['reminder_log','telegram_codes','telegram_links','routine_logs','routines','daily_schedule_logs','weekly_schedules','schedule_time_blocks',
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
  select month, year into a from monthly_budgets where user_id = p_user and calendar_type = p_calendar and year * 12 + month < p_year * 12 + p_month order by year desc, month desc limit 1;
  if not found then return 0; end if;
  insert into monthly_budgets (user_id, category_id, month, year, calendar_type, amount)
  select p_user, category_id, p_month, p_year, p_calendar, max(amount) from monthly_budgets
  where user_id = p_user and calendar_type = p_calendar and month = a.month and year = a.year group by category_id;
  get diagnostics n = row_count; return n;
end $$;
create or replace function carry_budgets(p_month int, p_year int, p_calendar text) returns int language sql security definer set search_path = public as $$ select _carry_budgets(auth.uid(), p_month, p_year, p_calendar) $$;
-- Untuk pengguna yang hanya memakai pengingat dan jarang membuka aplikasi.
create or replace function _carry_all(p_hijri_month int, p_hijri_year int) returns int language sql security definer set search_path = public as $$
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
  if p_month not between 1 and 12 or p_calendar not in ('gregorian','hijri') then raise exception 'Periode tidak valid'; end if;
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
    union all -- tetap dikirim di hari terakhir, walau masa aktifnya baru saja habis
    select user_id, chat_id, 'masa:' || hari, 'Masa aktif Kashari', case when status = 'premium' then 'Masa aktif Kashari' else 'Masa coba gratis Kashari' end || ' berakhir '
      || case sisa when 0 then 'hari ini' when 1 then 'besok' else '3 hari lagi' end || '. Pilih paket supaya tetap bisa mencatat.', '/langganan'
      from semua_akun where role is distinct from 'admin' and sisa in (0, 1, 3) and jam >= '09:00' and jam < '09:15'
  )
  select s.* from semua s where not exists (select 1 from reminder_log g where g.user_id = s.user_id and g.key = s.key)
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

-- Pemeriksaan akhir. Kolom "selisih" harus 0 dan "tanpa_rls" harus 0.
select (select count(*) from transactions) as transaksi, (select count(*) from routines) as rutinitas, (select count(*) from routine_logs) as riwayat_centang,
  (select count(*) from wallet_check where difference <> 0) as selisih, (select count(*) from pg_tables where schemaname = 'public' and not rowsecurity) as tanpa_rls;
