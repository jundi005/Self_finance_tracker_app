import React from 'react';
import { 
  ArrowRight, 
  Wallet, 
  Send, 
  CheckCircle2, 
  Lightbulb, 
  Shield, 
  Cloud, 
  Lock, 
  Fingerprint, 
  Link as LinkIcon, 
  FileEdit, 
  LineChart, 
  Star,
  Activity,
  Database
} from 'lucide-react';

interface LandingPageProps {
  onLoginClick: () => void;
}

const LandingPage: React.FC<LandingPageProps> = ({ onLoginClick }) => {
  return (
    <div className="min-h-screen bg-[#0b1326] text-[#dae2fd] font-sans antialiased selection:bg-primary/30 selection:text-white dark">
      {/* TopNavBar */}
      <nav className="bg-[#0b1326]/80 backdrop-blur-md sticky top-0 z-50 border-b border-white/5">
        <div className="flex justify-between items-center w-full px-4 md:px-8 max-w-7xl mx-auto h-20">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-primary/20 p-1 rounded-xl flex items-center justify-center border border-primary/30">
               <Database className="w-6 h-6 text-primary-light" />
            </div>
            <span className="text-xl font-bold tracking-tight text-white">SelfTracker</span>
          </div>
          <div className="hidden md:flex items-center gap-8 text-sm font-medium">
            <a className="text-slate-400 hover:text-primary-light transition-colors duration-200" href="#features">Features</a>
            <a className="text-slate-400 hover:text-primary-light transition-colors duration-200" href="#pricing">Pricing</a>
            <a className="text-slate-400 hover:text-primary-light transition-colors duration-200" href="#faq">FAQ</a>
          </div>
          <div className="flex items-center gap-4">
            <button onClick={onLoginClick} className="hidden md:block text-slate-400 hover:text-white transition-colors duration-200 text-sm font-medium">
              Login
            </button>
            <button onClick={onLoginClick} className="bg-primary text-white px-5 py-2.5 rounded-full text-sm font-semibold hover:bg-primary-dark transition-all shadow-lg shadow-primary/25">
              Get Started
            </button>
          </div>
        </div>
      </nav>
      
      <main>
        {/* Hero Section */}
        <section className="relative pt-20 pb-24 md:pt-32 md:pb-32 overflow-hidden">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-3xl h-[400px] bg-primary/20 blur-[120px] rounded-full pointer-events-none"></div>
          
          <div className="max-w-7xl mx-auto px-4 md:px-8 text-center relative z-10">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-primary/30 bg-primary/10 mb-8 backdrop-blur-sm">
              <span className="w-2 h-2 rounded-full bg-primary-light animate-pulse"></span>
              <span className="text-xs md:text-sm font-medium text-primary-light tracking-wide">Baru: Integrasi Two-Way Telegram Bot</span>
            </div>
            
            <h1 className="text-4xl md:text-6xl lg:text-7xl font-extrabold tracking-tight mb-6 max-w-4xl mx-auto leading-tight text-white">
              Satu Dashboard untuk <br className="hidden md:block" />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary-light to-secondary">Kekayaan & Produktivitas</span>
            </h1>
            
            <p className="text-base md:text-lg text-slate-400 max-w-2xl mx-auto mb-10 leading-relaxed">
              Berhenti menggunakan banyak aplikasi berbeda. Lacak arus kas, bangun kebiasaan super, catat ide, dan kelola hutang di satu tempat — aman, cepat, dan terhubung dengan Telegram.
            </p>
            
            <div className="flex flex-col items-center justify-center gap-4 mb-16 md:mb-24">
              <div className="flex flex-col sm:flex-row items-center justify-center gap-4 w-full px-4 sm:px-0">
                <button onClick={onLoginClick} className="w-full sm:w-auto px-8 py-3.5 rounded-xl font-bold text-white bg-primary hover:bg-primary-dark transition-all shadow-lg shadow-primary/25 flex items-center justify-center gap-2">
                  Coba Gratis Sekarang
                  <ArrowRight className="w-4 h-4" />
                </button>
                <a href="#features" className="w-full sm:w-auto px-8 py-3.5 rounded-xl font-bold text-slate-300 bg-slate-800/50 hover:bg-slate-800 border border-slate-700 hover:border-slate-600 transition-all flex items-center justify-center gap-2">
                  Lihat Fitur Utama
                </a>
              </div>
              <p className="text-slate-500 text-xs font-medium">Gratis untuk 1 bulan pertama, tanpa kartu kredit.</p>
            </div>
            
            {/* Dashboard Mockup */}
            <div className="relative mx-auto max-w-5xl rounded-2xl p-2 bg-slate-900/50 border border-slate-800 shadow-2xl backdrop-blur-sm">
              <div className="absolute inset-0 bg-gradient-to-b from-primary/10 to-transparent rounded-2xl pointer-events-none"></div>
              <img alt="Dashboard mockup" className="rounded-xl w-full h-auto object-cover border border-slate-700/50 shadow-inner" src="https://lh3.googleusercontent.com/aida-public/AB6AXuAhD25q0uGosm0evIqTBnTZMKBHQxQ8yIMWIncpzr-UIDGvaj2uXKmi5JO7YTUeIDB1ob8qmWdVXJTMAQH2LmaGqrSJYjnsat9VniGAdaAoDJPXGCQvjn_S_q6CTaiC31lg_wwdiyLc7l1mRxhaZT2B2M9gdTdJYBoeb-md1SJmNl-kxJbyH_8jaKdzEWgR2vsmtzxhr4o8IcCiTCQv5fvjZDYyYg95u2htWN9kUAfs5oaP5eNP79eQXJoUzixegwWI_OLGHj2IAOpF"/>
            </div>
          </div>
        </section>
        
        {/* Value Prop Section */}
        <section className="py-24 bg-[#080d1a] relative border-y border-white/5">
          <div className="max-w-7xl mx-auto px-4 md:px-8">
            <div className="text-center mb-16">
              <h2 className="text-3xl md:text-4xl font-bold mb-4 text-white">Dari Kekacauan Menjadi <span className="text-secondary">Sistem yang Bekerja</span></h2>
              <p className="text-slate-400 max-w-2xl mx-auto text-lg">Berhenti menyia-nyiakan energi untuk mengingat semuanya. Pindahkan beban pikiran Anda ke sistem yang handal.</p>
            </div>
            
            <div className="grid md:grid-cols-2 gap-8">
              {/* Cara Lama */}
              <div className="bg-slate-900/40 p-8 rounded-2xl border border-red-500/10">
                <div className="flex items-center gap-4 mb-6">
                  <div className="w-12 h-12 rounded-xl bg-red-500/10 flex items-center justify-center text-red-400 border border-red-500/20">
                    <Activity className="w-6 h-6" />
                  </div>
                  <h3 className="text-xl font-bold text-slate-200">Cara Lama (Melelahkan)</h3>
                </div>
                <ul className="space-y-5 text-slate-400">
                  <li className="flex items-start gap-3">
                    <div className="mt-1 min-w-4 text-red-400 font-bold">✕</div>
                    Pengeluaran tercatat di Excel, sering lupa di-update karena ribet membuka file.
                  </li>
                  <li className="flex items-start gap-3">
                    <div className="mt-1 min-w-4 text-red-400 font-bold">✕</div>
                    To-do list di notes HP yang menumpuk, tidak terorganisir, dan kehilangan konteks.
                  </li>
                  <li className="flex items-start gap-3">
                    <div className="mt-1 min-w-4 text-red-400 font-bold">✕</div>
                    Ide bisnis berharga menguap karena lupa dicatat saat sedang sibuk.
                  </li>
                </ul>
              </div>
              
              {/* Cara Self Tracker */}
              <div className="bg-slate-900/60 p-8 rounded-2xl border border-secondary/20 relative overflow-hidden">
                <div className="absolute -right-20 -top-20 w-64 h-64 bg-secondary/10 rounded-full blur-3xl pointer-events-none"></div>
                <div className="flex items-center gap-4 mb-6 relative z-10">
                  <div className="w-12 h-12 rounded-xl bg-secondary/10 flex items-center justify-center text-secondary border border-secondary/20">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <h3 className="text-xl font-bold text-white">Cara SelfTracker</h3>
                </div>
                <ul className="space-y-5 text-slate-300 relative z-10">
                  <li className="flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-secondary shrink-0 mt-0.5" />
                    Satu dashboard interaktif untuk semua: keuangan pribadi & bisnis, hutang piutang.
                  </li>
                  <li className="flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-secondary shrink-0 mt-0.5" />
                    Telegram Bot terintegrasi: catat ide & pengeluaran semudah membalas chat.
                  </li>
                  <li className="flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-secondary shrink-0 mt-0.5" />
                    Sistem produktivitas yang dirancang untuk menjaga konsistensi harian Anda.
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>
        
        {/* Feature Bento Grid */}
        <section id="features" className="py-24 relative">
          <div className="max-w-7xl mx-auto px-4 md:px-8">
            <div className="text-center mb-16">
              <h2 className="text-3xl md:text-4xl font-bold mb-4 text-white">Fitur Lengkap, Tanpa Ribet</h2>
              <p className="text-slate-400 text-lg">Didesain untuk efisiensi maksimal dengan visual yang memanjakan mata.</p>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 auto-rows-[300px]">
              {/* Card 1: Finance */}
              <div className="bg-slate-900/50 rounded-2xl p-8 border border-white/5 md:col-span-2 flex flex-col justify-between group hover:border-primary/40 transition-colors relative overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
                <div className="relative z-10">
                  <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center mb-5 text-primary border border-primary/20">
                    <Wallet className="w-6 h-6" />
                  </div>
                  <h3 className="text-2xl font-bold mb-2 text-white">Smart Finance & Business</h3>
                  <p className="text-slate-400 max-w-md text-sm md:text-base leading-relaxed">Pisahkan uang pribadi dan bisnis tanpa pusing. Pantau arus kas, transfer, dan evaluasi laporan secara real-time.</p>
                </div>
                <div className="relative z-10 mt-auto flex items-end justify-between">
                  <div>
                    <div className="text-xs font-medium text-slate-500 mb-1 uppercase tracking-wider">Total Saldo</div>
                    <div className="text-2xl md:text-3xl font-bold text-secondary">Rp 15.450.000</div>
                  </div>
                  {/* Mock Sparkline */}
                  <div className="flex items-end gap-1.5 h-12">
                    <div className="w-2 md:w-3 bg-secondary/30 h-4 rounded-t-sm"></div>
                    <div className="w-2 md:w-3 bg-secondary/50 h-6 rounded-t-sm"></div>
                    <div className="w-2 md:w-3 bg-secondary/70 h-8 rounded-t-sm"></div>
                    <div className="w-2 md:w-3 bg-secondary h-12 rounded-t-sm shadow-[0_0_12px_rgba(78,222,163,0.5)]"></div>
                  </div>
                </div>
              </div>
              
              {/* Card 2: Telegram */}
              <div className="bg-slate-900/50 rounded-2xl p-8 border border-white/5 flex flex-col group hover:border-[#2AABEE]/40 transition-colors relative overflow-hidden">
                <div className="w-12 h-12 rounded-xl bg-[#2AABEE]/10 flex items-center justify-center mb-5 text-[#2AABEE] border border-[#2AABEE]/20">
                  <Send className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-bold mb-2 text-white">Telegram Two-Way Sync</h3>
                <p className="text-slate-400 text-sm mb-6 flex-grow leading-relaxed">Ketik ide atau pengeluaran di Telegram, otomatis masuk aplikasi.</p>
                
                <div className="mt-auto bg-slate-950/50 rounded-xl p-3 text-sm border border-slate-800">
                  <div className="flex items-start gap-2 mb-3">
                    <div className="w-6 h-6 rounded-full bg-primary/20 flex items-center justify-center text-[10px] font-bold text-primary-light shrink-0">U</div>
                    <div className="bg-slate-800 rounded-lg rounded-tl-none px-3 py-2 text-slate-200 text-xs">Beli buku Atomic Habits 150rb</div>
                  </div>
                  <div className="flex items-start gap-2 flex-row-reverse">
                    <div className="w-6 h-6 rounded-full bg-[#2AABEE]/20 flex items-center justify-center text-[10px] font-bold text-[#2AABEE] shrink-0">B</div>
                    <div className="bg-[#2AABEE]/10 text-[#2AABEE] border border-[#2AABEE]/20 rounded-lg rounded-tr-none px-3 py-2 text-xs">✅ Pengeluaran dicatat!</div>
                  </div>
                </div>
              </div>
              
              {/* Card 3: Productivity */}
              <div className="bg-slate-900/50 rounded-2xl p-8 border border-white/5 flex flex-col group hover:border-indigo-400/40 transition-colors">
                <div className="w-12 h-12 rounded-xl bg-indigo-500/10 flex items-center justify-center mb-5 text-indigo-400 border border-indigo-500/20">
                  <LineChart className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-bold mb-2 text-white">Productivity Hub</h3>
                <p className="text-slate-400 text-sm leading-relaxed">Kelola rutinitas harian, mingguan, bulanan, dan bangun kebiasaan solid (streak tracking).</p>
              </div>
              
              {/* Card 4: Ideas */}
              <div className="bg-slate-900/50 rounded-2xl p-8 border border-white/5 md:col-span-2 flex flex-col group hover:border-amber-400/40 transition-colors">
                <div className="w-12 h-12 rounded-xl bg-amber-500/10 flex items-center justify-center mb-5 text-amber-400 border border-amber-500/20">
                  <Lightbulb className="w-6 h-6" />
                </div>
                <h3 className="text-2xl font-bold mb-2 text-white">Ideas & Debt Tracker</h3>
                <p className="text-slate-400 text-sm md:text-base leading-relaxed max-w-xl">Jangan biarkan hutang tak tertagih dan ide menguap begitu saja. Catat dan kelola dengan rapi beserta integrasi pembayaran bertahap.</p>
              </div>
            </div>
          </div>
        </section>
        
        {/* Security Section */}
        <section className="py-24 bg-[#080d1a] border-y border-white/5">
          <div className="max-w-7xl mx-auto px-4 md:px-8 text-center">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-slate-700 bg-slate-800/50 mb-8">
              <Shield className="w-4 h-4 text-slate-300" />
              <span className="text-xs font-medium text-slate-300 tracking-wide uppercase">Keamanan Enterprise</span>
            </div>
            <h2 className="text-3xl md:text-4xl font-bold mb-16 text-white">Data Anda Sepenuhnya Aman</h2>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <div className="p-6 rounded-2xl bg-slate-900/30 border border-white/5">
                <div className="w-14 h-14 mx-auto rounded-xl bg-primary/10 flex items-center justify-center mb-6 text-primary border border-primary/20">
                  <Cloud className="w-7 h-7" />
                </div>
                <h4 className="font-bold text-lg mb-3 text-white">Cloud Sync Terenkripsi</h4>
                <p className="text-slate-400 text-sm leading-relaxed">Tersimpan secara realtime menggunakan arsitektur aman dan tangguh (PostgreSQL/Supabase).</p>
              </div>
              <div className="p-6 rounded-2xl bg-slate-900/30 border border-white/5">
                <div className="w-14 h-14 mx-auto rounded-xl bg-primary/10 flex items-center justify-center mb-6 text-primary border border-primary/20">
                  <Lock className="w-7 h-7" />
                </div>
                <h4 className="font-bold text-lg mb-3 text-white">App PIN Lock</h4>
                <p className="text-slate-400 text-sm leading-relaxed">Kunci aplikasi dan lindungi data privasi Anda dengan PIN 6 digit eksklusif.</p>
              </div>
              <div className="p-6 rounded-2xl bg-slate-900/30 border border-white/5">
                <div className="w-14 h-14 mx-auto rounded-xl bg-primary/10 flex items-center justify-center mb-6 text-primary border border-primary/20">
                  <Fingerprint className="w-7 h-7" />
                </div>
                <h4 className="font-bold text-lg mb-3 text-white">Akses Biometrik</h4>
                <p className="text-slate-400 text-sm leading-relaxed">Buka kunci aplikasi secepat kilat dan aman dengan Face ID atau Fingerprint dari perangkat Anda.</p>
              </div>
            </div>
          </div>
        </section>
        
        {/* How It Works Section */}
        <section className="py-24 relative">
          <div className="max-w-7xl mx-auto px-4 md:px-8">
            <div className="text-center mb-16">
              <h2 className="text-3xl md:text-4xl font-bold mb-4 text-white">Bagaimana Cara Kerjanya?</h2>
              <p className="text-slate-400 text-lg">Hanya butuh 3 langkah sederhana untuk mengambil kendali.</p>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 relative">
              <div className="hidden md:block absolute top-[40%] left-[15%] right-[15%] h-px bg-gradient-to-r from-primary/0 via-primary/30 to-primary/0 -translate-y-1/2 z-0"></div>
              
              {/* Step 1 */}
              <div className="relative z-10 text-center">
                <div className="w-16 h-16 mx-auto rounded-2xl bg-slate-900 border border-slate-700 flex items-center justify-center mb-6 text-primary shadow-lg shadow-primary/10">
                  <LinkIcon className="w-7 h-7" />
                </div>
                <div className="text-xs font-bold text-primary mb-2 uppercase tracking-widest">Langkah 1</div>
                <h3 className="text-xl font-bold mb-3 text-white">Hubungkan</h3>
                <p className="text-slate-400 text-sm leading-relaxed max-w-xs mx-auto">Daftar akun gratis dan integrasikan dengan bot Telegram kami dalam satu klik.</p>
              </div>
              
              {/* Step 2 */}
              <div className="relative z-10 text-center">
                <div className="w-16 h-16 mx-auto rounded-2xl bg-slate-900 border border-slate-700 flex items-center justify-center mb-6 text-secondary shadow-lg shadow-secondary/10">
                  <FileEdit className="w-7 h-7" />
                </div>
                <div className="text-xs font-bold text-secondary mb-2 uppercase tracking-widest">Langkah 2</div>
                <h3 className="text-xl font-bold mb-3 text-white">Lacak & Catat</h3>
                <p className="text-slate-400 text-sm leading-relaxed max-w-xs mx-auto">Masukan data pengeluaran, to-do list, atau ide secara real-time dari App atau Telegram.</p>
              </div>
              
              {/* Step 3 */}
              <div className="relative z-10 text-center">
                <div className="w-16 h-16 mx-auto rounded-2xl bg-slate-900 border border-slate-700 flex items-center justify-center mb-6 text-indigo-400 shadow-lg shadow-indigo-500/10">
                  <LineChart className="w-7 h-7" />
                </div>
                <div className="text-xs font-bold text-indigo-400 mb-2 uppercase tracking-widest">Langkah 3</div>
                <h3 className="text-xl font-bold mb-3 text-white">Evaluasi</h3>
                <p className="text-slate-400 text-sm leading-relaxed max-w-xs mx-auto">Gunakan laporan dan chart interaktif untuk melihat progres keuangan & produktivitas Anda.</p>
              </div>
            </div>
          </div>
        </section>
        
        {/* Pricing Section */}
        <section id="pricing" className="py-24 relative bg-[#080d1a] border-y border-white/5">
          <div className="max-w-7xl mx-auto px-4 md:px-8">
            <div className="text-center mb-16">
              <h2 className="text-3xl md:text-4xl font-bold mb-4 text-white">Harga Simpel, Tanpa Jebakan</h2>
              <p className="text-slate-400 text-lg">Pilih paket yang sesuai dengan kebutuhan Anda untuk masa depan yang lebih tertata.</p>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl mx-auto">
              {/* Monthly Plan */}
              <div className="bg-slate-900/50 rounded-2xl p-8 md:p-10 flex flex-col h-full border border-slate-700 hover:border-slate-600 transition-colors">
                <h3 className="text-2xl font-bold mb-2 text-white">Paket Bulanan</h3>
                <div className="flex items-baseline gap-2 mb-2">
                  <span className="text-lg text-slate-500 line-through">Rp 25.000</span>
                </div>
                <div className="flex items-baseline gap-1 mb-6">
                  <span className="text-4xl md:text-5xl font-extrabold text-white">Rp 15.000</span>
                  <span className="text-slate-400 text-sm font-medium">/bulan</span>
                </div>
                <p className="text-slate-400 text-sm mb-8 h-10">Cocok untuk pemula yang ingin mulai merapikan hidupnya.</p>
                <ul className="space-y-4 text-slate-300 text-sm mb-10 flex-grow">
                  <li className="flex items-center gap-3">
                    <CheckCircle2 className="w-5 h-5 text-secondary shrink-0" />
                    Akses Semua Fitur Premium
                  </li>
                  <li className="flex items-center gap-3">
                    <CheckCircle2 className="w-5 h-5 text-secondary shrink-0" />
                    Unlimited Dompet & Rekening
                  </li>
                  <li className="flex items-center gap-3">
                    <CheckCircle2 className="w-5 h-5 text-secondary shrink-0" />
                    Telegram Bot Unlimited
                  </li>
                </ul>
                <button onClick={onLoginClick} className="w-full py-3.5 rounded-xl font-bold text-white bg-slate-800 hover:bg-slate-700 transition-colors border border-slate-600">
                  Pilih Bulanan
                </button>
              </div>
              
              {/* Yearly Plan */}
              <div className="bg-gradient-to-b from-primary/20 to-primary/5 rounded-2xl p-8 md:p-10 flex flex-col h-full border border-primary/50 relative transform md:-translate-y-4 shadow-2xl shadow-primary/20">
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full text-xs font-bold bg-primary text-white shadow-lg tracking-wide uppercase">
                  Paling Hemat (2 Bulan Gratis)
                </div>
                <h3 className="text-2xl font-bold mb-2 text-primary-light">Paket Tahunan</h3>
                <div className="flex items-baseline gap-2 mb-2">
                  <span className="text-lg text-slate-500 line-through">Rp 250.000</span>
                </div>
                <div className="flex items-baseline gap-1 mb-6">
                  <span className="text-4xl md:text-5xl font-extrabold text-white">Rp 150.000</span>
                  <span className="text-primary-light/80 text-sm font-medium">/tahun</span>
                </div>
                <p className="text-slate-300 text-sm mb-8 h-10">Untuk Anda yang serius mengambil kendali penuh atas kekayaan & waktu.</p>
                <ul className="space-y-4 text-slate-200 text-sm mb-10 flex-grow">
                  <li className="flex items-center gap-3">
                    <CheckCircle2 className="w-5 h-5 text-primary-light shrink-0" />
                    Akses Semua Fitur Premium
                  </li>
                  <li className="flex items-center gap-3">
                    <CheckCircle2 className="w-5 h-5 text-primary-light shrink-0" />
                    Unlimited Dompet & Rekening
                  </li>
                  <li className="flex items-center gap-3">
                    <CheckCircle2 className="w-5 h-5 text-primary-light shrink-0" />
                    Telegram Bot Unlimited
                  </li>
                </ul>
                <button onClick={onLoginClick} className="w-full py-3.5 rounded-xl font-bold text-white bg-primary hover:bg-primary-dark transition-all shadow-lg shadow-primary/30">
                  Berlangganan Tahunan
                </button>
              </div>
            </div>
          </div>
        </section>
        
        {/* Final CTA */}
        <section className="py-24 md:py-32 relative overflow-hidden">
          <div className="absolute inset-0 bg-primary/5 pointer-events-none"></div>
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-2xl h-80 bg-primary/20 blur-[100px] rounded-full pointer-events-none"></div>
          
          <div className="max-w-4xl mx-auto px-4 md:px-8 text-center relative z-10">
            <h2 className="text-4xl md:text-5xl font-extrabold mb-6 text-white tracking-tight">Siap Mengambil Kendali?</h2>
            <p className="text-slate-400 text-lg mb-10 max-w-xl mx-auto leading-relaxed">
              Bergabunglah sekarang, atur dompet Anda, catat rutinitas Anda, dan jadilah versi terbaik dari diri Anda.
            </p>
            <button onClick={onLoginClick} className="bg-white text-slate-900 px-8 md:px-10 py-4 rounded-xl font-bold text-base md:text-lg hover:scale-105 transition-transform shadow-xl shadow-white/10 flex items-center justify-center gap-2 mx-auto">
              Daftar Sekarang Secara Gratis
              <ArrowRight className="w-5 h-5" />
            </button>
            <p className="mt-6 text-xs text-slate-500 font-medium tracking-wide uppercase">TIDAK ADA KARTU KREDIT YANG DIBUTUHKAN. AKSES SEGERA.</p>
          </div>
        </section>
      </main>
      
      {/* Footer */}
      <footer className="bg-[#080d1a] border-t border-white/5 py-12">
        <div className="flex flex-col items-center px-4 max-w-7xl mx-auto">
          <div className="flex items-center gap-2 mb-8">
            <Database className="w-6 h-6 text-primary-light" />
            <span className="text-xl font-bold text-white tracking-tight">SelfTracker</span>
          </div>
          <div className="flex flex-wrap justify-center gap-6 md:gap-8 mb-10 text-sm font-medium">
            <a className="text-slate-400 hover:text-white transition-colors" href="#">Privacy Policy</a>
            <a className="text-slate-400 hover:text-white transition-colors" href="#">Terms of Service</a>
            <a className="text-slate-400 hover:text-white transition-colors" href="#">Support</a>
            <a className="text-slate-400 hover:text-white transition-colors" href="#">Twitter</a>
            <a className="text-slate-400 hover:text-white transition-colors" href="#">LinkedIn</a>
          </div>
          <div className="text-slate-600 text-xs text-center">
            &copy; {new Date().getFullYear()} SelfTracker. Built for your convenience. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;

