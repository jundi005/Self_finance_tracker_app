const fs = require('fs');

const code = `import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import Card from '../components/Card';

interface Profile {
    id: string;
    email: string;
    full_name: string;
    role: string;
    status: string;
    trial_ends_at: string;
    premium_ends_at: string;
    created_at: string;
}

const CreateUser: React.FC = () => {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [needsSql, setNeedsSql] = useState(false);

  const getStatus = (profile: Profile) => {
      if (profile.role === 'admin') return { text: 'Admin', color: 'bg-purple-500/20 text-purple-400' };
      if (profile.status === 'premium') {
          if (profile.premium_ends_at) {
              const ends = new Date(profile.premium_ends_at);
              const now = new Date();
              if (now > ends) return { text: 'Premium Habis', color: 'bg-orange-500/20 text-orange-400' };
              const diffDays = Math.ceil((ends.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
              return { text: \`Premium (\${diffDays} hari lagi)\`, color: 'bg-emerald-500/20 text-emerald-400' };
          }
          return { text: 'Premium', color: 'bg-emerald-500/20 text-emerald-400' };
      }
      
      if (profile.status === 'trial') {
          const ends = new Date(profile.trial_ends_at);
          const now = new Date();
          if (now > ends) return { text: 'Trial Habis', color: 'bg-red-500/20 text-red-400' };
          const diffDays = Math.ceil((ends.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
          return { text: \`Trial (\${diffDays} hari)\`, color: 'bg-blue-500/20 text-blue-400' };
      }
      
      return { text: 'Expired', color: 'bg-red-500/20 text-red-400' };
  };

  const fetchProfiles = async () => {
      setLoading(true);
      setError(null);
      try {
          const { data, error } = await supabase.from('profiles').select('*').order('created_at', { ascending: false });
          if (error) {
              if (error.message.includes('relation "public.profiles" does not exist')) {
                  setNeedsSql(true);
              } else {
                  setError(error.message);
              }
          } else {
              setProfiles(data || []);
          }
      } catch (e: any) {
          setError(e.message);
      } finally {
          setLoading(false);
      }
  };

  useEffect(() => {
      fetchProfiles();
  }, []);

  const handleActivatePremium = async (id: string, currentStatus: string) => {
      try {
          const newStatus = currentStatus === 'premium' ? 'trial' : 'premium';
          const updateData: any = { status: newStatus };
          
          if (newStatus === 'premium') {
              const d = new Date();
              d.setDate(d.getDate() + 30);
              updateData.premium_ends_at = d.toISOString();
          } else {
              updateData.premium_ends_at = null;
          }
          
          const { error } = await supabase.from('profiles').update(updateData).eq('id', id);
          if (error) throw error;
          
          setProfiles(profiles.map(p => {
              if (p.id === id) {
                  return { ...p, status: newStatus, premium_ends_at: updateData.premium_ends_at };
              }
              return p;
          }));
      } catch (e: any) {
          alert('Gagal mengubah status: ' + e.message);
      }
  };

  const sqlCode = \`-- 1. Buat tabel profiles (Hapus yang lama jika ada)
DROP TABLE IF EXISTS profiles CASCADE;

CREATE TABLE profiles (
    id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
    email TEXT,
    full_name TEXT,
    role TEXT DEFAULT 'user',
    status TEXT DEFAULT 'trial',
    trial_ends_at TIMESTAMP WITH TIME ZONE,
    premium_ends_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. Aktifkan RLS
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

-- 3. Buat Policies
CREATE POLICY "Users can read own profile" ON profiles
    FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Admin can read all profiles" ON profiles
    FOR SELECT USING (auth.jwt() ->> 'email' = 'assuddy005@gmail.com');

CREATE POLICY "Admin can update profiles" ON profiles
    FOR UPDATE USING (auth.jwt() ->> 'email' = 'assuddy005@gmail.com');

-- 4. Buat Trigger untuk otomatis insert saat user mendaftar
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role, status, trial_ends_at)
  VALUES (
    new.id, 
    new.email, 
    new.raw_user_meta_data->>'full_name',
    CASE WHEN new.email = 'assuddy005@gmail.com' THEN 'admin' ELSE 'user' END,
    CASE WHEN new.email = 'assuddy005@gmail.com' THEN 'premium' ELSE 'trial' END,
    NOW() + INTERVAL '30 days'
  );
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();
\`;

  if (needsSql) {
      return (
          <div className="space-y-6 pb-10">
              <h1 className="text-3xl font-bold text-light-text">Manajemen Pengguna</h1>
              <Card className="border-yellow-500/50 bg-yellow-500/10">
                  <h2 className="text-xl font-bold text-yellow-500 mb-4">Tabel Profiles Belum Dibuat</h2>
                  <p className="text-medium-text mb-4">
                      Untuk menggunakan fitur persetujuan pengguna, Anda perlu menjalankan kode SQL berikut di menu <strong>SQL Editor</strong> pada dashboard Supabase Anda.
                  </p>
                  <div className="bg-slate-900 p-4 rounded-lg overflow-x-auto">
                      <pre className="text-sm text-emerald-400"><code>{sqlCode}</code></pre>
                  </div>
                  <button 
                      onClick={fetchProfiles}
                      className="mt-6 px-4 py-2 bg-primary hover:bg-primary-dark text-white rounded-lg font-bold transition-colors"
                  >
                      Saya Sudah Menjalankan SQL
                  </button>
              </Card>
          </div>
      );
  }

  return (
    <div className="space-y-6 pb-10">
        <div className="flex justify-between items-center">
            <h1 className="text-3xl font-bold text-light-text">Manajemen Pengguna</h1>
            <button onClick={fetchProfiles} className="p-2 bg-slate-700 hover:bg-slate-600 rounded-lg text-light-text transition-colors">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"></path></svg>
            </button>
        </div>
        
        <Card className="overflow-hidden p-0">
            {loading ? (
                <div className="p-8 text-center text-medium-text">Memuat data pengguna...</div>
            ) : error ? (
                <div className="p-8 text-center text-red-400">{error}</div>
            ) : profiles.length === 0 ? (
                <div className="p-8 text-center text-medium-text">Belum ada pengguna yang mendaftar.</div>
            ) : (
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-slate-800 border-b border-slate-700">
                                <th className="p-4 text-sm font-semibold text-light-text">Nama Lengkap</th>
                                <th className="p-4 text-sm font-semibold text-light-text">Email</th>
                                <th className="p-4 text-sm font-semibold text-light-text">Tanggal Daftar</th>
                                <th className="p-4 text-sm font-semibold text-light-text">Status</th>
                                <th className="p-4 text-sm font-semibold text-light-text text-right">Aksi</th>
                            </tr>
                        </thead>
                        <tbody>
                            {profiles.map((profile, index) => (
                                <tr key={profile.id} className={\`border-b border-slate-700/50 \${index % 2 === 0 ? 'bg-slate-800/30' : 'bg-transparent'}\`}>
                                    <td className="p-4 text-sm text-light-text font-medium">{profile.full_name || '-'}</td>
                                    <td className="p-4 text-sm text-medium-text">{profile.email}</td>
                                    <td className="p-4 text-sm text-medium-text">{new Date(profile.created_at).toLocaleDateString('id-ID')}</td>
                                    <td className="p-4 text-sm">
                                        <span className={\`px-2.5 py-1 rounded-full text-xs font-bold whitespace-nowrap \${getStatus(profile).color}\`}>
                                            {getStatus(profile).text}
                                        </span>
                                    </td>
                                    <td className="p-4 text-sm text-right">
                                        {profile.email !== 'assuddy005@gmail.com' && (
                                            <button
                                                onClick={() => handleActivatePremium(profile.id, profile.status)}
                                                className={\`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap \${profile.status === 'premium' ? 'bg-red-500/20 text-red-400 hover:bg-red-500/30' : 'bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30'}\`}
                                            >
                                                {profile.status === 'premium' ? 'Cabut Premium' : 'Aktivasi Premium'}
                                            </button>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </Card>
    </div>
  );
};

export default CreateUser;
`;

fs.writeFileSync('pages/CreateUser.tsx', code);
