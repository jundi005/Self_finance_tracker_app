
import React, { useState, useEffect, useRef } from 'react';
import Sidebar from './components/BottomNav';
import Dashboard from './pages/Dashboard';
import Productivity from './pages/Productivity';
import FinanceTracker from './pages/FinanceTracker';
import BusinessTracker from './pages/BusinessTracker';
import Wallet from './pages/Wallet';
import Reports from './pages/Reports';
import AuthPage from './pages/Auth';
import LandingPage from './pages/LandingPage';
import CreateUser from './pages/CreateUser';
import Settings from './pages/Settings';
import DebtTracker from './pages/DebtTracker';
import { Page, Todo } from './types';
import { motion, AnimatePresence, Transition } from 'framer-motion';
import { MenuIcon, XIcon } from './components/icons/Icons';
import { supabase } from './lib/supabaseClient';
import { ADMIN_EMAIL, NOTIFICATION_SOUNDS } from './constants';
import { verifyBiometrics } from './lib/biometrics';
import { useToast } from './contexts/ToastContext';
import NotificationCenter from './components/NotificationCenter';
import { saveNotification } from './lib/notificationUtils';
import { sendTelegramMessage } from './lib/telegram';

const App: React.FC = () => {
  const [session, setSession] = useState<any | null>(null);
  const [accountStatus, setAccountStatus] = useState<'loading' | 'trial' | 'premium' | 'expired'>('loading');
  const [loading, setLoading] = useState(true);
  const [activePage, setActivePage] = useState<Page>(() => {
      const params = new URLSearchParams(window.location.search);
      const pageParam = params.get('page') as Page;
      const validPages: Page[] = ['dashboard', 'productivity', 'finance', 'business', 'wallet', 'reports', 'create_user', 'settings', 'debt'];
      if (pageParam && validPages.includes(pageParam)) {
          return pageParam;
      }
      return 'dashboard';
  });
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const [isWidgetMode, setIsWidgetMode] = useState(() => {
      const params = new URLSearchParams(window.location.search);
      return params.get('widget') === 'true';
  });

  const [showAuth, setShowAuth] = useState(false);

  // PIN Lock State
  const [isPinLocked, setIsPinLocked] = useState(false);
  const [enteredPin, setEnteredPin] = useState('');
  const [pinError, setPinError] = useState(false);
  const [biometricCredId, setBiometricCredId] = useState<string | null>(null);

  // Notification Logic State
  const notifiedTasksRef = useRef<Set<string>>(new Set());
  const { addToast } = useToast();

  useEffect(() => {
    // Check PIN lock
    const savedPin = localStorage.getItem('app_pin');
    if (savedPin) {
        setIsPinLocked(true);
    }
    const savedBio = localStorage.getItem('biometric_credential_id');
    if (savedBio) {
        setBiometricCredId(savedBio);
    }

    const checkApproval = async (userId: string, email: string) => {
        if (email === 'assuddy005@gmail.com') {
            setAccountStatus('premium');
            return;
        }
        try {
            const { data, error } = await supabase.from('profiles').select('status, trial_ends_at, premium_ends_at').eq('id', userId).single();
            if (error) {
                console.error("Error checking approval:", error);
                setAccountStatus('expired');
            } else {
                if (data?.status === 'premium') {
                    if (data?.premium_ends_at) {
                        const ends = new Date(data.premium_ends_at);
                        const now = new Date();
                        if (now > ends) {
                            setAccountStatus('expired');
                        } else {
                            setAccountStatus('premium');
                        }
                    } else {
                        setAccountStatus('premium');
                    }
                } else if (data?.status === 'trial') {
                    if (data?.trial_ends_at) {
                        const ends = new Date(data.trial_ends_at);
                        const now = new Date();
                        if (now > ends) {
                            setAccountStatus('expired');
                        } else {
                            setAccountStatus('trial');
                        }
                    } else {
                        setAccountStatus('expired');
                    }
                } else {
                    setAccountStatus('expired');
                }
            }
        } catch (e) {
            setAccountStatus('expired');
        }
    };

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event: any, session: any) => {
      if (event === 'SIGNED_OUT') {
          setSession(null);
          setAccountStatus('loading');
          setLoading(false);
          return;
      }
      setSession(session);
      if (session?.user) {
          checkApproval(session.user.id, session.user.email);
      } else {
          setLoading(false);
      }
    });

    // Check for existing session
    supabase.auth.getSession().then(({ data: { session }, error }: any) => {
      if (error) {
          console.error("Session error:", error.message);
          // If there's an error (like invalid refresh token), clear the session
          supabase.auth.signOut().catch(() => {});
          setSession(null);
          setLoading(false);
          return;
      }
      setSession(session);
      if (session?.user) {
          checkApproval(session.user.id, session.user.email).finally(() => setLoading(false));
      } else {
          setLoading(false);
      }
    }).catch((err: any) => {
        console.error("Unexpected session error:", err);
        supabase.auth.signOut().catch(() => {});
        Object.keys(localStorage).forEach(key => {
            if (key.startsWith('sb-') && key.endsWith('-auth-token')) {
                localStorage.removeItem(key);
            }
        });
        setSession(null);
        setLoading(false);
    });

    // Request notification permission on mount
    if (Notification.permission === 'default') {
        Notification.requestPermission();
    }

    return () => {
      subscription?.unsubscribe();
    };
  }, []);

  // --- NOTIFICATION ENGINE ---
  useEffect(() => {
    if (!session || isPinLocked) return;

    const checkNotifications = async () => {
        try {
            const now = new Date();
            
            const { data: todos, error: todosError } = await supabase
                .from('todos')
                .select('*')
                .eq('is_completed', false)
                .not('due_date', 'is', null)
                .not('reminder_time', 'is', null);

            if (todosError) throw todosError;

            if (todos) {
                todos.forEach((todo: Todo) => {
                    if (!todo.due_date || !todo.reminder_time) return;
                    
                    const dueDateTime = new Date(`${todo.due_date}T${todo.reminder_time}`);
                    const diffInMs = dueDateTime.getTime() - now.getTime();
                    const diffInMinutes = diffInMs / 60000;

                    if (diffInMinutes > 4 && diffInMinutes <= 5.5 && !notifiedTasksRef.current.has(todo.id)) {
                        triggerNotification(`Tugas Segera: ${todo.text}`, `Tugas "${todo.text}" akan jatuh tempo dalam 5 menit! Jangan lupa selesaikan.`);
                        notifiedTasksRef.current.add(todo.id);
                    }
                });
            }

            // Check Daily Task Templates with specific reminder times
            const dateStr = now.toLocaleDateString('en-CA');
            const { data: templatesWithReminders } = await supabase
                .from('daily_task_templates')
                .select('*')
                .not('reminder_time', 'is', null);

            if (templatesWithReminders && templatesWithReminders.length > 0) {
                const { data: completedDailyTasks } = await supabase
                    .from('daily_tasks')
                    .select('template_id')
                    .eq('date', dateStr)
                    .eq('is_completed', true);

                const completedTemplateIds = new Set(completedDailyTasks?.map(t => t.template_id) || []);

                templatesWithReminders.forEach(template => {
                    if (completedTemplateIds.has(template.id)) return; // Already completed today

                    const [tHour, tMin] = template.reminder_time.split(':').map(Number);
                    if (now.getHours() === tHour && now.getMinutes() >= tMin && now.getMinutes() < tMin + 5) {
                        const notifKey = `daily_task_notif_${template.id}_${dateStr}`;
                        if (!localStorage.getItem(notifKey)) {
                            triggerNotification(
                                `Waktunya: ${template.task_name}`,
                                `Jangan lupa untuk menyelesaikan "${template.task_name}" sekarang!`,
                                'info'
                            );
                            localStorage.setItem(notifKey, 'true');
                        }
                    }
                });
            }

            // Check Schedule Time Blocks
            const currentDay = now.getDay();
            const { data: todaySchedules } = await supabase
                .from('weekly_schedules')
                .select('*, schedule_time_blocks!inner(*)')
                .eq('day_of_week', currentDay);

            if (todaySchedules && todaySchedules.length > 0) {
                const { data: completedSchedules } = await supabase
                    .from('daily_schedule_logs')
                    .select('schedule_id')
                    .eq('date', dateStr)
                    .eq('is_completed', true);
                    
                const completedScheduleIds = new Set(completedSchedules?.map(s => s.schedule_id) || []);

                todaySchedules.forEach(schedule => {
                    if (completedScheduleIds.has(schedule.id)) return; // Already completed
                    if (!schedule.schedule_time_blocks.notification_time) return;

                    const [sHour, sMin] = schedule.schedule_time_blocks.notification_time.split(':').map(Number);
                    if (now.getHours() === sHour && now.getMinutes() >= sMin && now.getMinutes() < sMin + 5) {
                        const notifKey = `schedule_notif_${schedule.id}_${dateStr}`;
                        if (!localStorage.getItem(notifKey)) {
                            triggerNotification(
                                `Jadwal: ${schedule.activity_name}`,
                                `Waktunya untuk jadwal "${schedule.activity_name}" sekarang!`,
                                'info'
                            );
                            localStorage.setItem(notifKey, 'true');
                        }
                    }
                });
            }

            const lastReminderStr = localStorage.getItem('last_general_reminder_ts');
            const lastReminder = lastReminderStr ? parseInt(lastReminderStr) : 0;
            const twelveHoursInMs = 12 * 60 * 60 * 1000;

            if (now.getTime() - lastReminder > twelveHoursInMs) {
                const { count, error } = await supabase
                    .from('todos')
                    .select('*', { count: 'exact', head: true })
                    .eq('is_completed', false);

                if (!error && count !== null && count > 0) {
                    triggerNotification(
                        'Pengingat Tugas', 
                        `Anda memiliki ${count} tugas yang belum selesai. Yuk kerjakan sekarang!`
                    );
                    localStorage.setItem('last_general_reminder_ts', now.getTime().toString());
                }
            }

            // Daily Checklist Reminder
            const dailyReminderTime = localStorage.getItem('daily_reminder_time') || '20:00';
            const [remHour, remMin] = dailyReminderTime.split(':').map(Number);
            
            const lastDailyReminderStr = localStorage.getItem('last_daily_reminder_ts');
            const lastDailyReminder = lastDailyReminderStr ? parseInt(lastDailyReminderStr) : 0;
            
            if (now.getHours() === remHour && now.getMinutes() >= remMin && now.getMinutes() < remMin + 5) {
                const lastReminderDate = new Date(lastDailyReminder);
                if (lastReminderDate.getDate() !== now.getDate() || lastReminderDate.getMonth() !== now.getMonth() || lastReminderDate.getFullYear() !== now.getFullYear()) {
                    const dateStr = now.toLocaleDateString('en-CA');
                    const { data: templates } = await supabase.from('daily_task_templates').select('id');
                    const { data: completedTasks } = await supabase.from('daily_tasks').select('template_id').eq('date', dateStr).eq('is_completed', true);
                    
                    const totalTemplates = templates?.length || 0;
                    const totalCompleted = completedTasks?.length || 0;
                    
                    if (totalTemplates > 0 && totalCompleted < totalTemplates) {
                        const notifDaily = localStorage.getItem('notif_daily_reminder') !== 'false';
                        if (notifDaily) {
                            triggerNotification(
                                'Pengingat Daily Checklist',
                                `Anda masih memiliki ${totalTemplates - totalCompleted} checklist harian yang belum selesai. Yuk selesaikan!`
                            );
                        }
                        
                        const notifStreak = localStorage.getItem('notif_streak_alerts') !== 'false';
                        if (notifStreak) {
                            triggerNotification(
                                'Jangan putus streak Anda! 🔥',
                                `Selesaikan tugas harian Anda sekarang untuk menjaga streak Anda.`,
                                'warning'
                            );
                        }
                        
                        localStorage.setItem('last_daily_reminder_ts', now.getTime().toString());
                    } else if (totalTemplates > 0 && totalCompleted === totalTemplates) {
                        localStorage.setItem('last_daily_reminder_ts', now.getTime().toString());
                    }
                }
            }

        } catch (error) {
            console.error("Notification check failed:", error);
        }
    };

    const triggerNotification = (title: string, body: string, type: 'info' | 'success' | 'warning' | 'error' = 'info') => {
        const soundId = localStorage.getItem('notification_sound_id') || 'default';
        const soundConfig = NOTIFICATION_SOUNDS.find(s => s.id === soundId) || NOTIFICATION_SOUNDS[0];
        
        try {
            const audio = new Audio(soundConfig.url);
            audio.play().catch(e => console.warn("Cannot play sound:", e));
        } catch (e) {
            console.warn("Audio setup failed");
        }

        if (Notification.permission === 'granted') {
            try {
                if ('serviceWorker' in navigator) {
                    navigator.serviceWorker.ready.then(registration => {
                        registration.showNotification(title, {
                            body,
                            icon: 'https://i.ibb.co.com/nqYKsJTY/photo-6120477617308765612-x.jpg',
                            tag: 'zenith-reminder',
                            requireInteraction: true
                        });
                    });
                } else {
                    new Notification(title, {
                        body,
                        icon: 'https://i.ibb.co.com/nqYKsJTY/photo-6120477617308765612-x.jpg',
                        tag: 'zenith-reminder'
                    } as any);
                }
            } catch (e) {
                console.warn("System notification failed", e);
            }
        }

        addToast(title, body, type);
        saveNotification(title, body, type);

        // --- TELEGRAM NOTIFICATION ---
        // Dipindahkan ke server.ts agar berjalan di background
        // const message = `<b>${title}</b>\n\n${body}`;
        // sendTelegramMessage(message);
    };

    const intervalId = setInterval(checkNotifications, 60000);
    checkNotifications();
    return () => clearInterval(intervalId);
  }, [session, isPinLocked]);


  const handlePinSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      const savedPin = localStorage.getItem('app_pin');
      if (enteredPin === savedPin) {
          setIsPinLocked(false);
          setPinError(false);
      } else {
          setPinError(true);
          setEnteredPin('');
      }
  };

  const handleBiometricUnlock = async () => {
      if (!biometricCredId) return;
      try {
          const success = await verifyBiometrics(biometricCredId);
          if (success) {
              setIsPinLocked(false);
              setPinError(false);
          }
      } catch (error) {
          console.error("Biometric unlock failed:", error);
          setPinError(true);
      }
  };

  const renderPage = () => {
    if (activePage === 'create_user') {
        if (session?.user?.email !== ADMIN_EMAIL) {
            return <Dashboard setActivePage={setActivePage} />;
        }
        return <CreateUser />;
    }

    switch (activePage) {
      case 'dashboard':
        return <Dashboard setActivePage={setActivePage} />;
      case 'productivity':
        return <Productivity isWidgetMode={isWidgetMode} />;
      case 'finance':
        return <FinanceTracker />;
      case 'business':
        return <BusinessTracker />;
      case 'wallet':
        return <Wallet />;
      case 'reports':
        return <Reports />;
      case 'settings':
        return <Settings />;
      case 'debt':
        return <DebtTracker />;
      default:
        return <Dashboard setActivePage={setActivePage} />;
    }
  };

  const pageVariants = {
    initial: { opacity: 0, y: 20 },
    in: { opacity: 1, y: 0 },
    out: { opacity: 0, y: -20 },
  };

  const pageTransition: Transition = {
    type: 'tween',
    ease: 'anticipate',
    duration: 0.4,
  };
  
  if (loading) {
    return (
        <div className="bg-dark text-light-text min-h-screen flex items-center justify-center">
            <p>Loading...</p>
        </div>
    );
  }

  if (!session) {
    if (showAuth) {
      return <AuthPage onBack={() => setShowAuth(false)} />;
    }
    return <LandingPage onLoginClick={() => setShowAuth(true)} />;
  }

  if (accountStatus === 'expired') {
      return (
          <div className="bg-dark text-light-text min-h-screen flex items-center justify-center p-4">
              <div className="bg-slate-800 p-8 rounded-2xl shadow-2xl max-w-md w-full border border-slate-700 text-center relative overflow-hidden">
                  <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-yellow-500 to-amber-600"></div>
                  <div className="w-16 h-16 bg-yellow-500/20 text-yellow-500 rounded-full flex items-center justify-center mx-auto mb-6">
                      <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                      </svg>
                  </div>
                  <h2 className="text-2xl font-bold mb-2">Masa Trial Habis</h2>
                  <p className="text-medium-text text-sm mb-6">Masa percobaan gratis 30 hari Anda telah berakhir. Upgrade ke Premium untuk terus menggunakan fitur lengkap Self Finance Tracker.</p>
                  
                  <div className="bg-slate-700/50 p-4 rounded-xl mb-6 text-left border border-slate-600">
                      <p className="text-xs text-medium-text uppercase tracking-wider font-semibold mb-2">Harga Berlangganan</p>
                      <p className="text-2xl font-bold text-white mb-4">Rp 50.000 <span className="text-sm font-normal text-medium-text">/ bulan</span></p>
                      
                      <div className="space-y-3">
                          <div>
                              <p className="text-xs text-medium-text mb-1">Transfer BCA</p>
                              <p className="font-mono text-white tracking-wider">1234567890 <span className="text-medium-text text-xs ml-1">(A.n. Admin)</span></p>
                          </div>
                          <div>
                              <p className="text-xs text-medium-text mb-1">E-Wallet (GoPay/OVO/Dana)</p>
                              <p className="font-mono text-white tracking-wider">081234567890</p>
                          </div>
                      </div>
                  </div>

                  <a 
                      href={`https://wa.me/6281234567890?text=Halo%20Admin,%20saya%20ingin%20konfirmasi%20pembayaran%20berlangganan%20aplikasi%20Self%20Finance%20Tracker%20untuk%20email:%20${session?.user?.email}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full flex items-center justify-center gap-2 p-3 bg-green-600 hover:bg-green-500 text-white rounded-xl font-bold transition-colors mb-3"
                  >
                      <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 0 0-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"/></svg>
                      Konfirmasi via WhatsApp
                  </a>

                  <button 
                      onClick={() => supabase.auth.signOut()}
                      className="w-full p-3 bg-transparent border border-slate-700 hover:bg-slate-700 text-light-text rounded-xl font-bold transition-colors"
                  >
                      Keluar
                  </button>
              </div>
          </div>
      );
  }

  if (isPinLocked) {
      return (
          <div className="bg-dark text-light-text min-h-screen flex items-center justify-center p-4">
              <motion.div 
                  initial={{ scale: 0.9, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className="bg-slate-800 p-8 rounded-2xl shadow-2xl max-w-sm w-full border border-slate-700 text-center"
              >
                  <div className="w-16 h-16 bg-primary/20 text-primary rounded-full flex items-center justify-center mx-auto mb-6">
                      <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                      </svg>
                  </div>
                  <h2 className="text-2xl font-bold mb-2">Aplikasi Terkunci</h2>
                  <p className="text-medium-text text-sm mb-6">Masukkan PIN Keamanan Anda untuk melanjutkan.</p>
                  
                  <form onSubmit={handlePinSubmit}>
                      <input
                          type="password"
                          maxLength={6}
                          autoFocus
                          value={enteredPin}
                          onChange={(e) => {
                              setEnteredPin(e.target.value.replace(/[^0-9]/g, ''));
                              setPinError(false);
                          }}
                          className={`w-full p-4 rounded-xl bg-dark text-light-text border ${pinError ? 'border-red-500 focus:ring-red-500' : 'border-slate-600 focus:border-primary focus:ring-primary'} focus:outline-none focus:ring-1 tracking-[1em] font-mono text-center text-2xl mb-4 transition-colors`}
                          placeholder="••••"
                      />
                      {pinError && <p className="text-red-400 text-sm mb-4">PIN salah. Silakan coba lagi.</p>}
                      <button 
                          type="submit"
                          className="w-full p-3 bg-primary hover:bg-primary-dark text-white rounded-xl font-bold transition-colors mb-3"
                      >
                          Buka
                      </button>
                      
                      {biometricCredId && (
                          <button 
                              type="button"
                              onClick={handleBiometricUnlock}
                              className="w-full p-3 bg-slate-700 hover:bg-slate-600 text-light-text rounded-xl font-bold transition-colors flex items-center justify-center gap-2"
                          >
                              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 11c0 3.517-1.009 6.799-2.753 9.571m-3.44-2.04l.054-.09A13.916 13.916 0 008 11a4 4 0 118 0c0 1.017-.07 2.019-.203 3m-2.118 6.844A21.88 21.88 0 0015.171 17m3.839 1.132c.645-2.266.99-4.659.99-7.132A8 8 0 008 4.07M3 15.364c.64-1.319 1-2.8 1-4.364 0-1.457.39-2.823 1.07-4" />
                              </svg>
                              Gunakan Sidik Jari / Wajah
                          </button>
                      )}
                  </form>
              </motion.div>
          </div>
      );
  }

  return (
    <div className="bg-dark text-light-text min-h-screen flex selection:bg-primary selection:text-white relative">
      {!isWidgetMode && (
          <Sidebar 
            activePage={activePage} 
            setActivePage={setActivePage} 
            isOpen={isSidebarOpen}
            setIsOpen={setIsSidebarOpen}
          />
      )}
      <main className="flex-1 flex flex-col min-w-0 relative">
        {!isWidgetMode && (
            <header className="sticky top-0 z-30 flex items-center justify-between px-4 sm:px-8 py-3 bg-dark/80 backdrop-blur-md border-b border-slate-800 h-16 sm:h-20 transition-all">
                 <div className="flex items-center gap-4">
                    <button 
                      className="md:hidden text-light-text p-2 rounded-md hover:bg-slate-800 transition-colors"
                      onClick={() => setIsSidebarOpen(true)}
                      aria-label="Open menu"
                    >
                      <MenuIcon />
                    </button>
                    <h1 className="hidden sm:block text-xl sm:text-2xl font-bold bg-gradient-to-r from-primary-light to-white bg-clip-text text-transparent tracking-tight">
                        Self Finance Tracker
                    </h1>
                 </div>
                 <NotificationCenter />
            </header>
        )}

        <div className={`flex-1 ${isWidgetMode ? 'p-2' : 'p-4 sm:p-6'}`}>
          <AnimatePresence mode="wait">
            <motion.div
              key={activePage}
              initial="initial"
              animate="in"
              exit="out"
              variants={pageVariants}
              transition={pageTransition}
            >
              {renderPage()}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
};

export default App;
