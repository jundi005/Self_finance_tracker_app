
import React, { useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import Card from '../components/Card';
import { motion, AnimatePresence } from 'framer-motion';

interface AuthPageProps {
  onBack?: () => void;
}

const AuthPage: React.FC<AuthPageProps> = ({ onBack }) => {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccessMsg(null);

    const attemptAuth = async (retry = false): Promise<void> => {
      try {
        if (isLogin) {
          const { error } = await supabase.auth.signInWithPassword({ email, password });
          if (error) throw error;
        } else {
          const { error } = await supabase.auth.signUp({ 
            email, 
            password,
            options: {
              data: {
                full_name: fullName,
              }
            }
          });
          if (error) throw error;
          setSuccessMsg('Registrasi berhasil! Silakan tunggu persetujuan dari Admin.');
          setIsLogin(true);
          setPassword('');
        }
      } catch (error: any) {
        // Handle stale session / invalid refresh token error
        if (!retry && error.message?.includes('Refresh Token Not Found')) {
            await supabase.auth.signOut().catch(() => {});
            // Clear local storage items related to supabase just in case
            Object.keys(localStorage).forEach(key => {
                if (key.startsWith('sb-') && key.endsWith('-auth-token')) {
                    localStorage.removeItem(key);
                }
            });
            return attemptAuth(true);
        }
        throw error;
      }
    };

    try {
        await attemptAuth();
    } catch (error: any) {
        setError(error.error_description || error.message);
    } finally {
        setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-dark flex flex-col items-center justify-center p-6 relative overflow-hidden">
        {/* Background Elements */}
        <div className="absolute top-[-10%] left-[-10%] w-96 h-96 bg-primary/20 rounded-full blur-[120px] opacity-50 pointer-events-none"></div>
        <div className="absolute bottom-[-10%] right-[-10%] w-96 h-96 bg-emerald-500/10 rounded-full blur-[120px] opacity-50 pointer-events-none"></div>

        {onBack && (
          <button 
            onClick={onBack}
            className="absolute top-6 left-6 flex items-center gap-2 text-medium-text hover:text-light-text transition-colors z-20 bg-dark-card/50 px-4 py-2 rounded-full border border-slate-800 backdrop-blur-md"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
            <span className="text-sm font-medium">Kembali</span>
          </button>
        )}

        <div className="w-full max-w-md z-10 flex flex-col items-center">
            {/* Logo Section */}
            <motion.div 
              initial={{ y: -20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              className="mb-8 flex flex-col items-center justify-center"
            >
                <div className="w-20 h-20 bg-dark-card/80 backdrop-blur-md rounded-2xl flex items-center justify-center shadow-2xl border border-slate-700/50 p-3 mb-5 relative group overflow-hidden">
                     <img 
                        src="https://i.ibb.co.com/nqYKsJTY/photo-6120477617308765612-x.jpg" 
                        alt="Logo" 
                        className="w-full h-full object-contain drop-shadow-lg" 
                     />
                </div>
                <h1 className="text-3xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-white to-slate-400 tracking-tight">Self Finance Tracker</h1>
                <p className="text-medium-text text-sm mt-2 font-medium tracking-wide">Your personal growth companion</p>
            </motion.div>

            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.1 }}
              className="w-full"
            >
              <Card className="w-full shadow-2xl border-slate-700/50 bg-dark-card/80 backdrop-blur-xl p-8 rounded-3xl">
                  <div className="mb-8 text-center">
                      <h2 className="text-2xl font-bold text-light-text">
                        {isLogin ? 'Selamat Datang' : 'Buat Akun Baru'}
                      </h2>
                      <p className="text-sm text-medium-text mt-2">
                        {isLogin ? 'Masukkan kredensial Anda untuk melanjutkan' : 'Daftar untuk mulai mengelola keuangan Anda'}
                      </p>
                  </div>

                  <form onSubmit={handleSubmit} className="space-y-5">
                  <AnimatePresence mode="wait">
                    {!isLogin && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden"
                      >
                        <label className="block text-xs font-bold text-medium-text mb-2 uppercase tracking-wider">Nama Lengkap</label>
                        <input
                            type="text"
                            placeholder="John Doe"
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            required={!isLogin}
                            className="w-full p-3.5 rounded-xl bg-slate-900/50 border border-slate-700 text-light-text placeholder-slate-600 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all text-sm"
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <div>
                      <label className="block text-xs font-bold text-medium-text mb-2 uppercase tracking-wider">Email</label>
                      <input
                          type="email"
                          placeholder="name@example.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          required
                          className="w-full p-3.5 rounded-xl bg-slate-900/50 border border-slate-700 text-light-text placeholder-slate-600 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all text-sm"
                      />
                  </div>
                  
                  <div>
                      <label className="block text-xs font-bold text-medium-text mb-2 uppercase tracking-wider">Password</label>
                      <input
                          type="password"
                          placeholder="••••••••"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          required
                          className="w-full p-3.5 rounded-xl bg-slate-900/50 border border-slate-700 text-light-text placeholder-slate-600 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all text-sm"
                      />
                  </div>

                  {error && (
                      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm text-center font-medium">
                          {error}
                      </motion.div>
                  )}

                  {successMsg && (
                      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-sm text-center font-medium">
                          {successMsg}
                      </motion.div>
                  )}

                  <button
                      type="submit"
                      disabled={loading}
                      className="w-full py-4 px-4 bg-primary hover:bg-primary-dark text-white rounded-xl font-bold shadow-lg shadow-primary/25 transition-all hover:shadow-primary/40 hover:-translate-y-0.5 disabled:opacity-70 disabled:cursor-not-allowed disabled:transform-none mt-4 text-sm"
                  >
                      {loading ? 'Memproses...' : (isLogin ? 'Masuk' : 'Daftar Sekarang')}
                  </button>
                  </form>

                  <div className="mt-6 text-center">
                    <button 
                      onClick={() => {
                        setIsLogin(!isLogin);
                        setError(null);
                        setSuccessMsg(null);
                      }}
                      className="text-sm text-medium-text hover:text-light-text transition-colors"
                    >
                      {isLogin ? 'Belum punya akun? Daftar sekarang' : 'Sudah punya akun? Masuk di sini'}
                    </button>
                  </div>
              </Card>
            </motion.div>
            
            <p className="mt-10 text-xs text-slate-600 font-medium tracking-wide">
                &copy; {new Date().getFullYear()} Self Finance Tracker. All rights reserved.
            </p>
        </div>
    </div>
  );
};

export default AuthPage;
