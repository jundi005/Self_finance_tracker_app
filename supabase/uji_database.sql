-- Tes otomatis. HANYA untuk database uji: membuat pengguna palsu, lalu membatalkan semuanya di akhir.
\set ON_ERROR_STOP 1
begin;
create or replace function pg_temp.jadi(p uuid) returns void language plpgsql as $$ begin
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true); end $$;
create or replace function pg_temp.sama(n text, a anyelement, b anyelement) returns void language plpgsql as $$ begin
  if a is distinct from b then raise exception 'GAGAL %: dapat %, seharusnya %', n, a, b; end if; raise notice 'LOLOS %', n; end $$;
create or replace function pg_temp.tolak(n text, q text, pesan text) returns void language plpgsql as $$ begin
  begin execute q; exception when others then
    if sqlerrm like '%' || pesan || '%' then raise notice 'LOLOS %', n; return; end if;
    raise exception 'GAGAL %: pesan "%"', n, sqlerrm; end;
  raise exception 'GAGAL %: seharusnya ditolak', n; end $$;
insert into auth.users (id, email) values ('11111111-1111-1111-1111-111111111111', 'uji-a@contoh.com'), ('22222222-2222-2222-2222-222222222222', 'uji-b@contoh.com'), ('33333333-3333-3333-3333-333333333333', 'uji-admin@contoh.com');
update profiles set role = 'admin' where id = '33333333-3333-3333-3333-333333333333';
select pg_temp.sama('akun baru punya 5 kategori', (select count(*) from finance_categories where user_id = '11111111-1111-1111-1111-111111111111'), 5::bigint);
\set A '\'11111111-1111-1111-1111-111111111111\''
\set B '\'22222222-2222-2222-2222-222222222222\''
\set W1 '\'a0000000-0000-0000-0000-000000000001\''
\set W2 '\'a0000000-0000-0000-0000-000000000002\''
\set T1 '\'b0000000-0000-0000-0000-000000000001\''
set local role authenticated;
select pg_temp.jadi(:A);
select create_wallet(:W1, 'Tunai', 'cash', 1000000), create_wallet(:W2, 'Bank', 'bank', 2000000);
create or replace function pg_temp.saldo(w uuid) returns numeric language sql as $$ select balance from wallet_accounts where id = w $$;
-- K2: dua transaksi beruntun
select save_transaction(gen_random_uuid(), '2026-12-23', 'expense', 100000, :W1, 'Jajan'), save_transaction(gen_random_uuid(), '2026-12-23', 'expense', 50000, :W1, 'Jajan');
select pg_temp.sama('K2 dua transaksi beruntun', pg_temp.saldo(:W1), 850000::numeric);
-- K6: klik ganda dengan id yang sama
select save_transaction(:T1, '2026-12-13', 'expense', 50000, :W1, 'Jajan', null, 'lama'); select save_transaction(:T1, '2026-12-13', 'expense', 50000, :W1, 'Jajan', null, 'lama');
select pg_temp.sama('K6 klik ganda', pg_temp.saldo(:W1), 800000::numeric);
-- K3: ubah catatan, tanggal tetap
select save_transaction(:T1, '2026-12-13', 'expense', 50000, :W1, 'Jajan', null, 'baru', true);
select pg_temp.sama('K3 tanggal tetap', (select date from transactions where id = :T1), '2026-12-13'::date);
-- K4: pindah rekening saat ubah
select save_transaction(:T1, '2026-12-13', 'expense', 50000, :W2, 'Jajan', null, 'baru', true);
select pg_temp.sama('K4 rekening asal kembali', pg_temp.saldo(:W1), 850000::numeric); select pg_temp.sama('K4 rekening tujuan', pg_temp.saldo(:W2), 1950000::numeric);
-- K5: pribadi menjadi bisnis
select save_transaction(:T1, '2026-12-13', 'expense', 80000, :W2, null, 'Sambal', 'baru', true);
select pg_temp.sama('K5 menjadi bisnis', (select kind || business || amount from transactions where id = :T1), 'businessSambal80000'); select pg_temp.sama('K5 saldo', pg_temp.saldo(:W2), 1920000::numeric);
-- B9: rekening arsip
update wallet_accounts set is_archived = true where id = :W2; select delete_transaction(:T1);
select pg_temp.sama('B9 hapus di rekening arsip', pg_temp.saldo(:W2), 2000000::numeric); update wallet_accounts set is_archived = false where id = :W2;
select move_balance('c0000000-0000-0000-0000-000000000001', :W2, :W1, 200000); select move_balance('c0000000-0000-0000-0000-000000000001', :W2, :W1, 200000);
select pg_temp.sama('pindah saldo sekali', pg_temp.saldo(:W1), 1050000::numeric);
select pg_temp.tolak('saldo tidak cukup', $$select move_balance(gen_random_uuid(), 'a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002', 99999999)$$, 'Saldo tidak cukup');
select save_debt('d0000000-0000-0000-0000-000000000001', 'payable', 'Ahmad', 1000000, current_date + 3, 'laptop', :W1);
select pay_debt('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 400000, :W2);
select pg_temp.sama('hutang masuk', pg_temp.saldo(:W1), 2050000::numeric); select pg_temp.sama('sisa hutang', (select remaining_amount from debts), 600000::numeric);
select pg_temp.tolak('bayar berlebih', $$select pay_debt(gen_random_uuid(), 'd0000000-0000-0000-0000-000000000001', 700000)$$, 'melebihi sisa');
select save_debt('d0000000-0000-0000-0000-000000000001', 'payable', 'Ahmad', 900000, null, 'laptop', :W1, current_date, true, true);
select pg_temp.sama('ubah hutang', (select remaining_amount from debts), 500000::numeric); select pg_temp.sama('ubah hutang saldo', pg_temp.saldo(:W1), 1950000::numeric);
select pg_temp.sama('selisih selalu nol', (select sum(abs(difference)) from wallet_check), 0::numeric);
select delete_debt('d0000000-0000-0000-0000-000000000001'); select set_wallet_balance(:W1, 1000000);
select pg_temp.sama('selisih nol setelah hapus dan penyesuaian', (select sum(abs(difference)) from wallet_check), 0::numeric);
select pg_temp.tolak('nominal minus', $$select save_transaction(gen_random_uuid(), current_date, 'expense', -5, 'a0000000-0000-0000-0000-000000000001', 'Jajan')$$, 'Nominal');
select rename_category(id, 'Camilan') from finance_categories where name = 'Jajan';
select pg_temp.sama('ganti nama kategori ikut transaksi', (select count(*) from transactions where category = 'Camilan'), 2::bigint);
-- Pemisahan antar pengguna
select pg_temp.jadi(:B);
select pg_temp.sama('B tidak melihat transaksi A', (select count(*) from transactions), 0::bigint); select pg_temp.sama('B tidak melihat rekening A', (select count(*) from wallet_accounts), 0::bigint);
select pg_temp.sama('B hanya melihat profil sendiri', (select count(*) from profiles), 1::bigint);
select pg_temp.tolak('B memakai rekening A', $$select save_transaction(gen_random_uuid(), current_date, 'expense', 5, 'a0000000-0000-0000-0000-000000000001', 'Jajan')$$, 'Rekening tidak ditemukan');
select pg_temp.tolak('B menyisipkan data atas nama A', $$insert into todos (user_id, text) values ('11111111-1111-1111-1111-111111111111', 'x')$$, 'row-level security');
select pg_temp.tolak('fungsi server tertutup', $$select _wallet_add('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001', 5)$$, 'permission denied');
select pg_temp.tolak('B bukan admin', $$select admin_extend('22222222-2222-2222-2222-222222222222', 'year')$$, 'Khusus admin');
update profiles set status = 'premium' where id = :B; select pg_temp.sama('B tidak bisa mengaktifkan diri', (select status from profiles), 'trial');
select pg_temp.tolak('B tidak bisa mengubah peran', $$update profiles set role = 'admin'$$, 'permission denied');
-- Langganan
reset role; update profiles set trial_ends_at = now() - interval '1 day' where id = :A; set local role authenticated; select pg_temp.jadi(:A);
select pg_temp.tolak('habis: tidak bisa mencatat', $$select save_transaction(gen_random_uuid(), current_date, 'expense', 5, 'a0000000-0000-0000-0000-000000000001', 'Jajan')$$, 'LANGGANAN_HABIS');
select pg_temp.tolak('habis: tidak bisa menambah tugas', $$insert into todos (user_id, text) values ('11111111-1111-1111-1111-111111111111', 'x')$$, 'row-level security');
select pg_temp.sama('habis: data tetap terbaca', (select count(*) from transactions), 2::bigint);
select pg_temp.jadi('33333333-3333-3333-3333-333333333333');
select pg_temp.sama('admin tidak melihat transaksi pengguna', (select count(*) from transactions), 0::bigint);
select admin_extend(:A, 'month'); select admin_extend(:A, 'year');
select pg_temp.sama('perpanjangan menambah sisa', (select premium_ends_at::date from profiles where id = :A), (now() + interval '1 month' + interval '1 year')::date);
select pg_temp.jadi(:A); select pg_temp.sama('aktif lagi', has_access(), true);
-- Telegram
select create_telegram_code() as kode \gset
reset role; select pg_temp.sama('hubungkan telegram', _telegram_link(:'kode', '999', 'A'), true); select pg_temp.sama('kode hanya sekali', _telegram_link(:'kode', '888', 'X'), false);
insert into routines (id, user_id, name, frequency, time) values ('f0000000-0000-0000-0000-000000000001', :A, 'Murajaah', 'daily', '16:00');
insert into debts (user_id, type, person_name, amount, remaining_amount, due_date) values (:A, 'payable', 'Ahmad', 600000, 600000, '2026-12-26');
insert into monthly_budgets (user_id, category_id, month, year, amount) select :A, id, 12, 2026, 160000 from finance_categories where user_id = :A and name = 'Camilan';
select pg_temp.sama('pengingat rutinitas 16.03 WIB', (select message from _due_reminders('2026-12-23 16:03+07') where key like 'rutin%'), 'Waktunya: Murajaah (16.00)');
select pg_temp.sama('pengingat hutang', (select message from _due_reminders('2026-12-23 08:03+07') where key like 'hutang%'), 'Hutang ke Ahmad Rp600.000 jatuh tempo 3 hari lagi.');
select pg_temp.sama('pengingat budget', (select message from _due_reminders('2026-12-23 12:00+07') where key like 'budget%'), 'Budget Camilan sudah terpakai 93%: Rp150.000 dari Rp160.000.');
insert into routine_logs values ('f0000000-0000-0000-0000-000000000001', :A, '2026-12-23');
select pg_temp.sama('rutinitas selesai tidak diingatkan', (select count(*) from _due_reminders('2026-12-23 16:03+07') where key like 'rutin%'), 0::bigint);
-- Tugas, masa aktif, budget otomatis, dan notifikasi HP
insert into todos (user_id, text, due_date) values (:A, 'Kirim proposal', '2026-12-23'), (:A, 'Bayar listrik', '2026-12-21'), (:A, 'Nanti', '2026-12-30');
select pg_temp.sama('pengingat tugas', (select message from _due_reminders('2026-12-23 07:03+07') where key like 'tugas%'), 'Tugas hari ini (1): Kirim proposal. Terlambat (1): Bayar listrik.');
update user_settings set remind_task = false where user_id = :A; select pg_temp.sama('pengingat tugas dimatikan', (select count(*) from _due_reminders('2026-12-23 07:03+07') where key like 'tugas%'), 0::bigint);
update debts set remind = false where user_id = :A; select pg_temp.sama('pengingat satu hutang dimatikan', (select count(*) from _due_reminders('2026-12-23 08:03+07') where key like 'hutang%'), 0::bigint);
update profiles set premium_ends_at = '2026-12-24 15:00+07' where id = :A;
select pg_temp.sama('masa aktif besok', (select message from _due_reminders('2026-12-23 09:03+07') where key like 'masa%'), 'Masa aktif Kashari berakhir besok. Pilih paket supaya tetap bisa mencatat.');
select pg_temp.sama('masa aktif 2 hari lagi tidak dikirim', (select count(*) from _due_reminders('2026-12-22 09:03+07') where key like 'masa%'), 0::bigint);
update profiles set premium_ends_at = now() + interval '1 year' where id = :A;
select pg_temp.sama('budget terbawa', _carry_budgets(:A, 2, 2027, 'gregorian'), 1); select pg_temp.sama('budget tidak terbawa dua kali', _carry_budgets(:A, 2, 2027, 'gregorian'), 0);
select pg_temp.sama('ganti kalender membawa budget', _carry_budgets(:A, 7, 1448, 'hijri'), 1); delete from monthly_budgets where calendar_type = 'hijri';
set local role authenticated; select pg_temp.jadi(:A);
select save_budgets(jsonb_build_array(jsonb_build_object('category_id', (select id from finance_categories where name = 'Camilan'), 'amount', 0)), 3, 2027, 'gregorian');
select pg_temp.sama('budget yang dikosongkan tidak terisi lagi', carry_budgets(3, 2027, 'gregorian'), 0);
select save_push('https://fcm.googleapis.com/fcm/send/abc', repeat('A', 87), repeat('B', 22));
select pg_temp.tolak('alamat notifikasi asing', $$select save_push('https://jahat.example/x', repeat('A', 87), repeat('B', 22))$$, 'violates check');
select pg_temp.tolak('kunci server tertutup', 'select * from _rahasia', 'permission denied'); select pg_temp.tolak('daftar perangkat tertutup', 'select * from push_subscriptions', 'permission denied');
select pg_temp.jadi(:B); select delete_push('https://fcm.googleapis.com/fcm/send/abc'); reset role;
select pg_temp.sama('B tidak bisa mematikan notifikasi A', (select count(*) from push_subscriptions), 1::bigint);
delete from telegram_links where user_id = :A; select pg_temp.sama('pengingat tanpa Telegram', (select count(*) from _due_reminders('2026-12-24 16:03+07') where key like 'rutin%' and chat_id is null), 1::bigint);
-- Transaksi berulang, target, struk, impor, dan bukti pembayaran
set local role authenticated; select pg_temp.jadi(:A);
\set R1 '\'d1000000-0000-0000-0000-000000000001\''
\set P1 '\'d2000000-0000-0000-0000-000000000001\''
reset role; select pg_temp.sama('31 Januari ke Februari ke Maret', _next_date('monthly', '2027-01-31', 31) || ' ' || _next_date('monthly', '2027-02-28', 31) || ' ' || _next_date('yearly', '2028-02-29', 29) || ' ' || _next_date('weekly', '2026-12-28', 1), '2027-02-28 2027-03-31 2029-02-28 2027-01-04'); set local role authenticated;
select create_wallet('a0000000-0000-0000-0000-000000000009', 'Rekening berulang', 'bank', 1000000);
insert into recurring (id, user_id, name, type, amount, category, wallet_account_id, frequency, next_date, anchor, auto) values (:R1, :A, 'Kos', 'expense', 100000, 'Lain-lain', 'a0000000-0000-0000-0000-000000000009', 'weekly', current_date - 15, 1, true);
select pg_temp.sama('berulang mengejar yang terlewat', run_recurring(), 3); select pg_temp.sama('berulang tidak dobel', run_recurring(), 0);
select pg_temp.sama('saldo setelah berulang', pg_temp.saldo('a0000000-0000-0000-0000-000000000009'), 700000::numeric);
update recurring set auto = false, next_date = current_date where id = :R1;
select record_recurring(:R1, current_date); select record_recurring(:R1, current_date);
select pg_temp.sama('catat sekali walau ditekan dua kali', pg_temp.saldo('a0000000-0000-0000-0000-000000000009'), 600000::numeric);
select pg_temp.sama('impor masuk', import_transactions('[{"d":"2026-01-05","t":"expense","a":25000,"w":"a0000000-0000-0000-0000-000000000009","c":"jajan","n":"Bakso","k":0},{"d":"2026-01-05","t":"expense","a":25000,"w":"a0000000-0000-0000-0000-000000000009","c":"Jajan","n":"Bakso","k":1},{"d":"2026-01-06","t":"income","a":90000,"w":"a0000000-0000-0000-0000-000000000009","c":"Gaji","n":""}]') ->> 'masuk', '3');
select pg_temp.sama('impor ulang dilewati', import_transactions('[{"d":"2026-01-05","t":"expense","a":25000,"w":"a0000000-0000-0000-0000-000000000009","c":"jajan","n":"Bakso","k":0}]') ->> 'lewat', '1');
select pg_temp.sama('impor tidak mengubah saldo', pg_temp.saldo('a0000000-0000-0000-0000-000000000009'), 600000::numeric);
select import_transactions('[{"d":"2026-01-07","t":"expense","a":50000,"w":"a0000000-0000-0000-0000-000000000009","c":"Baru","n":"x"}]', false);
select pg_temp.sama('impor yang mengubah saldo', pg_temp.saldo('a0000000-0000-0000-0000-000000000009'), 550000::numeric);
select pg_temp.sama('saldo tetap cocok dengan riwayat', (select count(*) from wallet_check where difference <> 0), 0::bigint);
select pg_temp.sama('kategori baru dari impor', (select count(*) from finance_categories where lower(name) in ('baru', 'jajan')), 2::bigint);
select pg_temp.tolak('struk di folder orang lain', $$select save_receipt((select id from transactions limit 1), '22222222-2222-2222-2222-222222222222/a.jpg')$$, 'Foto tidak dikenal');
select save_receipt((select id from transactions where notes = 'Bakso' limit 1), '11111111-1111-1111-1111-111111111111/a.jpg'); select delete_transaction((select transaction_id from receipts)); select pg_temp.sama('struk ikut terhapus', (select count(*) from receipts), 0::bigint);
select request_payment(:P1, 'year', '11111111-1111-1111-1111-111111111111/b.jpg');
select pg_temp.tolak('pengguna tidak bisa menyetujui sendiri', $$select admin_decide_payment('d2000000-0000-0000-0000-000000000001', true)$$, 'Khusus admin');
select pg_temp.tolak('pengguna tidak bisa menulis bukti langsung', $$update payment_requests set status = 'disetujui'$$, 'permission denied');
select pg_temp.jadi(:B); select pg_temp.sama('B tidak melihat data A', (select count(*) from recurring) + (select count(*) from goals) + (select count(*) from receipts) + (select count(*) from payment_requests), 0::bigint);
select pg_temp.tolak('B tidak bisa mencatat berulang A', $$select record_recurring('d1000000-0000-0000-0000-000000000001', current_date)$$, 'tidak ditemukan');
select pg_temp.tolak('B tidak bisa impor ke rekening A', $$select import_transactions('[{"d":"2026-01-07","t":"expense","a":50000,"w":"a0000000-0000-0000-0000-000000000009","c":"Baru","n":"x"}]')$$, 'Rekening tidak ditemukan');
select pg_temp.jadi('33333333-3333-3333-3333-333333333333'); reset role;
insert into telegram_links (user_id, chat_id) values ('33333333-3333-3333-3333-333333333333', '999777') on conflict do nothing;
select pg_temp.sama('admin diberi tahu bukti masuk', (select count(*) from _due_reminders(now()) where key like 'bukti:%'), 1::bigint); set local role authenticated;
select pg_temp.sama('setujui menambah setahun', admin_decide_payment(:P1, true) > now() + interval '1 year 360 days', true);
select pg_temp.tolak('tidak bisa disetujui dua kali', $$select admin_decide_payment('d2000000-0000-0000-0000-000000000001', true)$$, 'sudah diproses'); reset role;
select pg_temp.sama('pelanggan diberi tahu', (select title from _due_reminders(now()) where key like 'putusan:%'), 'Paket aktif');
-- Tabungan terpisah
set local role authenticated; select pg_temp.jadi(:A);
\set G '\'d3000000-0000-0000-0000-000000000002\''
\set W '\'a0000000-0000-0000-0000-000000000019\''
select create_wallet(:W, 'Rekening nabung', 'bank', 1000000);
insert into goals (id, user_id, name, target) values (:G, :A, 'Umrah', 2000000);
select pg_temp.sama('setor tabungan', goal_move('d4000000-0000-0000-0000-000000000001', :G, :W, 300000), 300000::numeric); select goal_move('d4000000-0000-0000-0000-000000000001', :G, :W, 300000);
select pg_temp.sama('saldo berkurang sekali', pg_temp.saldo(:W), 700000::numeric);
select pg_temp.sama('tabungan bukan pengeluaran', (select count(*) from transactions where wallet_account_id = :W), 0::bigint);
select pg_temp.tolak('setor melebihi saldo', $$select goal_move(gen_random_uuid(), 'd3000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000019', 900000)$$, 'Saldo tidak cukup');
select pg_temp.tolak('jumlah tabungan ditulis langsung', $$update goals set saved = 5$$, 'permission denied'); select pg_temp.tolak('tabungan dihapus langsung', $$delete from goals$$, 'permission denied');
update goals set lock_target = true where id = :G;
select pg_temp.tolak('tabungan terkunci', $$select goal_move(gen_random_uuid(), 'd3000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000019', -1000)$$, 'masih terkunci');
select pg_temp.tolak('tutup tabungan terkunci', $$select delete_goal('d3000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000019')$$, 'masih terkunci');
update goals set lock_target = false, locked_until = current_date + 30 where id = :G;
select pg_temp.tolak('terkunci sampai tanggal', $$select goal_move(gen_random_uuid(), 'd3000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000019', -1000)$$, 'masih terkunci');
update goals set locked_until = null, auto = 'salary', auto_percent = 10 where id = :G; select pg_temp.sama('ambil tabungan', goal_move(gen_random_uuid(), :G, :W, -100000), 200000::numeric);
select save_transaction('d5000000-0000-0000-0000-000000000001', current_date, 'income', 1000000, :W, 'Gaji'); select pg_temp.sama('10 persen gaji masuk tabungan', (select saved from goals where id = :G), 300000::numeric);
select pg_temp.sama('saldo setelah gaji', pg_temp.saldo(:W), 1700000::numeric); select save_transaction('d5000000-0000-0000-0000-000000000003', current_date, 'income', 500000, :W, 'Gaji'); select delete_transaction('d5000000-0000-0000-0000-000000000003'); select pg_temp.sama('hapus gaji membatalkan potongannya', (select saved from goals where id = :G)::text || ' ' || pg_temp.saldo(:W), '300000 1700000'); select save_transaction('d5000000-0000-0000-0000-000000000002', current_date - 60, 'income', 1000000, :W, 'Gaji'); select pg_temp.sama('gaji lama tidak dipotong', (select saved from goals where id = :G), 300000::numeric);
update goals set auto = 'weekly', auto_amount = 50000, auto_next = current_date - 20, auto_wallet = :W where id = :G; select pg_temp.sama('setor otomatis sekali', run_recurring(), 1); select pg_temp.sama('tidak dobel', run_recurring(), 0);
select pg_temp.sama('jadwal maju', (select auto_next > current_date from goals where id = :G), true);
select cancel_goal_move('d4000000-0000-0000-0000-000000000001'); select pg_temp.sama('batal setoran', (select saved from goals where id = :G), 50000::numeric);
select pg_temp.jadi(:B); select pg_temp.tolak('B tidak bisa mengambil tabungan A', $$select goal_move(gen_random_uuid(), 'd3000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000019', -1000)$$, 'tidak ditemukan'); select pg_temp.sama('B tidak melihat riwayat tabungan', (select count(*) from goal_moves), 0::bigint);
select pg_temp.jadi(:A); select delete_goal(:G, :W); select pg_temp.sama('uang kembali saat ditutup', pg_temp.saldo(:W), 3000000::numeric); select pg_temp.sama('saldo dan riwayat tabungan cocok', (select count(*) from wallet_check where difference <> 0), 0::bigint);
-- Rutinitas berjumlah dan libur
insert into routines (id, user_id, name, frequency, target, unit) values ('d6000000-0000-0000-0000-000000000001', :A, 'Murajaah', 'daily', 3, 'halaman');
select routine_step('d6000000-0000-0000-0000-000000000001', current_date, 1); select pg_temp.sama('langkah kedua', routine_step('d6000000-0000-0000-0000-000000000001', current_date, 1), 2); select pg_temp.sama('belum selesai', (select count(*) from routine_logs where routine_id = 'd6000000-0000-0000-0000-000000000001'), 0::bigint);
select routine_step('d6000000-0000-0000-0000-000000000001', current_date, 1); select pg_temp.sama('selesai di langkah ketiga', (select count(*) from routine_logs where routine_id = 'd6000000-0000-0000-0000-000000000001'), 1::bigint); select pg_temp.sama('mundur satu', routine_step('d6000000-0000-0000-0000-000000000001', current_date, -1), 2);
select routine_skip('d6000000-0000-0000-0000-000000000001', current_date, true); select pg_temp.sama('libur tersimpan', (select skipped from routine_progress where routine_id = 'd6000000-0000-0000-0000-000000000001'), true);
insert into routine_logs (routine_id, user_id, log_date) values ('d6000000-0000-0000-0000-000000000001', :A, current_date); select pg_temp.sama('centang menghapus libur', (select count(*) from routine_progress where routine_id = 'd6000000-0000-0000-0000-000000000001'), 0::bigint);
select pg_temp.jadi(:B); select pg_temp.tolak('B tidak bisa menambah rutinitas A', $$select routine_step('d6000000-0000-0000-0000-000000000001', current_date, 1)$$, 'tidak ditemukan'); select pg_temp.tolak('aksi bot tertutup', $$select _bot_aksi('11111111-1111-1111-1111-111111111111', gen_random_uuid(), 'batal', '{}')$$, 'permission denied'); reset role;
-- Pengerasan hasil audit
set local role authenticated; select pg_temp.jadi(:B);
select pg_temp.tolak('tulis saldo langsung', $$update wallet_accounts set balance = 1$$, 'permission denied');
select pg_temp.tolak('tulis transaksi langsung', $$insert into finance_records (user_id, date, type, category, amount) values ('22222222-2222-2222-2222-222222222222', current_date, 'income', 'x', 5)$$, 'permission denied');
select pg_temp.tolak('jatuh tempo tak wajar', $$select save_debt(gen_random_uuid(), 'payable', 'x', 1, 'infinity')$$, 'violates check');
select pg_temp.tolak('tahun budget tak wajar', $$select save_budgets('[]', 1, 2147483647, 'gregorian')$$, 'Periode tidak valid');
select pg_temp.tolak('tugas terlalu panjang', $$insert into todos (user_id, text) values ('22222222-2222-2222-2222-222222222222', repeat('a', 6000))$$, 'violates check');
select pg_temp.tolak('rutinitas terlalu banyak', $$insert into routines (user_id, name, frequency) select '22222222-2222-2222-2222-222222222222', 'x' || g, 'daily' from generate_series(1, 301) g$$, 'mencapai batas');
select pg_temp.tolak('centang rutinitas orang lain', $$insert into routine_logs (routine_id, user_id, log_date) values ('f0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', current_date)$$, 'row-level security');
select pg_temp.tolak('pindah saldo tanpa tujuan', $$select move_balance(gen_random_uuid(), 'a0000000-0000-0000-0000-000000000001', null, 400)$$, 'dua rekening');
reset role; insert into auth.users (id, email) values ('44444444-4444-4444-4444-444444444444', 'uji-ulang@contoh.com'); update profiles set trial_ends_at = now() - interval '1 day' where email = 'uji-ulang@contoh.com'; delete from auth.users where email = 'uji-ulang@contoh.com';
insert into auth.users (id, email) values ('55555555-5555-5555-5555-555555555555', 'Uji-Ulang@contoh.com'); select pg_temp.sama('masa coba tidak berulang', _has_access('55555555-5555-5555-5555-555555555555'), false);
select _delete_user_data(:A); select pg_temp.sama('hapus akun bersih', (select count(*) from transactions where user_id = :A) + (select count(*) from wallet_accounts where user_id = :A), 0::bigint);
rollback;
