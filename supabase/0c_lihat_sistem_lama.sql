-- HANYA MEMBACA. Tidak mengubah apa pun.
-- Menampilkan pemicu otomatis dan fungsi lama yang ikut mengatur saldo, supaya bisa dirapikan dengan aman.
-- Jalankan di Supabase > SQL Editor, lalu kirim seluruh hasilnya. Token dan kunci rahasia disamarkan.
with pemicu as (
  select t.tgrelid::regclass::text as tabel, t.tgname::text as nama, t.tgenabled::text as nyala, t.tgfoid, pg_get_triggerdef(t.oid) as isi
  from pg_trigger t join pg_class c on c.oid = t.tgrelid
  where not t.tgisinternal and c.relnamespace = 'public'::regnamespace
), fungsi as (
  select p.oid, p.oid::regprocedure::text as nama, pg_get_functiondef(p.oid) as isi
  from pg_proc p
  where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
    and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
    and (p.oid in (select tgfoid from pemicu) or p.proname = '_signed_amount'
      or (p.prosrc ~* 'wallet_accounts|_signed_amount' and p.oid::regprocedure::text not in (
        '_wallet_add(uuid,uuid,numeric)', '_delete_user_data(uuid)', 'create_wallet(uuid,text,text,numeric)', 'set_wallet_balance(uuid,numeric)',
        'move_balance(uuid,uuid,uuid,numeric,date,text)'))
      or (p.proname in ('_save_transaction','save_transaction','_delete_transaction','delete_transaction','create_wallet','set_wallet_balance','move_balance','delete_transfer',
          'save_debt','pay_debt','delete_debt_payment','delete_debt','rename_category','rename_business','save_budgets','save_profile')
        and (select count(*) from pg_proc q where q.pronamespace = p.pronamespace and q.proname = p.proname) > 1))
), semua as (
  select 1 as urut, 'pemicu' as jenis, tabel || ' / ' || nama || case when nyala = 'D' then ' (mati)' else '' end as nama, isi from pemicu
  union all select 2, 'fungsi', nama, isi from fungsi
  union all select 3, 'kolom', table_name || '.' || column_name, udt_name from information_schema.columns
    where table_schema = 'public' and column_name in ('type', 'amount', 'balance', 'remaining_amount') and table_name in ('finance_records','business_records','wallet_accounts','debts','debt_payments','wallet_transfers')
)
select jenis, nama, regexp_replace(regexp_replace(isi, 'eyJ[A-Za-z0-9_.=-]{20,}', '[disamarkan]', 'g'), '[0-9]{8,}:[A-Za-z0-9_-]{30,}', '[disamarkan]', 'g') as isi
from semua order by urut, nama;
