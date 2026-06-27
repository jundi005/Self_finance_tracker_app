
import React, { useState } from 'react';
import { supabase } from '../lib/supabaseClient';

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
    <div className="auth-shell-wrapper">
      <style>{`
        .auth-shell-wrapper {
            --bg: #0b1326;
            --ink: #f8f8f8;
            --accent: #d2bbff;
            --ink-faint: rgba(248, 248, 248, 0.1);
            background-color: var(--bg);
            color: var(--ink);
            font-family: 'Inter', sans-serif;
            height: 100vh;
            display: flex;
            flex-direction: column;
            overflow: hidden;
            -webkit-font-smoothing: antialiased;
            background-image: radial-gradient(circle at 2px 2px, var(--ink-faint) 1px, transparent 0);
            background-size: 40px 40px;
        }

        .auth-shell-wrapper ::selection {
            background: var(--accent);
            color: var(--bg);
        }

        .shell {
            display: grid;
            grid-template-columns: 1fr 1fr;
            height: 100%;
            width: 100%;
        }

        /* Branding Side */
        .brand-section {
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            padding: 4vw;
            border-right: 1px solid var(--ink-faint);
        }

        .back-btn {
            font-family: 'Space Mono', monospace;
            font-size: 0.75rem;
            text-transform: uppercase;
            letter-spacing: 0.1em;
            color: var(--ink);
            background: transparent;
            border: 1px solid var(--ink-faint);
            padding: 0.75rem 1.5rem;
            width: fit-content;
            cursor: pointer;
            display: flex;
            align-items: center;
            gap: 10px;
        }
        
        .back-btn:hover {
            background: var(--ink-faint);
        }

        .hero-content {
            max-width: 600px;
        }

        .label {
            font-family: 'Space Mono', monospace;
            font-size: 0.7rem;
            text-transform: uppercase;
            letter-spacing: 0.2em;
            color: #7c49ed;
            margin-bottom: 1.5rem;
            display: block;
        }

        .hero-content h1 {
            font-family: 'Geist', sans-serif;
            font-size: clamp(2.5rem, 5vw, 4.5rem);
            line-height: 1.1;
            letter-spacing: -0.04em;
            margin-bottom: 2rem;
            font-weight: 700;
        }

        .tagline {
            font-size: 1.1rem;
            opacity: 0.6;
            max-width: 400px;
            line-height: 1.6;
        }

        .footer-meta {
            font-family: 'Space Mono', monospace;
            font-size: 0.65rem;
            opacity: 0.4;
            text-transform: uppercase;
            letter-spacing: 0.1em;
        }

        /* Form Side */
        .auth-section {
            background-color: #161634;
            display: flex;
            flex-direction: column;
            justify-content: center;
            padding: 4rem;
            position: relative;
        }

        .auth-container {
            width: 100%;
            max-width: 480px;
            margin: 0 auto;
        }

        .logo-wrap {
            width: 64px;
            height: 64px;
            margin-bottom: 3rem;
            border: 1px solid #221041;
            background-color: #0e0738;
            padding: 8px;
            border-radius: 8px;
        }

        .logo-wrap img {
            width: 100%;
            height: 100%;
            object-fit: cover;
            filter: grayscale(1);
            border-radius: 4px;
        }

        .auth-container h2 {
            font-family: 'Geist', sans-serif;
            font-size: 2rem;
            margin-bottom: 0.5rem;
            line-height: 1.2;
            font-weight: 600;
        }

        .form-desc {
            font-size: 0.9rem;
            opacity: 0.5;
            margin-bottom: 3rem;
        }

        .input-group {
            margin-bottom: 1.5rem;
        }

        .input-group label {
            display: block;
            font-family: 'Space Mono', monospace;
            font-size: 0.65rem;
            text-transform: uppercase;
            letter-spacing: 0.1em;
            margin-bottom: 0.75rem;
            opacity: 0.7;
        }

        .input-group input {
            width: 100%;
            background: transparent;
            border: 1px solid var(--ink-faint);
            padding: 1.25rem;
            color: var(--ink);
            font-family: 'Inter', sans-serif;
            font-size: 0.9rem;
            transition: border-color 0.2s;
            border-radius: 8px;
        }

        .input-group input:focus {
            outline: none;
            border-color: var(--accent);
        }

        .btn-primary {
            width: 100%;
            background: #5615d5;
            color: #ecedf1;
            border: 1px solid #1255ee;
            border-radius: 9px;
            padding: 1.25rem;
            font-weight: 700;
            font-family: 'Space Mono', monospace;
            text-transform: uppercase;
            letter-spacing: 0.05em;
            cursor: pointer;
            margin-top: 1rem;
        }
        
        .btn-primary:disabled {
            opacity: 0.7;
            cursor: not-allowed;
        }

        .secondary-actions {
            margin-top: 2rem;
            text-align: center;
        }

        .btn-link {
            background: none;
            border: none;
            color: var(--ink);
            opacity: 0.5;
            font-size: 0.8rem;
            cursor: pointer;
            text-decoration: underline;
        }

        .btn-link:hover {
            opacity: 1;
        }
        
        .error-message {
            margin-top: 1rem;
            padding: 1rem;
            background: rgba(255, 0, 0, 0.1);
            border: 1px solid rgba(255, 0, 0, 0.2);
            color: #ff6b6b;
            font-size: 0.85rem;
            font-family: 'Space Mono', monospace;
        }

        .success-message {
            margin-top: 1rem;
            padding: 1rem;
            background: rgba(0, 255, 0, 0.1);
            border: 1px solid rgba(0, 255, 0, 0.2);
            color: #51cf66;
            font-size: 0.85rem;
            font-family: 'Space Mono', monospace;
        }

        @media (max-width: 900px) {
            .shell {
                grid-template-columns: 1fr;
            }
            .brand-section {
                display: none;
            }
            .auth-section {
                padding: 2rem;
            }
        }
      `}</style>
      <div className="shell">
        <section className="brand-section">
            {onBack ? (
                <button className="back-btn" onClick={onBack}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
                    Kembali
                </button>
            ) : (
                <div></div>
            )}
            
            <div className="hero-content">
                <span className="label">v 2.0 / SYSTEM</span>
                <h1>Self Finance Tracker</h1>
                <p className="tagline">Your personal growth companion. Manage your daily goals, finance, and business in one systematic environment.</p>
            </div>

            <div className="footer-meta">
                © {new Date().getFullYear()} Self Finance Tracker. [40.7128° N, 74.0060° W]
            </div>
        </section>

        <section className="auth-section">
            <div className="auth-container">
                <div className="logo-wrap">
                    <img src="https://i.ibb.co.com/nqYKsJTY/photo-6120477617308765612-x.jpg" alt="Logo" />
                </div>
                <h2>{isLogin ? 'Selamat Datang' : 'Buat Akun'}</h2>
                <p className="form-desc">
                    {isLogin ? 'Masukkan kredensial Anda untuk melanjutkan' : 'Daftar untuk mulai mengelola keuangan Anda'}
                </p>

                <form onSubmit={handleSubmit}>
                    {!isLogin && (
                        <div className="input-group">
                            <label>Nama Lengkap</label>
                            <input 
                                type="text" 
                                placeholder="John Doe" 
                                value={fullName}
                                onChange={(e) => setFullName(e.target.value)}
                                required={!isLogin} 
                            />
                        </div>
                    )}
                    <div className="input-group">
                        <label>Email Address</label>
                        <input 
                            type="email" 
                            placeholder="name@example.com" 
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required 
                        />
                    </div>
                    <div className="input-group">
                        <label>Security Password</label>
                        <input 
                            type="password" 
                            placeholder="••••••••" 
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required 
                        />
                    </div>
                    <button type="submit" className="btn-primary" disabled={loading}>
                        {loading ? 'Memproses...' : (isLogin ? 'Masuk ke Dashboard' : 'Daftar Sekarang')}
                    </button>
                </form>

                {error && <div className="error-message">{error}</div>}
                {successMsg && <div className="success-message">{successMsg}</div>}

                <div className="secondary-actions">
                    <button 
                        type="button"
                        className="btn-link"
                        onClick={() => {
                            setIsLogin(!isLogin);
                            setError(null);
                            setSuccessMsg(null);
                        }}
                    >
                        {isLogin ? 'Belum punya akun? Daftar sekarang' : 'Sudah punya akun? Masuk di sini'}
                    </button>
                </div>
            </div>
        </section>
      </div>
    </div>
  );
};

export default AuthPage;
