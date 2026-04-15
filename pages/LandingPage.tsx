import React from 'react';
import { motion } from 'framer-motion';

interface LandingPageProps {
  onLoginClick: () => void;
}

const LandingPage: React.FC<LandingPageProps> = ({ onLoginClick }) => {
  return (
    <div className="min-h-screen bg-dark text-light-text font-sans selection:bg-primary/30">
      {/* Navbar */}
      <nav className="fixed top-0 left-0 right-0 z-50 bg-dark/80 backdrop-blur-md border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-dark-card rounded-lg flex items-center justify-center border border-slate-700 overflow-hidden">
              <img 
                src="https://i.ibb.co.com/nqYKsJTY/photo-6120477617308765612-x.jpg" 
                alt="Logo" 
                className="w-full h-full object-contain" 
              />
            </div>
            <span className="font-bold text-lg tracking-tight hidden sm:block">Self Finance Tracker</span>
          </div>
          <div className="flex items-center gap-4">
            <button 
              onClick={onLoginClick}
              className="text-sm font-medium text-medium-text hover:text-light-text transition-colors"
            >
              Masuk
            </button>
            <button 
              onClick={onLoginClick}
              className="text-sm font-bold bg-primary hover:bg-primary-dark text-white px-4 py-2 rounded-lg transition-colors shadow-lg shadow-primary/20"
            >
              Mulai Gratis
            </button>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="pt-32 pb-20 px-6 relative overflow-hidden">
        {/* Background Glow */}
        <div className="absolute top-20 left-1/2 -translate-x-1/2 w-[600px] h-[400px] bg-primary/20 rounded-full blur-[120px] opacity-50 pointer-events-none"></div>
        
        <div className="max-w-4xl mx-auto text-center relative z-10">
          <motion.h1 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="text-4xl md:text-6xl font-extrabold tracking-tight mb-6 leading-tight"
          >
            Satu Aplikasi untuk Mengatur <br className="hidden md:block" />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary-light to-primary">Uang, Waktu, dan Hidup Anda.</span>
          </motion.h1>
          
          <motion.p 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="text-lg md:text-xl text-medium-text mb-10 max-w-2xl mx-auto leading-relaxed"
          >
            Tinggalkan kebiasaan menggunakan 5 aplikasi berbeda. Lacak keuangan pribadi, kelola bisnis, bangun kebiasaan, dan catat ide brilian Anda dalam satu dashboard yang aman dan cepat.
          </motion.p>
          
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.2 }}
            className="flex flex-col sm:flex-row items-center justify-center gap-4"
          >
            <button 
              onClick={onLoginClick}
              className="w-full sm:w-auto px-8 py-4 bg-primary hover:bg-primary-dark text-white rounded-xl font-bold text-lg transition-all shadow-xl shadow-primary/25 hover:shadow-primary/40 hover:-translate-y-1"
            >
              Coba Sekarang - Gratis
            </button>
            <a 
              href="#features"
              className="w-full sm:w-auto px-8 py-4 bg-dark-card hover:bg-slate-800 border border-slate-700 text-light-text rounded-xl font-bold text-lg transition-all"
            >
              Lihat Fitur
            </a>
          </motion.div>
        </div>
      </section>

      {/* The Problem */}
      <section className="py-20 px-6 bg-dark-accent/30 border-y border-slate-800/50">
        <div className="max-w-3xl mx-auto text-center">
          <h2 className="text-2xl md:text-3xl font-bold mb-4">Masih mencatat pengeluaran di Excel, to-do list di kertas, dan ide di WhatsApp?</h2>
          <p className="text-medium-text text-lg">Saatnya beralih ke sistem yang terintegrasi. Semua yang Anda butuhkan untuk produktif dan melek finansial ada di sini.</p>
        </div>
      </section>

      {/* Core Features (Bento Grid) */}
      <section id="features" className="py-24 px-6 max-w-6xl mx-auto">
        <div className="text-center mb-16">
          <h2 className="text-3xl md:text-4xl font-bold mb-4">Fitur Lengkap dalam Satu Tempat</h2>
          <p className="text-medium-text">Didesain untuk efisiensi maksimal tanpa mengorbankan estetika.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 auto-rows-[minmax(200px,auto)]">
          {/* Feature 1: Finance (Large) */}
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="md:col-span-2 md:row-span-2 bg-dark-card border border-slate-700 rounded-3xl p-8 flex flex-col justify-between relative overflow-hidden group"
          >
            <div className="absolute top-0 right-0 w-64 h-64 bg-emerald-500/10 rounded-full blur-[80px] group-hover:bg-emerald-500/20 transition-colors"></div>
            <div className="relative z-10">
              <div className="w-12 h-12 bg-emerald-500/20 text-emerald-400 rounded-xl flex items-center justify-center mb-6">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
              </div>
              <h3 className="text-2xl font-bold mb-3">Smart Finance & Business</h3>
              <p className="text-medium-text max-w-md">Pisahkan uang pribadi dan bisnis tanpa pusing. Pantau arus kas secara real-time dengan grafik interaktif dan laporan detail.</p>
            </div>
            {/* Fake UI Mockup */}
            <div className="mt-8 bg-slate-900/50 border border-slate-700 rounded-xl p-4 relative z-10">
              <div className="flex justify-between items-end mb-4">
                <div>
                  <div className="text-xs text-medium-text mb-1">Total Saldo</div>
                  <div className="text-xl font-bold text-emerald-400">Rp 15.450.000</div>
                </div>
                <div className="flex gap-1 items-end h-10">
                  <div className="w-2 h-4 bg-slate-700 rounded-t-sm"></div>
                  <div className="w-2 h-6 bg-slate-700 rounded-t-sm"></div>
                  <div className="w-2 h-5 bg-slate-700 rounded-t-sm"></div>
                  <div className="w-2 h-8 bg-emerald-500 rounded-t-sm"></div>
                  <div className="w-2 h-10 bg-emerald-500 rounded-t-sm"></div>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Feature 2: Productivity (Medium) */}
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.1 }}
            className="bg-dark-card border border-slate-700 rounded-3xl p-8 relative overflow-hidden group"
          >
            <div className="absolute top-0 right-0 w-32 h-32 bg-primary/10 rounded-full blur-[60px] group-hover:bg-primary/20 transition-colors"></div>
            <div className="relative z-10">
              <div className="w-12 h-12 bg-primary/20 text-primary-light rounded-xl flex items-center justify-center mb-6">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"></path></svg>
              </div>
              <h3 className="text-xl font-bold mb-3">Productivity Hub</h3>
              <p className="text-medium-text text-sm">Daily checklist, weekly tracker, dan to-do list dengan sistem agenda. Lacak progress Anda setiap hari.</p>
            </div>
          </motion.div>

          {/* Feature 3: Ideas & Debt (Medium) */}
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.2 }}
            className="bg-dark-card border border-slate-700 rounded-3xl p-8 relative overflow-hidden group"
          >
            <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/10 rounded-full blur-[60px] group-hover:bg-amber-500/20 transition-colors"></div>
            <div className="relative z-10">
              <div className="w-12 h-12 bg-amber-500/20 text-amber-400 rounded-xl flex items-center justify-center mb-6">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"></path></svg>
              </div>
              <h3 className="text-xl font-bold mb-3">Idea & Debt Tracker</h3>
              <p className="text-medium-text text-sm">Jangan biarkan ide brilian hilang dan hutang/piutang terlupakan. Catat semuanya dengan rapi.</p>
            </div>
          </motion.div>

          {/* Feature 4: Multi-Wallet (Small, spans 3 cols on mobile, 1 on desktop) */}
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.3 }}
            className="md:col-span-3 bg-gradient-to-r from-slate-800 to-dark-card border border-slate-700 rounded-3xl p-8 flex flex-col md:flex-row items-center justify-between gap-6"
          >
            <div>
              <h3 className="text-xl font-bold mb-2">Multi-Wallet Management</h3>
              <p className="text-medium-text">Kelola BCA, Mandiri, Gopay, OVO, dan Uang Tunai dalam satu tempat. Transfer antar dompet dengan mudah.</p>
            </div>
            <div className="flex gap-3">
              <div className="w-12 h-12 rounded-full bg-blue-500/20 border border-blue-500/30 flex items-center justify-center text-blue-400 font-bold text-xs">BCA</div>
              <div className="w-12 h-12 rounded-full bg-green-500/20 border border-green-500/30 flex items-center justify-center text-green-400 font-bold text-xs">GPY</div>
              <div className="w-12 h-12 rounded-full bg-purple-500/20 border border-purple-500/30 flex items-center justify-center text-purple-400 font-bold text-xs">OVO</div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Security Section */}
      <section className="py-24 px-6 bg-dark-accent/30 border-y border-slate-800/50">
        <div className="max-w-4xl mx-auto text-center">
          <h2 className="text-3xl md:text-4xl font-bold mb-12">Privasi Anda adalah Prioritas</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="flex flex-col items-center">
              <div className="w-16 h-16 bg-slate-800 rounded-2xl flex items-center justify-center mb-4 text-primary">
                <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 15a4 4 0 004 4h9a5 5 0 10-.1-9.999 5.002 5.002 0 10-9.78 2.096A4.001 4.001 0 003 15z"></path></svg>
              </div>
              <h4 className="font-bold text-lg mb-2">Enkripsi Cloud</h4>
              <p className="text-medium-text text-sm">Data tersimpan aman di database cloud dengan standar keamanan tinggi.</p>
            </div>
            <div className="flex flex-col items-center">
              <div className="w-16 h-16 bg-slate-800 rounded-2xl flex items-center justify-center mb-4 text-primary">
                <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"></path></svg>
              </div>
              <h4 className="font-bold text-lg mb-2">App Lock</h4>
              <p className="text-medium-text text-sm">Kunci aplikasi dengan PIN 6-digit untuk mencegah akses tidak sah.</p>
            </div>
            <div className="flex flex-col items-center">
              <div className="w-16 h-16 bg-slate-800 rounded-2xl flex items-center justify-center mb-4 text-primary">
                <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0m-5 8a2 2 0 100-4 2 2 0 000 4zm0 0c1.306 0 2.417.835 2.83 2M9 14a3.001 3.001 0 00-2.83 2M15 11h3m-3 4h2"></path></svg>
              </div>
              <h4 className="font-bold text-lg mb-2">Biometrik</h4>
              <p className="text-medium-text text-sm">Dukungan Face ID & Fingerprint untuk akses instan dan aman.</p>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-24 px-6 relative overflow-hidden">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[400px] bg-primary/10 rounded-full blur-[120px] pointer-events-none"></div>
        <div className="max-w-3xl mx-auto text-center relative z-10">
          <h2 className="text-4xl md:text-5xl font-bold mb-6">Siap Mengambil Kendali Penuh Atas Hidup Anda?</h2>
          <p className="text-xl text-medium-text mb-10">Bergabunglah sekarang dan rasakan tenangnya memiliki hidup yang terorganisir.</p>
          <button 
            onClick={onLoginClick}
            className="px-10 py-5 bg-primary hover:bg-primary-dark text-white rounded-xl font-bold text-xl transition-all shadow-xl shadow-primary/25 hover:shadow-primary/40 hover:-translate-y-1"
          >
            Daftar Sekarang
          </button>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-8 px-6 border-t border-slate-800 text-center">
        <div className="flex items-center justify-center gap-2 mb-4">
          <div className="w-6 h-6 bg-dark-card rounded flex items-center justify-center border border-slate-700 overflow-hidden">
            <img 
              src="https://i.ibb.co.com/nqYKsJTY/photo-6120477617308765612-x.jpg" 
              alt="Logo" 
              className="w-full h-full object-contain" 
            />
          </div>
          <span className="font-bold">Self Finance Tracker</span>
        </div>
        <p className="text-sm text-slate-500">
          &copy; {new Date().getFullYear()} Self Finance Tracker. All rights reserved.
        </p>
      </footer>
    </div>
  );
};

export default LandingPage;
