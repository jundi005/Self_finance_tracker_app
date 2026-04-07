
import React, { useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import Card from '../components/Card';

const AuthPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
    } catch (error: any) {
      setError(error.error_description || error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-dark flex flex-col items-center justify-center p-6 relative overflow-hidden">
        {/* Background Elements */}
        <div className="absolute top-[-10%] left-[-10%] w-64 h-64 bg-primary/20 rounded-full blur-[100px] opacity-40 pointer-events-none"></div>
        <div className="absolute bottom-[-10%] right-[-10%] w-64 h-64 bg-primary-dark/20 rounded-full blur-[100px] opacity-40 pointer-events-none"></div>

        <div className="w-full max-w-sm z-10 flex flex-col items-center">
            {/* Logo Section */}
            <div className="mb-8 flex flex-col items-center justify-center">
                <div className="w-24 h-24 bg-dark-card/50 backdrop-blur-sm rounded-2xl flex items-center justify-center shadow-xl border border-slate-700/50 p-4 mb-4 relative group overflow-hidden">
                     <img 
                        src="https://i.ibb.co.com/nqYKsJTY/photo-6120477617308765612-x.jpg" 
                        alt="Logo" 
                        className="w-full h-full object-contain drop-shadow-lg" 
                     />
                </div>
                <h1 className="text-2xl font-bold text-light-text tracking-tight">Self Finance Tracker</h1>
                <p className="text-medium-text text-sm mt-1">Your personal growth companion</p>
            </div>

            <Card className="w-full shadow-2xl border-slate-800/60 bg-dark-card/90 backdrop-blur-xl">
                <div className="mb-6 text-center">
                    <h2 className="text-lg font-semibold text-light-text">Welcome Back</h2>
                </div>

                <form onSubmit={handleLogin} className="space-y-4">
                <div>
                    <label className="block text-xs font-medium text-medium-text mb-1.5 uppercase tracking-wider">Email</label>
                    <input
                        type="email"
                        placeholder="name@example.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                        className="w-full p-3 rounded-xl bg-slate-900/50 border border-slate-700 text-light-text placeholder-slate-600 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all text-sm"
                    />
                </div>
                
                <div>
                    <label className="block text-xs font-medium text-medium-text mb-1.5 uppercase tracking-wider">Password</label>
                    <input
                        type="password"
                        placeholder="••••••••"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        className="w-full p-3 rounded-xl bg-slate-900/50 border border-slate-700 text-light-text placeholder-slate-600 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all text-sm"
                    />
                </div>

                {error && (
                    <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-xs text-center">
                        {error}
                    </div>
                )}

                <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3.5 px-4 bg-gradient-to-r from-primary to-primary-dark hover:from-primary-light hover:to-primary text-white rounded-xl font-bold shadow-lg shadow-primary/25 transition-all disabled:opacity-70 disabled:cursor-not-allowed mt-2 text-sm"
                >
                    {loading ? 'Signing in...' : 'Sign In'}
                </button>
                </form>
            </Card>
            
            <p className="mt-8 text-xs text-slate-600">
                &copy; {new Date().getFullYear()} Self Finance Tracker. All rights reserved.
            </p>
        </div>
    </div>
  );
};

export default AuthPage;
