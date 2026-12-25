-- Kashari: pembaruan 25 Desember 2026.
-- Isi: tabungan yang terpisah dari saldo, rutinitas berjumlah, tugas bernominal, dan perintah baru bot Telegram.
-- Cara: buka Supabase, SQL Editor, New query, tempel seluruh isi berkas ini, lalu Run. Aman dijalankan lebih dari sekali.
-- Bila ada galat, tidak ada yang berubah. Di akhir muncul tabel pemeriksaan; semuanya harus LOLOS.
begin;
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


-- Fungsi yang diperbarui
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
        or (r.frequency = 'monthly' and r.day_of_month is not null and extract(day from h) = least(r.day_of_month, extract(day from date_trunc('month', h) + interval '1 month - 1 day'))))
        and not exists (select 1 from routine_progress g where g.routine_id = r.id and g.skipped and g.log_date = case when r.frequency = 'monthly' then date_trunc('month', h)::date else h end)));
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


notify pgrst, 'reload schema';
commit;

create or replace function pg_temp.uji_enam() returns table (nomor int, pemeriksaan text, hasil text) language plpgsql set search_path = public as $uji$
declare u uuid := gen_random_uuid(); w uuid := gen_random_uuid(); b uuid := gen_random_uuid(); g uuid := gen_random_uuid(); h uuid := gen_random_uuid(); r uuid := gen_random_uuid(); t uuid := gen_random_uuid(); m uuid := gen_random_uuid(); c text[] := '{}'; s numeric; n int; j jsonb;
begin
  begin
    insert into auth.users (id, email) values (u, 'uji-' || u || '@contoh.invalid');
    perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true); perform set_config('request.jwt.claim.sub', u::text, true);
    perform create_wallet(w, 'Uji', 'cash', 1000000); perform create_wallet(b, 'Uji Bank', 'bank', 500000);
    insert into goals (id, user_id, name, target) values (g, u, 'Umrah', 30000000);
    perform goal_move(m, g, w, 300000); perform goal_move(m, g, w, 300000); select balance into s from wallet_accounts where id = w;
    c := c || ('Setor tabungan mengurangi saldo sekali saja|' || case when s = 700000 and (select saved from goals where id = g) = 300000 then 'LOLOS' else 'GAGAL: saldo ' || s end);
    c := c || ('Setoran bukan pengeluaran|' || case when not exists (select 1 from transactions where user_id = u) then 'LOLOS' else 'GAGAL' end);
    begin perform goal_move(gen_random_uuid(), g, w, -400000); c := c || '{Ambil melebihi isi ditolak|GAGAL}'::text[]; exception when others then c := c || '{Ambil melebihi isi ditolak|LOLOS}'::text[]; end;
    update goals set locked_until = current_date + 5 where id = g;
    begin perform goal_move(gen_random_uuid(), g, w, -1000); c := c || '{Tabungan terkunci tidak bisa diambil|GAGAL}'::text[]; exception when others then c := c || ('Tabungan terkunci tidak bisa diambil|' || case when sqlerrm like '%terkunci%' then 'LOLOS' else 'GAGAL: ' || sqlerrm end); end;
    insert into goals (id, user_id, name, auto, auto_percent) values (h, u, 'Dana darurat', 'salary', 10);
    perform save_transaction(t, current_date, 'income', 1000000, b, 'Gaji'); select balance into s from wallet_accounts where id = b;
    c := c || ('Sisihkan 10% dari gaji|' || case when s = 1400000 and (select saved from goals where id = h) = 100000 then 'LOLOS' else 'GAGAL: saldo ' || s end);
    insert into routines (id, user_id, name, frequency, target, unit) values (r, u, 'Murajaah', 'daily', 2, 'halaman');
    perform routine_step(r, current_date, 1); select count(*) into n from routine_logs where routine_id = r; perform routine_step(r, current_date, 1);
    c := c || ('Rutinitas berjumlah|' || case when n = 0 and exists (select 1 from routine_logs where routine_id = r) then 'LOLOS' else 'GAGAL' end);
    perform routine_skip(r, current_date, true); c := c || ('Libur sehari|' || case when not exists (select 1 from routine_logs where routine_id = r) and exists (select 1 from routine_progress where routine_id = r and skipped) then 'LOLOS' else 'GAGAL' end);
    insert into telegram_links (user_id, chat_id) values (u, 'uji-' || u);
    j := _bot_aksi(u, gen_random_uuid(), 'pindah', jsonb_build_object('wallet', b, 'to', w, 'amount', 50000, 'date', current_date)); j := _bot_aksi(u, gen_random_uuid(), 'hutang', jsonb_build_object('type', 'payable', 'person', 'Hasan', 'amount', 100000, 'date', current_date));
    c := c || ('Pindah saldo dan hutang dari bot|' || case when (select balance from wallet_accounts where id = w) = 750000 and exists (select 1 from debts where user_id = u and person_name = 'Hasan') then 'LOLOS' else 'GAGAL' end);
    c := c || ('Saldo cocok dengan riwayat|' || case when not exists (select 1 from wallet_check k where k.user_id = u and k.difference <> 0) then 'LOLOS' else 'GAGAL' end);
    perform * from _due_reminders(now(), 7, 1448, current_date - 5); c := c || '{Pengingat berjalan|LOLOS}'::text[];
    raise exception 'BATALKAN_UJI';
  exception when others then if sqlerrm <> 'BATALKAN_UJI' then c := c || ('Pengujian terhenti|GAGAL: ' || sqlerrm); end if;
  end;
  return query select x.n::int, split_part(x.v, '|', 1), substr(x.v, strpos(x.v, '|') + 1) from unnest(c) with ordinality x(v, n);
end $uji$;
select * from pg_temp.uji_enam()
union all select 11, 'Isi tabungan tidak bisa diubah langsung', case when has_column_privilege('authenticated', 'public.goals', 'saved', 'update') or has_table_privilege('authenticated', 'public.goal_moves', 'insert') then 'GAGAL' else 'LOLOS' end
union all select 12, 'Data pengguna sekarang', 'Saldo tidak cocok dengan riwayat: ' || count(*) filter (where difference <> 0) || ' dari ' || count(*) || ' rekening' from wallet_check
order by 1;
