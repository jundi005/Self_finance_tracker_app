const fs = require('fs');
let code = fs.readFileSync('pages/CreateUser.tsx', 'utf-8');

// Update Interface
code = code.replace(
  /interface Profile \{[\s\S]*?\}/,
  `interface Profile {
    id: string;
    email: string;
    full_name: string;
    role: string;
    status: string;
    trial_ends_at: string;
    premium_ends_at: string;
    created_at: string;
}`
);

// Update getStatus
code = code.replace(
  /const getStatus = \(profile: Profile\) => \{[\s\S]*?\};/,
  `const getStatus = (profile: Profile) => {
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
  };`
);

// Update sqlCode
const newSql = `\`-- 1. Buat tabel profiles (Hapus yang lama jika ada)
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
  \``;

code = code.replace(/const sqlCode = `[\s\S]*?`;/, `const sqlCode = ${newSql};`);

fs.writeFileSync('pages/CreateUser.tsx', code);
console.log("Updated CreateUser schema/getStatus/sqlCode");
