-- Kashari: blok waktu, fokus, ide dari widget, dan laporan baru, 31 Desember 2026.
-- Cara: buka Supabase, SQL Editor, New query, tempel seluruh isi berkas ini, lalu Run. Aman dijalankan lebih dari sekali.
-- Jalankan 9_titipan.sql lebih dulu bila belum. Bila ada galat, tidak ada yang berubah.
-- Di akhir muncul tabel pemeriksaan. Baris 1 sampai 8 harus LOLOS dan baris 20 harus 0 rekening.
begin;
do $$ begin if to_regclass('public.penitip') is null then raise exception 'Jalankan 9_titipan.sql lebih dulu, lalu ulangi berkas ini'; end if; end $$;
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

create or replace function pg_temp.uji_baru() returns table (nomor int, pemeriksaan text, hasil text) language plpgsql set search_path = public as $uji$
declare u uuid := gen_random_uuid(); w uuid := gen_random_uuid(); b uuid := gen_random_uuid(); t uuid := gen_random_uuid(); i uuid := gen_random_uuid(); h date := (now() at time zone 'Asia/Jakarta')::date; k text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''); j text; c text[] := '{}';
begin
  begin
    insert into auth.users (id, email) values (u, 'uji-' || u || '@contoh.invalid');
    perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true); perform set_config('request.jwt.claim.sub', u::text, true);
    insert into blok_waktu (id, user_id, nama, mulai, selesai, tanggal) values (b, u, 'Uji', '09:00', '10:00', h);
    insert into telegram_links (user_id, chat_id) values (u, 'uji-' || left(u::text, 8));
    select string_agg(r.title, '|' order by r.title desc) into j from _due_reminders((h + time '09:03') at time zone 'Asia/Jakarta') r where r.user_id = u and r.key like 'blok:%';
    c := c || array['Pengingat mulai blok waktu', case when j = 'Waktunya Uji' then 'LOLOS' else 'GAGAL' end];
    select string_agg(r.title, '|') into j from _due_reminders((h + time '10:03') at time zone 'Asia/Jakarta') r where r.user_id = u and r.key like 'blok:%';
    c := c || array['Pengingat selesai blok waktu', case when j = 'Selesai: Uji' then 'LOLOS' else 'GAGAL' end];
    insert into todos (id, user_id, text) values (t, u, 'Uji'); update todos set is_completed = true where id = t;
    c := c || array['Tanggal tugas selesai tercatat', case when (select selesai_pada is not null from todos where id = t) then 'LOLOS' else 'GAGAL' end];
    update todos set is_completed = false where id = t;
    c := c || array['Batal selesai menghapus tanggalnya', case when (select selesai_pada is null from todos where id = t) then 'LOLOS' else 'GAGAL' end];
    insert into widget_devices (user_id, token_hash) values (u, _sidik(k));
    j := widget_ide(k, jsonb_build_array(jsonb_build_object('id', i, 'judul', 'Ide uji'))) || widget_ide(k, jsonb_build_array(jsonb_build_object('id', i, 'judul', 'Ide uji')));
    c := c || array['Ide dari widget tersimpan sekali', case when j = 'okok' and (select count(*) from ideas where user_id = u) = 1 then 'LOLOS' else 'GAGAL' end];
    c := c || array['Widget menampilkan ide', case when widget_data(k)->'ide'->0->>'nama' = 'Ide uji' and (widget_data(k)->>'jumlah_ide')::int = 1 then 'LOLOS' else 'GAGAL' end];
    perform widget_centang(k, 'ide', i, true, h);
    c := c || array['Ide bisa dicentang dari widget', case when (select is_checked from ideas where id = i) then 'LOLOS' else 'GAGAL' end];
    perform create_wallet(w, 'Uji', 'cash', 1000000);
    c := c || array['Kekayaan bersih terhitung', case when (select l.jumlah from laporan_kekayaan(array[current_date + 1]) l) = 1000000 then 'LOLOS' else 'GAGAL' end];
    raise exception 'BATALKAN_UJI';
  exception when others then if sqlerrm <> 'BATALKAN_UJI' then c := c || array['Pengujian terhenti', 'GAGAL: ' || sqlerrm]; end if;
  end;
  return query select (n + 1) / 2, c[n], c[n + 1] from generate_series(1, cardinality(c), 2) n;
end $uji$;
select * from pg_temp.uji_baru()
union all select 20, 'Selisih saldo semua rekening', count(*)::text || ' rekening' from wallet_check where difference <> 0
order by 1;
