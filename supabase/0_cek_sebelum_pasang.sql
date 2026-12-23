-- HANYA MEMBACA. Jalankan satu per satu di Supabase > SQL Editor sebelum memasang.

-- 1. Tipe kolom id dan user_id. Semua harus "uuid".
select table_name, column_name, data_type
from information_schema.columns
where table_schema = 'public' and column_name in ('id', 'user_id')
order by data_type, table_name;

-- 2. Tabel yang aturan aksesnya (RLS) masih mati. Hasil ideal: kosong.
select tablename from pg_tables where schemaname = 'public' and not rowsecurity;

-- 3. Fungsi lama yang berisiko. 1_pasang.sql akan menghapus exec_sql dan execute_sql.
select proname, prosecdef as berjalan_sebagai_pemilik, pg_get_functiondef(oid)
from pg_proc
where pronamespace = 'public'::regnamespace
  and proname in ('exec_sql', 'execute_sql', 'transfer_balance');

-- 4. Jumlah data, untuk dibandingkan sesudah memasang.
select 'transaksi pribadi' as data, count(*) from finance_records
union all select 'transaksi bisnis', count(*) from business_records
union all select 'rekening', count(*) from wallet_accounts
union all select 'hutang', count(*) from debts
union all select 'tugas', count(*) from todos;
