-- Jalankan HANYA setelah aplikasi baru berjalan stabil, dan data sudah dicadangkan.
-- Menghapus token bot milik pengguna yang tersimpan sebagai teks biasa.
alter table public.profiles drop column if exists telegram_bot_token;
alter table public.profiles drop column if exists telegram_chat_id;
