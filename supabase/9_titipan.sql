-- Kashari: Titipan, 28 Desember 2026. Mencatat uang orang lain yang sedang Anda pegang.
-- Cara: buka Supabase, SQL Editor, New query, tempel seluruh isi berkas ini, lalu Run. Aman dijalankan lebih dari sekali.
-- Jalankan 8_admin_paket_widget.sql lebih dulu bila belum. Bila ada galat, tidak ada yang berubah.
-- Di akhir muncul tabel pemeriksaan. Baris 1 sampai 8 harus LOLOS dan baris 21 harus 0 rekening.
begin;
do $$ begin if to_regclass('public.paket') is null then raise exception 'Jalankan 8_admin_paket_widget.sql lebih dulu, lalu ulangi berkas ini'; end if; end $$;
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

notify pgrst, 'reload schema';
commit;

create or replace function pg_temp.uji_titipan() returns table (nomor int, pemeriksaan text, hasil text) language plpgsql set search_path = public as $uji$
declare u uuid := gen_random_uuid(); w uuid := gen_random_uuid(); a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c1 uuid := gen_random_uuid(); c text[] := '{}';
begin
  begin
    insert into auth.users (id, email) values (u, 'uji-' || u || '@contoh.invalid');
    perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true); perform set_config('request.jwt.claim.sub', u::text, true);
    perform create_wallet(w, 'Uji', 'cash', 1000000);
    perform catat_titipan(jsonb_build_array(jsonb_build_object('id', c1, 'penitip', a, 'nama', 'Uji A')), 'terima', 500000, w, current_date);
    c := c || ('Titipan baru menambah saldo|' || case when (select balance from wallet_accounts where id = w) = 1500000 and (select sisa from penitip where id = a) = 500000 then 'LOLOS' else 'GAGAL' end);
    perform catat_titipan(jsonb_build_array(jsonb_build_object('id', c1, 'penitip', a)), 'terima', 500000, w, current_date);
    c := c || ('Kiriman berulang tidak dobel|' || case when (select balance from wallet_accounts where id = w) = 1500000 then 'LOLOS' else 'GAGAL' end);
    perform catat_titipan(jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'penitip', b, 'nama', 'Uji B')), 'terima', 200000, null, current_date);
    c := c || ('Uang yang sudah di saldo hanya ditandai|' || case when (select balance from wallet_accounts where id = w) = 1500000 and (select sisa from penitip where id = b) = 200000 then 'LOLOS' else 'GAGAL' end);
    perform catat_titipan(jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'penitip', a), jsonb_build_object('id', gen_random_uuid(), 'penitip', b)), 'pakai', 15000, w, current_date, 'Makan');
    c := c || ('Catat sekaligus untuk dua nama|' || case when (select balance from wallet_accounts where id = w) = 1470000 and (select sum(sisa) from penitip where user_id = u) = 670000 then 'LOLOS' else 'GAGAL' end);
    begin perform catat_titipan(jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'penitip', b)), 'kembali', 900000, w, current_date); c := c || '{Tidak bisa mengembalikan melebihi sisa|GAGAL}'::text[]; exception when others then c := c || '{Tidak bisa mengembalikan melebihi sisa|LOLOS}'::text[]; end;
    c := c || ('Tidak masuk laporan transaksi|' || case when (select count(*) from finance_records where user_id = u) = 0 then 'LOLOS' else 'GAGAL' end);
    c := c || ('Riwayat rekening cocok dengan saldo|' || case when (select difference from wallet_check where id = w) = 0 then 'LOLOS' else 'GAGAL' end);
    perform hapus_titipan(c1); c := c || ('Menghapus catatan mengembalikan saldo|' || case when (select balance from wallet_accounts where id = w) = 970000 then 'LOLOS' else 'GAGAL' end);
    raise exception 'BATALKAN_UJI';
  exception when others then if sqlerrm <> 'BATALKAN_UJI' then c := c || ('Pengujian terhenti|GAGAL: ' || sqlerrm); end if;
  end;
  return query select x.n::int, split_part(x.v, '|', 1), substr(x.v, strpos(x.v, '|') + 1) from unnest(c) with ordinality x(v, n);
end $uji$;
select * from pg_temp.uji_titipan()
union all select 20, 'Pembaruan sebelumnya (berkas 8)', case when to_regclass('public.paket') is null then 'BELUM DIJALANKAN' else 'SUDAH' end
union all select 21, 'Selisih saldo semua rekening', count(*)::text || ' rekening' from wallet_check where difference <> 0
order by 1;
