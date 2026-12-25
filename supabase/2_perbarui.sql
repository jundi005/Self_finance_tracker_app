-- Pembaruan Kashari: pengingat tugas dan masa aktif, notifikasi HP, dan budget otomatis tiap bulan.
-- Jalankan seluruh isinya sekaligus di Supabase > SQL Editor. Aman dijalankan ulang. Tidak mengubah saldo atau catatan.
-- Pengujian memakai akun tiruan dan selalu dibatalkan di akhir. Hasil yang benar: 25 baris LOLOS.
begin;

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

notify pgrst, 'reload schema';
commit;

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

create or replace function pg_temp.uji_semua() returns table (nomor int, pemeriksaan text, hasil text) language plpgsql set search_path = public as $uji$
declare
  u uuid := gen_random_uuid(); w1 uuid := gen_random_uuid(); w2 uuid := gen_random_uuid(); t1 uuid := gen_random_uuid(); t2 uuid := gen_random_uuid();
  m uuid := gen_random_uuid(); d uuid := gen_random_uuid(); b uuid := gen_random_uuid(); r uuid; c uuid; kode text; harap text; dapat text;
  langkah text; catatan text[] := '{}'; i int;
begin
  begin
    for i in 1..22 loop
      harap := null; dapat := null;
      begin
        if i = 1 then langkah := 'Pendaftaran akun baru';
          insert into auth.users (id, email) values (u, 'uji-' || u || '@contoh.invalid');
          harap := 'trial, 5 kategori'; dapat := (select status from profiles where id = u) || ', ' || (select count(*) from finance_categories where user_id = u) || ' kategori';
          perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
          perform set_config('request.jwt.claim.sub', u::text, true);
        elsif i = 2 then langkah := 'Tambah rekening'; perform create_wallet(w1, 'Tunai', 'cash', 100000); perform create_wallet(w2, 'Bank', 'bank', 200000); harap := '100000/200000';
        elsif i = 3 then langkah := 'Catat pengeluaran'; perform save_transaction(t1, current_date, 'expense', 25000, w1, 'Jajan', null, 'uji'); harap := '75000/200000';
        elsif i = 4 then langkah := 'Catat pemasukan bisnis'; perform save_transaction(t2, current_date, 'income', 50000, w2, null, 'Bisnis uji', 'uji'); harap := '75000/250000';
        elsif i = 5 then langkah := 'Ubah transaksi'; perform save_transaction(t1, current_date, 'expense', 10000, w2, null, 'Bisnis uji', 'uji', true); harap := '100000/240000';
        elsif i = 6 then langkah := 'Hapus transaksi'; perform delete_transaction(t1); perform delete_transaction(t2); harap := '100000/200000';
        elsif i = 7 then langkah := 'Pindah saldo'; perform move_balance(m, w2, w1, 50000); harap := '150000/150000';
        elsif i = 8 then langkah := 'Batalkan pindah saldo'; perform delete_transfer(m); harap := '100000/200000';
        elsif i = 9 then langkah := 'Catat hutang'; perform save_debt(d, 'payable', 'Orang uji', 80000, current_date + 3, null, w1); harap := '180000/200000';
        elsif i = 10 then langkah := 'Bayar sampai lunas'; perform pay_debt(b, d, 30000, w1); perform pay_debt(gen_random_uuid(), d, 50000, w2); harap := '150000/150000';
        elsif i = 11 then langkah := 'Batalkan pembayaran dan hapus hutang'; perform delete_debt_payment(b); perform delete_debt(d); harap := '100000/200000';
        elsif i = 12 then langkah := 'Sesuaikan saldo'; perform set_wallet_balance(w1, 90000); harap := '90000/200000';
        elsif i = 13 then langkah := 'Budget dan ganti nama kategori'; select id into c from finance_categories where user_id = u and name = 'Jajan';
          perform save_budgets(jsonb_build_array(jsonb_build_object('category_id', c, 'amount', 100000)), 1, 2027, 'gregorian'); perform rename_category(c, 'Camilan');
          harap := 'Camilan 100000'; dapat := (select k.name || ' ' || g.amount::bigint from monthly_budgets g join finance_categories k on k.id = g.category_id where g.user_id = u);
        elsif i = 14 then langkah := 'Bisnis, tugas, ide, dan rutinitas'; perform set_config('role', 'authenticated', true);
          insert into business_names (user_id, name) values (u, 'Bisnis uji'); insert into todos (user_id, text, due_date, agenda) values (u, 'uji', current_date, 'uji'); insert into ideas (user_id, title, description) values (u, 'uji', 'uji');
          insert into routines (user_id, name, frequency, time) values (u, 'uji', 'daily', '16:00') returning id into r; insert into routine_logs (routine_id, user_id, log_date) values (r, u, current_date);
          harap := '4'; dapat := ((select count(*) from business_names) + (select count(*) from todos) + (select count(*) from ideas) + (select count(*) from routine_logs))::text;
        elsif i = 15 then langkah := 'Hanya melihat data sendiri'; perform set_config('role', 'authenticated', true);
          harap := '0'; dapat := ((select count(*) from wallet_accounts where user_id <> u) + (select count(*) from transactions where user_id <> u) + (select count(*) from profiles where id <> u))::text;
        elsif i = 16 then langkah := 'Hubungkan Telegram dan simpan profil'; kode := create_telegram_code(); perform save_profile('Nama uji'); harap := 'true'; dapat := _telegram_link(kode, 'uji-' || u, 'uji')::text; perform count(*) from _due_reminders();
        elsif i = 17 then langkah := 'Saldo cocok dengan riwayat'; harap := '0'; dapat := (select count(*) from wallet_check where user_id = u and difference <> 0)::text;
        elsif i = 18 then langkah := 'Hapus kategori dan bisnis yang sudah dipakai'; perform save_transaction(gen_random_uuid(), current_date, 'expense', 1000, w1, 'Transport'); perform save_transaction(gen_random_uuid(), current_date, 'expense', 1000, w1, null, 'Bisnis uji');
          perform set_config('role', 'authenticated', true); delete from finance_categories where user_id = u and name = 'Transport'; delete from business_names where user_id = u and name = 'Bisnis uji';
          harap := '2 transaksi tetap ada'; dapat := (select count(*) from transactions where category = 'Transport' or business = 'Bisnis uji') || ' transaksi tetap ada';
        elsif i = 19 then langkah := 'Budget terbawa ke bulan berikutnya'; perform carry_budgets(2, 2027, 'gregorian'); perform carry_budgets(2, 2027, 'gregorian');
          harap := '1 budget 100000'; dapat := (select count(*) || ' budget ' || sum(amount)::bigint from monthly_budgets where user_id = u and month = 2 and year = 2027);
        elsif i = 20 then langkah := 'Tugas ikut diingatkan'; harap := 'Tugas hari ini (1): uji.';
          dapat := (select q.message from _due_reminders((current_date + time '07:05') at time zone 'Asia/Jakarta') q where q.user_id = u and q.key like 'tugas%');
        elsif i = 21 then langkah := 'Daftarkan notifikasi HP'; perform save_push('https://fcm.googleapis.com/fcm/send/uji-' || u, repeat('A', 87), repeat('B', 22)); harap := '1'; dapat := (select count(*) from push_subscriptions where user_id = u)::text;
        elsif i = 22 then langkah := 'Hapus akun'; perform _delete_user_data(u); delete from auth.users where id = u; harap := '0'; dapat := (select count(*) from wallet_accounts where user_id = u)::text;
        end if;
        perform set_config('role', 'none', true);
        if dapat is null then select string_agg(balance::bigint::text, '/' order by name desc) into dapat from wallet_accounts where user_id = u; end if;
        catatan := catatan || (langkah || '|' || case when dapat = harap then 'LOLOS' else 'GAGAL: dapat ' || coalesce(dapat, 'kosong') || ', seharusnya ' || harap end);
      exception when others then
        perform set_config('role', 'none', true);
        catatan := catatan || (langkah || '|GAGAL: ' || sqlerrm);
      end;
    end loop;
    raise exception 'BATALKAN_UJI';
  exception when others then
    if sqlerrm <> 'BATALKAN_UJI' then catatan := catatan || ('Pengujian terhenti|GAGAL: ' || sqlerrm); end if;
  end;
  return query select x.n::int, split_part(x.v, '|', 1), substr(x.v, strpos(x.v, '|') + 1) from unnest(catatan) with ordinality x(v, n);
end $uji$;

select * from pg_temp.uji_semua()
union all select 23, 'Saldo semua rekening asli cocok', case when count(*) = 0 then 'LOLOS' else 'GAGAL: ' || count(*) || ' rekening selisih' end from wallet_check where difference <> 0
union all select 24, 'Sistem lama sudah mati', case when count(*) = 0 then 'LOLOS' else 'GAGAL: masih ada ' || string_agg(tgname, ', ') end
  from pg_trigger t join pg_class c on c.oid = t.tgrelid where not t.tgisinternal and c.relnamespace = 'public'::regnamespace and t.tgname not in ('batas_baris', 'ikut_centang', 'kunci_harga', 'ingat_masa_coba')
union all select 25, 'Jadwal pengingat', case when to_regclass('cron.job') is null then 'BELUM: pg_cron tidak tersedia' else (xpath('/row/n/text()', query_to_xml($q$select case when count(*) filter (where jobname = 'pengingat-kashari') = 1 then 'LOLOS' else 'BELUM terpasang' end
  || case when count(*) filter (where command like '%cron-schedule-reminder%') > 0 then ', masih ada jadwal versi lama' else '' end as n from cron.job$q$, false, true, '')))[1]::text end
order by 1;
