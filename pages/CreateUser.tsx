
import React, { useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import Card from '../components/Card';
import { UploadIcon, UserPlusIcon } from '../components/icons/Icons';

const CreateUser: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{type: 'success'|'error', text: string} | null>(null);
  const [showPolicyHelp, setShowPolicyHelp] = useState(false);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
        const file = e.target.files[0];
        if (file.size > 2 * 1024 * 1024) {
            alert("Ukuran file maksimal 2MB");
            return;
        }
        setAvatarFile(file);
        setAvatarPreview(URL.createObjectURL(file));
        setShowPolicyHelp(false);
        setMessage(null);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage(null);
    setShowPolicyHelp(false);

    try {
        let uploadedAvatarUrl = '';

        // 1. Upload Image if exists
        if (avatarFile) {
            // Sanitize filename: remove spaces and special chars
            const fileExt = avatarFile.name.split('.').pop();
            const sanitizedFileName = avatarFile.name.replace(/[^a-zA-Z0-9]/g, '_');
            const filePath = `public/${Date.now()}_${sanitizedFileName}.${fileExt}`;

            const { error: uploadError } = await supabase.storage
                .from('avatars')
                .upload(filePath, avatarFile, {
                    cacheControl: '3600',
                    upsert: false
                });

            if (uploadError) {
                // Check for RLS error
                if (uploadError.message.includes('row-level security') || uploadError.message.includes('unauthorized')) {
                     setShowPolicyHelp(true);
                     throw new Error("Izin Upload Ditolak (RLS Policy). Lihat panduan di bawah untuk memperbaikinya.");
                }
                throw new Error(`Gagal upload foto: ${uploadError.message}`);
            }

            const { data } = supabase.storage.from('avatars').getPublicUrl(filePath);
            uploadedAvatarUrl = data.publicUrl;
        }

        // 2. Sign Up User
        // Warning: This will log the current admin out and log the new user in!
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              full_name: fullName,
              avatar_url: uploadedAvatarUrl,
            },
          },
        });

        if (error) throw error;

        setMessage({
            type: 'success', 
            text: 'User berhasil dibuat! Sistem akan otomatis logout dan masuk sebagai user baru sebentar lagi.'
        });
        
        // Clear form
        setEmail('');
        setPassword('');
        setFullName('');
        setAvatarFile(null);
        setAvatarPreview(null);

    } catch (error: any) {
      setMessage({type: 'error', text: error.message || "Terjadi kesalahan"});
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 pb-10">
        <h1 className="text-3xl font-bold text-light-text">Registrasi User Baru</h1>
        
        <div className="bg-yellow-900/30 border border-yellow-700 p-4 rounded-lg text-yellow-200 text-sm mb-4">
            <p><strong>Perhatian:</strong> Setelah klik "Buat User", sesi Admin Anda akan berakhir dan aplikasi akan otomatis login sebagai user baru yang dibuat.</p>
        </div>

        <Card className="max-w-2xl mx-auto">
            <form onSubmit={handleCreateUser} className="space-y-4">
                
                {/* Photo Upload Section */}
                <div className="flex flex-col items-center mb-6">
                    <div className="w-24 h-24 rounded-full bg-dark-accent border-2 border-slate-600 mb-3 overflow-hidden flex items-center justify-center relative group">
                        {avatarPreview ? (
                            <img src={avatarPreview} alt="Preview" className="w-full h-full object-cover" />
                        ) : (
                            <UserPlusIcon />
                        )}
                    </div>
                    <label className="cursor-pointer bg-slate-700 hover:bg-slate-600 text-light-text px-4 py-2 rounded-full text-sm flex items-center gap-2 transition-colors">
                        <UploadIcon />
                        {avatarFile ? 'Ganti Foto' : 'Pilih Foto Profil'}
                        <input 
                            type="file" 
                            accept="image/*" 
                            onChange={handleImageChange} 
                            className="hidden"
                        />
                    </label>
                    <p className="text-xs text-medium-text mt-2">Maks. 2MB (Optional)</p>
                </div>

                <div>
                    <label className="block text-sm text-medium-text mb-1">Nama Lengkap</label>
                    <input
                        type="text"
                        placeholder="Nama User"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        required
                        className="w-full p-3 rounded bg-dark-accent text-light-text focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                </div>

                <div>
                    <label className="block text-sm text-medium-text mb-1">Email</label>
                    <input
                        type="email"
                        placeholder="user@email.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                        className="w-full p-3 rounded bg-dark-accent text-light-text focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                </div>
            
                <div>
                    <label className="block text-sm text-medium-text mb-1">Password</label>
                    <input
                        type="password"
                        placeholder="******"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        className="w-full p-3 rounded bg-dark-accent text-light-text focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                </div>

                {/* Error / Success Messages */}
                {message && (
                    <div className={`p-3 rounded text-sm border ${message.type === 'success' ? 'bg-green-500/20 border-green-500/50 text-green-400' : 'bg-red-500/20 border-red-500/50 text-red-400'}`}>
                        {message.text}
                    </div>
                )}

                {/* Storage Policy Help Guide */}
                {showPolicyHelp && (
                    <div className="bg-slate-800 p-4 rounded-lg border border-slate-600 text-sm text-light-text mt-4">
                        <h3 className="font-bold text-yellow-400 mb-2">Cara Memperbaiki Error Izin Upload:</h3>
                        <ol className="list-decimal list-inside space-y-2 text-medium-text">
                            <li>Buka <strong>Supabase Dashboard</strong> &gt; <strong>Storage</strong>.</li>
                            <li>Pilih bucket <strong>avatars</strong>.</li>
                            <li>Klik tab <strong>Configuration</strong> &gt; <strong>Policies</strong>.</li>
                            <li>Pada bagian "Policies under avatars", klik <strong>New Policy</strong>.</li>
                            <li>Pilih <strong>"Get started quickly"</strong> &gt; pilih opsi pertama <em>"Give users access to their own top level folder"</em> (atau opsi Insert lain yang sesuai).</li>
                            <li>Atau, pilih <strong>"For full customization"</strong> dan buat policy:
                                <ul className="list-disc list-inside ml-4 mt-1 text-slate-400">
                                    <li>Name: <code>Allow Uploads</code></li>
                                    <li>Allowed Operations: Centang <strong>INSERT</strong></li>
                                    <li>Target roles: Centang <strong>Authenticated</strong></li>
                                    <li>Klik <strong>Save Policy</strong></li>
                                </ul>
                            </li>
                        </ol>
                    </div>
                )}

                <button
                    type="submit"
                    disabled={loading}
                    className="w-full p-3 bg-primary hover:bg-primary-dark rounded-lg font-bold transition-colors disabled:bg-primary-light disabled:cursor-not-allowed mt-6 flex justify-center items-center gap-2"
                >
                    <UserPlusIcon />
                    {loading ? 'Membuat User...' : 'Buat User'}
                </button>
            </form>
        </Card>
    </div>
  );
};

export default CreateUser;
