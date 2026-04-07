
import { createClient } from '@supabase/supabase-js';

// PERHATIAN: Ganti nilai di bawah ini dengan URL dan Kunci Anon Proyek Supabase Anda.
// Anda bisa mendapatkannya dari Dashboard Proyek Supabase Anda di bagian Settings > API.
const supabaseUrl = 'https://nktuilefqcwkuixesfup.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5rdHVpbGVmcWN3a3VpeGVzZnVwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjM0NTA1ODksImV4cCI6MjA3OTAyNjU4OX0.cRy2utvQsYjutwoyi9_tBc_7hxjbp5QG-G-vrRaoJ_Y';

export const supabase = createClient(supabaseUrl, supabaseAnonKey) as any;
