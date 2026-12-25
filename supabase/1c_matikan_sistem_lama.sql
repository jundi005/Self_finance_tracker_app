-- Mematikan sistem saldo lama yang membuat transaksi gagal disimpan, lalu menguji semua fitur.
-- Jalankan seluruh isinya sekaligus di Supabase > SQL Editor. Aman dijalankan ulang.
-- Tidak mengubah saldo atau catatan. Kode lama disalin ke cadangan.kode_lama sebelum dihapus.
-- Pengujian memakai akun tiruan dan selalu dibatalkan di akhir.
begin;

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

notify pgrst, 'reload schema';
commit;

create or replace function pg_temp.uji_semua() returns table (nomor int, pemeriksaan text, hasil text) language plpgsql set search_path = public as $uji$
declare
  u uuid := gen_random_uuid(); w1 uuid := gen_random_uuid(); w2 uuid := gen_random_uuid(); t1 uuid := gen_random_uuid(); t2 uuid := gen_random_uuid();
  m uuid := gen_random_uuid(); d uuid := gen_random_uuid(); b uuid := gen_random_uuid(); r uuid; c uuid; kode text; harap text; dapat text;
  langkah text; catatan text[] := '{}'; i int;
begin
  begin
    for i in 1..19 loop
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
        elsif i = 19 then langkah := 'Hapus akun'; perform _delete_user_data(u); delete from auth.users where id = u; harap := '0'; dapat := (select count(*) from wallet_accounts where user_id = u)::text;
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
union all select 20, 'Saldo semua rekening asli cocok', case when count(*) = 0 then 'LOLOS' else 'GAGAL: ' || count(*) || ' rekening selisih' end from wallet_check where difference <> 0
union all select 21, 'Sistem lama sudah mati', case when count(*) = 0 then 'LOLOS' else 'GAGAL: masih ada ' || string_agg(tgname, ', ') end
  from pg_trigger t join pg_class c on c.oid = t.tgrelid where not t.tgisinternal and c.relnamespace = 'public'::regnamespace and t.tgname not in ('batas_baris', 'ikut_centang', 'kunci_harga', 'ingat_masa_coba')
order by 1;
