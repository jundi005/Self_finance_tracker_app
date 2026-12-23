-- Ganti email di bawah dengan email akun Anda di aplikasi, lalu jalankan.
update public.profiles set role = 'admin' where lower(email) = lower('GANTI_DENGAN_EMAIL_ANDA');
-- Admin lain yang tidak Anda kenal tidak boleh ada di daftar ini.
select email, role from public.profiles where role = 'admin';
