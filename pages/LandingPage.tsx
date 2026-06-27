import React from 'react';

interface LandingPageProps {
  onLoginClick: () => void;
}

const LandingPage: React.FC<LandingPageProps> = ({ onLoginClick }) => {
  return (
    <div className="min-h-screen bg-background text-on-background font-body-md antialiased selection:bg-primary-container selection:text-on-primary-container dark">
      <style>{`
        .glass-panel {
            background: linear-gradient(145deg, rgba(23, 31, 51, 0.4) 0%, rgba(11, 19, 38, 0.6) 100%);
            backdrop-filter: blur(12px);
            border: 1px solid rgba(148, 163, 184, 0.1);
        }
        .hero-glow {
            background: radial-gradient(circle at 50% 0%, rgba(124, 58, 237, 0.15) 0%, transparent 50%);
        }
        
        details > summary {
            list-style: none;
        }
        details > summary::-webkit-details-marker {
            display: none;
        }
      `}</style>
      
      {/* TopNavBar */}
      <nav className="bg-background/80 backdrop-blur-md font-body-md text-body-md docked full-width top-0 sticky z-50 border-b border-outline-variant flat no shadows">
        <div className="flex justify-between items-center w-full px-margin-mobile md:px-gutter max-w-container-max mx-auto h-20">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 border border-[#221041] bg-[#0e0738] p-1 rounded-lg flex items-center justify-center">
              <img src="https://i.ibb.co.com/nqYKsJTY/photo-6120477617308765612-x.jpg" alt="Logo" className="w-full h-full object-cover grayscale rounded-[4px]" />
            </div>
            <span className="font-headline-md text-xl font-bold text-on-background">Self Finance Tracker</span>
          </div>
          <div className="hidden md:flex items-center gap-8">
            <a className="text-on-surface-variant hover:text-primary transition-colors duration-200" href="#features">Features</a>
            <a className="text-on-surface-variant hover:text-primary transition-colors duration-200" href="#pricing">Pricing</a>
            <a className="text-on-surface-variant hover:text-primary transition-colors duration-200" href="#faq">FAQ</a>
          </div>
          <div className="flex items-center gap-4">
            <button onClick={onLoginClick} className="hidden md:block text-on-surface-variant hover:text-primary transition-colors duration-200 font-medium px-4 py-2">Login</button>
            <button onClick={onLoginClick} className="bg-primary-container text-on-primary-container px-6 py-2 rounded-full font-medium hover:opacity-80 transition-all shadow-[0_0_20px_rgba(124,58,237,0.3)]">Get Started</button>
          </div>
        </div>
      </nav>
      
      <main>
        {/* Hero Section */}
        <section className="relative pt-24 pb-32 overflow-hidden hero-glow">
          <div className="max-w-container-max mx-auto px-margin-mobile md:px-gutter text-center relative z-10">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-primary-container/30 bg-primary-container/10 mb-8">
              <span className="w-2 h-2 rounded-full bg-primary"></span>
              <span className="font-label-mono text-label-mono text-primary">Baru: Integrasi Two-Way Telegram Bot</span>
            </div>
            <h1 className="font-display-lg-mobile text-display-lg-mobile md:font-display-lg md:text-display-lg mb-6 max-w-4xl mx-auto">
              Satu Dashboard untuk <br/>
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary to-secondary">Kekayaan & Produktivitas</span>
            </h1>
            <p className="font-body-lg text-body-lg text-on-surface-variant max-w-2xl mx-auto mb-10">
              Berhenti menggunakan 5 aplikasi berbeda. Lacak arus kas, bangun kebiasaan super, catat ide, dan kelola hutang di satu tempat — aman, cepat, dan terhubung dengan Telegram.
            </p>
            <div className="flex flex-col items-center justify-center gap-4 mb-20">
              <div className="flex flex-col sm:flex-row items-center justify-center gap-4 w-full">
                <button onClick={onLoginClick} className="w-full sm:w-auto px-8 py-4 rounded-[9px] font-bold text-sm tracking-wide transition-all flex items-center justify-center gap-2" style={{ backgroundColor: '#5615d5', color: '#ecedf1', border: '1px solid #1255ee' }}>
                  Coba Gratis Sekarang
                  <span className="material-symbols-outlined text-xl">arrow_forward</span>
                </button>
                <a href="#features" className="w-full sm:w-auto border border-outline-variant hover:border-primary px-8 py-4 rounded-[9px] font-bold text-sm tracking-wide transition-all flex items-center justify-center gap-2">
                  Lihat Fitur Utama
                </a>
              </div>
              <p className="text-on-surface-variant text-sm font-medium">Gratis untuk 1 bulan pertama</p>
            </div>
            {/* Dashboard Mockup */}
            <div className="relative mx-auto max-w-5xl rounded-xl p-2 bg-surface-container-high/50 border border-outline-variant/30 shadow-2xl backdrop-blur-sm">
              <div className="absolute inset-0 bg-gradient-to-b from-primary/5 to-transparent rounded-xl pointer-events-none"></div>
              <img alt="Dashboard mockup" className="rounded-lg w-full h-auto object-cover border border-outline-variant/50 shadow-inner" src="https://lh3.googleusercontent.com/aida-public/AB6AXuAhD25q0uGosm0evIqTBnTZMKBHQxQ8yIMWIncpzr-UIDGvaj2uXKmi5JO7YTUeIDB1ob8qmWdVXJTMAQH2LmaGqrSJYjnsat9VniGAdaAoDJPXGCQvjn_S_q6CTaiC31lg_wwdiyLc7l1mRxhaZT2B2M9gdTdJYBoeb-md1SJmNl-kxJbyH_8jaKdzEWgR2vsmtzxhr4o8IcCiTCQv5fvjZDYyYg95u2htWN9kUAfs5oaP5eNP79eQXJoUzixegwWI_OLGHj2IAOpF"/>
            </div>
          </div>
        </section>
        
        {/* Value Prop Section */}
        <section className="py-section-gap bg-surface-container-lowest relative">
          <div className="max-w-container-max mx-auto px-margin-mobile md:px-gutter">
            <div className="text-center mb-16">
              <h2 className="font-headline-md text-headline-md mb-4">Dari Kekacauan Menjadi <span className="text-secondary">Sistem yang Bekerja</span></h2>
              <p className="font-body-lg text-body-lg text-on-surface-variant max-w-2xl mx-auto">Berhenti menyia-nyiakan energi untuk mengingat semuanya. Pindahkan beban pikiran Anda ke sistem yang handal.</p>
            </div>
            <div className="grid md:grid-cols-2 gap-8">
              {/* Cara Lama */}
              <div className="glass-panel p-8 rounded-xl border-t border-t-error/20">
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-10 h-10 rounded-lg bg-error-container/20 flex items-center justify-center text-error">
                    <span className="material-symbols-outlined">trending_down</span>
                  </div>
                  <h3 className="font-headline-md text-xl">Cara Lama (Melelahkan)</h3>
                </div>
                <ul className="space-y-4 font-body-md text-on-surface-variant">
                  <li className="flex items-start gap-3">
                    <span className="material-symbols-outlined text-error mt-0.5 text-lg">close</span>
                    Pengeluaran tercatat di Excel, sering lupa di-update
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="material-symbols-outlined text-error mt-0.5 text-lg">close</span>
                    To-do list di notes HP yang menumpuk dan tak terorganisir
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="material-symbols-outlined text-error mt-0.5 text-lg">close</span>
                    Ide bisnis menguap karena lupa dicatat saat sedang sibuk
                  </li>
                </ul>
              </div>
              {/* Cara Self Tracker */}
              <div className="glass-panel p-8 rounded-xl border-t border-t-secondary/30 relative overflow-hidden">
                <div className="absolute -right-10 -top-10 w-40 h-40 bg-secondary/10 rounded-full blur-3xl"></div>
                <div className="flex items-center gap-3 mb-6 relative z-10">
                  <div className="w-10 h-10 rounded-lg bg-secondary-container/20 flex items-center justify-center text-secondary">
                    <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>bolt</span>
                  </div>
                  <h3 className="font-headline-md text-xl">Cara Self Tracker</h3>
                </div>
                <ul className="space-y-4 font-body-md text-on-surface">
                  <li className="flex items-start gap-3">
                    <span className="material-symbols-outlined text-secondary mt-0.5 text-lg">check_circle</span>
                    Satu dashboard interaktif untuk keuangan pribadi & bisnis
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="material-symbols-outlined text-secondary mt-0.5 text-lg">check_circle</span>
                    Telegram Bot terintegrasi: catat ide & pengeluaran semudah chat
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="material-symbols-outlined text-secondary mt-0.5 text-lg">check_circle</span>
                    Sistem produktivitas yang dirancang untuk menjaga konsistensi
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>
        
        {/* Feature Bento Grid */}
        <section id="features" className="py-section-gap relative">
          <div className="max-w-container-max mx-auto px-margin-mobile md:px-gutter">
            <div className="text-center mb-16">
              <h2 className="font-headline-md text-headline-md mb-4">Fitur Lengkap, Tanpa Ribet</h2>
              <p className="font-body-lg text-body-lg text-on-surface-variant">Didesain untuk efisiensi maksimal dengan visual yang memanjakan mata.</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 auto-rows-[280px]">
              {/* Card 1: Finance */}
              <div className="glass-panel rounded-xl p-8 md:col-span-2 flex flex-col justify-between group hover:border-primary/50 transition-colors relative overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
                <div className="relative z-10">
                  <div className="w-12 h-12 rounded-lg bg-surface-variant flex items-center justify-center mb-4 text-primary">
                    <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>account_balance_wallet</span>
                  </div>
                  <h3 className="font-headline-md text-2xl mb-2">Smart Finance & Business</h3>
                  <p className="font-body-md text-on-surface-variant max-w-md">Pisahkan uang pribadi dan bisnis tanpa pusing. Pantau arus kas, transfer, dan evaluasi laporan secara real-time.</p>
                </div>
                <div className="relative z-10 mt-auto flex items-end justify-between">
                  <div>
                    <div className="font-label-mono text-label-mono text-on-surface-variant mb-1">Total Saldo</div>
                    <div className="text-3xl font-bold text-secondary">Rp 15.450.000</div>
                  </div>
                  {/* Mock Sparkline */}
                  <div className="flex items-end gap-1 h-12">
                    <div className="w-2 bg-secondary/40 h-4 rounded-t-sm"></div>
                    <div className="w-2 bg-secondary/60 h-6 rounded-t-sm"></div>
                    <div className="w-2 bg-secondary/80 h-8 rounded-t-sm"></div>
                    <div className="w-2 bg-secondary h-12 rounded-t-sm shadow-[0_0_10px_#4edea3]"></div>
                  </div>
                </div>
              </div>
              
              {/* Card 2: Telegram */}
              <div className="glass-panel rounded-xl p-8 flex flex-col group hover:border-[#2AABEE]/50 transition-colors relative overflow-hidden">
                <div className="w-12 h-12 rounded-lg bg-surface-variant flex items-center justify-center mb-4 text-[#2AABEE]">
                  <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>send</span>
                </div>
                <h3 className="font-headline-md text-xl mb-2">Telegram Two-Way Sync</h3>
                <p className="font-body-md text-on-surface-variant mb-6">Ketik ide atau pengeluaran di Telegram, otomatis masuk aplikasi.</p>
                <div className="mt-auto bg-surface-container-high rounded-lg p-3 text-sm border border-outline-variant/30">
                  <div className="flex items-start gap-2 mb-2">
                    <div className="w-6 h-6 rounded-full bg-primary/20 flex items-center justify-center text-xs">U</div>
                    <div className="bg-surface-variant rounded-lg rounded-tl-none p-2 text-on-surface">Beli buku Atomic Habits</div>
                  </div>
                  <div className="flex items-start gap-2 flex-row-reverse">
                    <div className="w-6 h-6 rounded-full bg-[#2AABEE]/20 flex items-center justify-center text-xs text-[#2AABEE]">B</div>
                    <div className="bg-[#2AABEE]/20 text-[#2AABEE] border border-[#2AABEE]/30 rounded-lg rounded-tr-none p-2 text-xs">✅ To-Do Tersimpan!</div>
                  </div>
                </div>
              </div>
              
              {/* Card 3: Productivity */}
              <div className="glass-panel rounded-xl p-8 flex flex-col group hover:border-tertiary/50 transition-colors">
                <div className="w-12 h-12 rounded-lg bg-surface-variant flex items-center justify-center mb-4 text-tertiary">
                  <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>task_alt</span>
                </div>
                <h3 className="font-headline-md text-xl mb-2">Productivity Hub</h3>
                <p className="font-body-md text-on-surface-variant">Checklist harian, kalender agenda mingguan, dan pertahankan streak 🔥.</p>
              </div>
              
              {/* Card 4: Ideas */}
              <div className="glass-panel rounded-xl p-8 md:col-span-2 flex flex-col group hover:border-error/50 transition-colors">
                <div className="w-12 h-12 rounded-lg bg-surface-variant flex items-center justify-center mb-4 text-error">
                  <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>lightbulb</span>
                </div>
                <h3 className="font-headline-md text-2xl mb-2">Ideas & Debt Tracker</h3>
                <p className="font-body-md text-on-surface-variant">Jangan biarkan hutang tak tertagih dan ide menguap. Catat semuanya rapi dengan integrasi dompet.</p>
              </div>
            </div>
          </div>
        </section>
        
        {/* Security Section */}
        <section className="py-section-gap bg-surface-container-lowest border-y border-outline-variant/30">
          <div className="max-w-container-max mx-auto px-margin-mobile md:px-gutter text-center">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-outline-variant bg-surface-variant/30 mb-8">
              <span className="material-symbols-outlined text-sm">shield</span>
              <span className="font-label-mono text-label-mono text-on-surface">Keamanan Enterprise</span>
            </div>
            <h2 className="font-headline-md text-headline-md mb-16">Data Anda Sepenuhnya Aman</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <div className="p-6">
                <div className="w-16 h-16 mx-auto rounded-2xl bg-surface-variant flex items-center justify-center mb-6 text-primary">
                  <span className="material-symbols-outlined text-3xl">cloud_sync</span>
                </div>
                <h4 className="font-bold text-lg mb-2">Cloud Sync Terenkripsi</h4>
                <p className="text-on-surface-variant text-sm">Tersimpan secara realtime menggunakan arsitektur aman (PostgreSQL/Supabase).</p>
              </div>
              <div className="p-6">
                <div className="w-16 h-16 mx-auto rounded-2xl bg-surface-variant flex items-center justify-center mb-6 text-primary">
                  <span className="material-symbols-outlined text-3xl">lock</span>
                </div>
                <h4 className="font-bold text-lg mb-2">App PIN Lock</h4>
                <p className="text-on-surface-variant text-sm">Kunci data privasi Anda dengan PIN 6 digit eksklusif.</p>
              </div>
              <div className="p-6">
                <div className="w-16 h-16 mx-auto rounded-2xl bg-surface-variant flex items-center justify-center mb-6 text-primary">
                  <span className="material-symbols-outlined text-3xl">fingerprint</span>
                </div>
                <h4 className="font-bold text-lg mb-2">Akses Biometrik</h4>
                <p className="text-on-surface-variant text-sm">Buka kunci secepat kilat dengan Face ID atau Fingerprint.</p>
              </div>
            </div>
          </div>
        </section>
        
        {/* How It Works Section */}
        <section className="py-section-gap relative">
          <div className="max-w-container-max mx-auto px-margin-mobile md:px-gutter">
            <div className="text-center mb-16">
              <h2 className="font-headline-md text-headline-md mb-4">Bagaimana Cara Kerjanya?</h2>
              <p className="font-body-lg text-body-lg text-on-surface-variant">Hanya butuh 3 langkah sederhana untuk mengambil kendali.</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 relative">
              {/* Connecting line for desktop */}
              <div className="hidden md:block absolute top-1/2 left-[10%] right-[10%] h-0.5 bg-outline-variant -translate-y-1/2 z-0"></div>
              {/* Step 1 */}
              <div className="relative z-10 glass-panel p-8 rounded-xl text-center bg-surface-container-low/80">
                <div className="w-16 h-16 mx-auto rounded-full bg-primary-container/20 border border-primary/30 flex items-center justify-center mb-6 text-primary shadow-[0_0_15px_rgba(124,58,237,0.2)]">
                  <span className="material-symbols-outlined text-3xl">link</span>
                </div>
                <div className="font-label-mono text-primary mb-2">Langkah 1</div>
                <h3 className="font-headline-md text-xl mb-3">Hubungkan</h3>
                <p className="font-body-md text-on-surface-variant">Daftar akun dan hubungkan dengan bot Telegram kami dengan satu kali klik.</p>
              </div>
              {/* Step 2 */}
              <div className="relative z-10 glass-panel p-8 rounded-xl text-center bg-surface-container-low/80">
                <div className="w-16 h-16 mx-auto rounded-full bg-secondary-container/20 border border-secondary/30 flex items-center justify-center mb-6 text-secondary shadow-[0_0_15px_rgba(78,222,163,0.2)]">
                  <span className="material-symbols-outlined text-3xl">edit_document</span>
                </div>
                <div className="font-label-mono text-secondary mb-2">Langkah 2</div>
                <h3 className="font-headline-md text-xl mb-3">Lacak</h3>
                <p className="font-body-md text-on-surface-variant">Catat pengeluaran, ide, atau tugas harian langsung dari aplikasi atau Telegram.</p>
              </div>
              {/* Step 3 */}
              <div className="relative z-10 glass-panel p-8 rounded-xl text-center bg-surface-container-low/80">
                <div className="w-16 h-16 mx-auto rounded-full bg-tertiary-container/20 border border-tertiary/30 flex items-center justify-center mb-6 text-tertiary shadow-[0_0_15px_rgba(192,193,255,0.2)]">
                  <span className="material-symbols-outlined text-3xl">monitoring</span>
                </div>
                <div className="font-label-mono text-tertiary mb-2">Langkah 3</div>
                <h3 className="font-headline-md text-xl mb-3">Analisis</h3>
                <p className="font-body-md text-on-surface-variant">Lihat perkembangan Anda melalui dashboard interaktif yang rapi dan mudah dibaca.</p>
              </div>
            </div>
          </div>
        </section>
        
        {/* Testimonials Section */}
        <section className="py-section-gap bg-surface-container-lowest border-y border-outline-variant/30">
          <div className="max-w-container-max mx-auto px-margin-mobile md:px-gutter">
            <div className="text-center mb-16">
              <h2 className="font-headline-md text-headline-md mb-4">Apa Kata Mereka</h2>
              <p className="font-body-lg text-body-lg text-on-surface-variant">Bergabung dengan ribuan pengguna yang sudah mencoba.</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Testimonial 1 */}
              <div className="glass-panel p-6 rounded-xl flex flex-col h-full">
                <div className="flex items-center gap-1 text-[#F59E0B] mb-4">
                  <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>star</span>
                  <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>star</span>
                  <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>star</span>
                  <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>star</span>
                  <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>star</span>
                </div>
                <p className="font-body-md text-on-surface mb-6 flex-grow">"Integrasi Telegramnya gila banget. Dulu sering lupa catat pengeluaran kecil, sekarang tinggal chat bot-nya dan beres. Laporan keuanganku jadi jauh lebih akurat."</p>
                <div className="flex items-center gap-4 mt-auto">
                  <div className="w-12 h-12 rounded-full bg-surface-variant flex items-center justify-center text-on-surface font-bold">BD</div>
                  <div>
                    <div className="font-bold text-on-surface">Budi Darmawan</div>
                    <div className="text-sm text-on-surface-variant">Freelancer</div>
                  </div>
                </div>
              </div>
              {/* Testimonial 2 */}
              <div className="glass-panel p-6 rounded-xl flex flex-col h-full">
                <div className="flex items-center gap-1 text-[#F59E0B] mb-4">
                  <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>star</span>
                  <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>star</span>
                  <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>star</span>
                  <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>star</span>
                  <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>star</span>
                </div>
                <p className="font-body-md text-on-surface mb-6 flex-grow">"Aplikasi ini menggantikan Notion, Excel, dan Google Keep saya. Punya semua data dari to-do list sampai keuangan di satu tempat bikin pikiran jadi jauh lebih tenang."</p>
                <div className="flex items-center gap-4 mt-auto">
                  <div className="w-12 h-12 rounded-full bg-surface-variant flex items-center justify-center text-on-surface font-bold">SM</div>
                  <div>
                    <div className="font-bold text-on-surface">Siti Maimunah</div>
                    <div className="text-sm text-on-surface-variant">Pebisnis Online</div>
                  </div>
                </div>
              </div>
              {/* Testimonial 3 */}
              <div className="glass-panel p-6 rounded-xl flex flex-col h-full">
                <div className="flex items-center gap-1 text-[#F59E0B] mb-4">
                  <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>star</span>
                  <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>star</span>
                  <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>star</span>
                  <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>star</span>
                  <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 0" }}>star</span>
                </div>
                <p className="font-body-md text-on-surface mb-6 flex-grow">"UI/UX nya sangat rapi dan mode gelapnya nyaman banget di mata. Fitur debt trackernya ngebantu banget ngingetin teman-teman yang ngutang haha."</p>
                <div className="flex items-center gap-4 mt-auto">
                  <div className="w-12 h-12 rounded-full bg-surface-variant flex items-center justify-center text-on-surface font-bold">RA</div>
                  <div>
                    <div className="font-bold text-on-surface">Reza Aditya</div>
                    <div className="text-sm text-on-surface-variant">Software Engineer</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
        
        {/* Pricing Section */}
        <section id="pricing" className="py-section-gap relative">
          <div className="max-w-container-max mx-auto px-margin-mobile md:px-gutter">
            <div className="text-center mb-16">
              <h2 className="font-headline-md text-headline-md mb-4">Harga Simpel, Tanpa Jebakan</h2>
              <p className="font-body-lg text-body-lg text-on-surface-variant">Pilih paket yang sesuai dengan kebutuhan Anda.</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl mx-auto">
              {/* Monthly Plan */}
              <div className="glass-panel rounded-2xl p-8 flex flex-col h-full border border-outline-variant/30">
                <h3 className="font-headline-md text-2xl mb-2 text-on-surface">Bulanan</h3>
                <div className="flex items-baseline gap-2 mb-2">
                  <span className="text-xl text-on-surface-variant line-through">Rp 25.000</span>
                </div>
                <div className="flex items-baseline gap-1 mb-6">
                  <span className="text-4xl font-bold text-on-surface">Rp 15.000</span>
                  <span className="text-on-surface-variant font-body-md">/bulan</span>
                </div>
                <p className="text-on-surface-variant mb-8 h-12">Cocok untuk pemula yang ingin mulai merapikan hidupnya.</p>
                <ul className="space-y-4 font-body-md text-on-surface-variant mb-8 flex-grow">
                  <li className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-secondary text-lg">check</span>
                    Semua Fitur Premium
                  </li>
                  <li className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-secondary text-lg">check</span>
                    Unlimited Dompet & Rekening
                  </li>
                  <li className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-secondary text-lg">check</span>
                    Telegram Bot Unlimited
                  </li>
                </ul>
                <button onClick={onLoginClick} className="w-full py-3 rounded-[9px] font-bold text-sm tracking-wide transition-all" style={{ backgroundColor: '#161634', color: '#ecedf1', border: '1px solid #221041' }}>
                  Pilih Bulanan
                </button>
              </div>
              {/* Yearly Plan */}
              <div className="glass-panel rounded-2xl p-8 flex flex-col h-full border border-[#1255ee] relative transform md:-translate-y-4 shadow-[0_10px_40px_-10px_rgba(86,21,213,0.3)]">
                <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 px-4 py-1 rounded-full text-sm font-bold shadow-lg" style={{ backgroundColor: '#5615d5', color: '#ecedf1' }}>
                  HEMAT 2 bulan
                </div>
                <h3 className="font-headline-md text-2xl mb-2" style={{ color: '#7c49ed' }}>Tahunan</h3>
                <div className="flex items-baseline gap-2 mb-2">
                  <span className="text-xl text-on-surface-variant line-through">Rp 250.000</span>
                </div>
                <div className="flex items-baseline gap-1 mb-6">
                  <span className="text-4xl font-bold text-on-surface">Rp 150.000</span>
                  <span className="text-on-surface-variant font-body-md">/tahun</span>
                </div>
                <p className="text-on-surface-variant mb-8 h-12">Untuk Anda yang serius mengambil kendali penuh atas kekayaan & waktu.</p>
                <ul className="space-y-4 font-body-md text-on-surface mb-8 flex-grow">
                  <li className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-lg" style={{ color: '#7c49ed' }}>check</span>
                    Semua Fitur Premium
                  </li>
                  <li className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-lg" style={{ color: '#7c49ed' }}>check</span>
                    Unlimited Dompet & Rekening
                  </li>
                  <li className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-lg" style={{ color: '#7c49ed' }}>check</span>
                    Telegram Bot Unlimited
                  </li>
                </ul>
                <button onClick={onLoginClick} className="w-full py-3 rounded-[9px] font-bold text-sm tracking-wide transition-all" style={{ backgroundColor: '#5615d5', color: '#ecedf1', border: '1px solid #1255ee' }}>
                  Berlangganan Tahunan
                </button>
              </div>
            </div>
          </div>
        </section>
        
        {/* FAQ Section */}
        <section id="faq" className="py-section-gap bg-surface-container-lowest border-t border-outline-variant/30">
          <div className="max-w-container-max mx-auto px-margin-mobile md:px-gutter max-w-3xl">
            <div className="text-center mb-12">
              <h2 className="font-headline-md text-headline-md mb-4">Pertanyaan Umum</h2>
              <p className="font-body-lg text-body-lg text-on-surface-variant">Segala hal yang perlu Anda ketahui tentang Self Tracker.</p>
            </div>
            <div className="space-y-4">
              {/* FAQ Item 1 */}
              <details className="glass-panel rounded-xl group border border-outline-variant/50 open:border-primary/50 transition-colors">
                <summary className="flex items-center justify-between p-6 cursor-pointer font-headline-md text-lg text-on-surface select-none">
                  Apakah data keuangan saya aman?
                  <span className="material-symbols-outlined text-on-surface-variant group-open:rotate-180 transition-transform">expand_more</span>
                </summary>
                <div className="px-6 pb-6 pt-2 text-on-surface-variant font-body-md">
                  Sangat aman. Kami menggunakan arsitektur keamanan tingkat enterprise (PostgreSQL/Supabase) dan data Anda dienkripsi secara end-to-end. Kami juga menyediakan fitur PIN Lock dan Biometric login untuk perlindungan ekstra di perangkat Anda.
                </div>
              </details>
              {/* FAQ Item 2 */}
              <details className="glass-panel rounded-xl group border border-outline-variant/50 open:border-primary/50 transition-colors">
                <summary className="flex items-center justify-between p-6 cursor-pointer font-headline-md text-lg text-on-surface select-none">
                  Bagaimana cara kerja bot Telegram?
                  <span className="material-symbols-outlined text-on-surface-variant group-open:rotate-180 transition-transform">expand_more</span>
                </summary>
                <div className="px-6 pb-6 pt-2 text-on-surface-variant font-body-md">
                  Setelah menghubungkan akun Anda, Anda bisa mengirim pesan seperti "Beli kopi 30rb" atau "To-do: Meeting jam 3". Bot akan otomatis mengenali konteks dan menyimpannya ke kategori yang tepat di dashboard Anda secara real-time.
                </div>
              </details>
              {/* FAQ Item 3 */}
              <details className="glass-panel rounded-xl group border border-outline-variant/50 open:border-primary/50 transition-colors">
                <summary className="flex items-center justify-between p-6 cursor-pointer font-headline-md text-lg text-on-surface select-none">
                  Apakah saya bisa menggunakan Self Tracker di HP dan Laptop?
                  <span className="material-symbols-outlined text-on-surface-variant group-open:rotate-180 transition-transform">expand_more</span>
                </summary>
                <div className="px-6 pb-6 pt-2 text-on-surface-variant font-body-md">
                  Ya! Self Tracker adalah aplikasi berbasis web yang responsif. Anda dapat mengaksesnya melalui browser di perangkat apapun (HP, Tablet, Laptop) dan data Anda akan selalu tersinkronisasi.
                </div>
              </details>
              {/* FAQ Item 4 */}
              <details className="glass-panel rounded-xl group border border-outline-variant/50 open:border-primary/50 transition-colors">
                <summary className="flex items-center justify-between p-6 cursor-pointer font-headline-md text-lg text-on-surface select-none">
                  Apakah ada batasan fitur pada paket gratis?
                  <span className="material-symbols-outlined text-on-surface-variant group-open:rotate-180 transition-transform">expand_more</span>
                </summary>
                <div className="px-6 pb-6 pt-2 text-on-surface-variant font-body-md">
                  Paket Starter (gratis) memiliki fitur dasar yang cukup untuk pengguna personal ringan. Batasan utamanya adalah Anda hanya bisa membuat 1 akun dompet, batas interaksi bot Telegram per hari, dan tidak memiliki akses ke laporan analisis lanjutan.
                </div>
              </details>
            </div>
          </div>
        </section>
        
        {/* Final CTA */}
        <section className="py-32 relative overflow-hidden">
          <div className="absolute inset-0 bg-primary-container/5"></div>
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-3xl h-96 bg-primary/20 blur-[120px] rounded-full pointer-events-none"></div>
          <div className="max-w-container-max mx-auto px-margin-mobile md:px-gutter text-center relative z-10">
            <h2 className="font-display-lg-mobile md:font-display-lg text-display-lg-mobile md:text-display-lg mb-6">Siap Mengambil Kendali?</h2>
            <p className="font-body-lg text-body-lg text-on-surface-variant mb-10 max-w-xl mx-auto">
              Bergabunglah sekarang, atur dompet Anda, catat rutinitas Anda, dan jadilah versi terbaik dari diri Anda.
            </p>
            <button onClick={onLoginClick} className="bg-primary-container text-on-primary-container px-10 py-5 rounded-xl font-bold text-lg hover:scale-105 transition-transform shadow-[0_0_40px_rgba(124,58,237,0.5)] flex items-center justify-center gap-2 mx-auto">
              Daftar Sekarang Secara Gratis
              <span className="material-symbols-outlined">arrow_forward</span>
            </button>
            <p className="mt-6 text-sm text-on-surface-variant font-label-mono">Tidak ada kartu kredit yang dibutuhkan. Akses segera.</p>
          </div>
        </section>
      </main>
      
      {/* Footer */}
      <footer className="bg-surface-container-lowest text-secondary font-body-md text-body-md full-width border-t border-outline-variant flat no shadows">
        <div className="flex flex-col items-center py-section-gap px-margin-mobile md:px-gutter w-full max-w-container-max mx-auto">
          <div className="flex items-center gap-2 mb-8">
            <span className="material-symbols-outlined text-primary text-2xl" style={{ fontVariationSettings: "'FILL' 1" }}>dataset</span>
            <span className="text-headline-md font-headline-md font-bold text-on-background">Self Tracker</span>
          </div>
          <div className="flex flex-wrap justify-center gap-6 mb-12">
            <a className="text-on-surface-variant hover:text-primary transition-colors duration-200 underline on hover" href="#">Privacy Policy</a>
            <a className="text-on-surface-variant hover:text-primary transition-colors duration-200 underline on hover" href="#">Terms of Service</a>
            <a className="text-on-surface-variant hover:text-primary transition-colors duration-200 underline on hover" href="#">Support</a>
            <a className="text-on-surface-variant hover:text-primary transition-colors duration-200 underline on hover" href="#">Twitter</a>
            <a className="text-on-surface-variant hover:text-primary transition-colors duration-200 underline on hover" href="#">LinkedIn</a>
            <a className="text-on-surface-variant hover:text-primary transition-colors duration-200 underline on hover" href="#">Github</a>
          </div>
          <div className="text-on-surface-variant text-sm text-center">
            © 2026 Self Tracker. Built for your convenience. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;
