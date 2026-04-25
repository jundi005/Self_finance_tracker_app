
import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabaseClient';
import Card from '../components/Card';
import { UploadIcon, UserPlusIcon, TrashIcon, EditIcon } from '../components/icons/Icons';
import { motion, AnimatePresence } from 'framer-motion';
import { NOTIFICATION_SOUNDS } from '../constants';
import { getFormattedDate, ISLAMIC_MONTHS, getHijriDate } from '../lib/dateUtils';
import { FinanceCategoryWithBudget } from '../types';
import { isBiometricsAvailable, registerBiometrics } from '../lib/biometrics';

const Settings: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  
  // Settings Preferences
  const [dateType, setDateType] = useState<string>('gregorian');
  const [selectedSoundId, setSelectedSoundId] = useState<string>('default');
  const [dailyReminderTime, setDailyReminderTime] = useState<string>('20:00');
  const [notifBudgetAlerts, setNotifBudgetAlerts] = useState<boolean>(true);
  const [notifDailyReminder, setNotifDailyReminder] = useState<boolean>(true);
  const [notifStreakAlerts, setNotifStreakAlerts] = useState<boolean>(true);
  
  // Telegram Settings
  const [telegramBotToken, setTelegramBotToken] = useState<string>('');
  const [telegramChatId, setTelegramChatId] = useState<string>('');
  
  const [message, setMessage] = useState<{type: 'success'|'error', text: string} | null>(null);

  // Tabs
  const [activeTab, setActiveTab] = useState('main');

  const tabs = [
    { id: 'profil', label: 'Profil', icon: <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"></path></svg> },
    { id: 'tanggal', label: 'Pengaturan Tanggal', icon: <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"></path></svg> },
    { id: 'notifikasi', label: 'Notifikasi', icon: <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"></path></svg> },
    { id: 'budgeting', label: 'Budgeting (Kategori & Budget)', icon: <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z"></path></svg> },
    { id: 'list_settings', label: 'List Settings (Daily)', icon: <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01"></path></svg> },
    { id: 'keamanan', label: 'Keamanan & PIN', icon: <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"></path></svg> },
  ];

  // Helper untuk preview tanggal dinamis
  const [todayGregorian, setTodayGregorian] = useState('');
  const [todayHijri, setTodayHijri] = useState('');

  // Budgeting State
  const [categories, setCategories] = useState<FinanceCategoryWithBudget[]>([]);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [editingCategory, setEditingCategory] = useState<FinanceCategoryWithBudget | null>(null);

  // Monthly Budgeting State
  const initialPref = localStorage.getItem('date_preference') || 'gregorian';
  const now = new Date();
  const initialHijri = getHijriDate(now);
  
  const [budgetCalendarType, setBudgetCalendarType] = useState<'gregorian' | 'hijri'>(initialPref as any);
  const [selectedMonth, setSelectedMonth] = useState(initialPref === 'hijri' ? initialHijri.monthIdx + 1 : now.getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(initialPref === 'hijri' ? initialHijri.year : now.getFullYear());
  const [monthlyBudgets, setMonthlyBudgets] = useState<Record<string, number>>({});
  const [dbError, setDbError] = useState(false);

  // Security PIN State
  const [pinEnabled, setPinEnabled] = useState(false);
  const [showPinSetup, setShowPinSetup] = useState(false);
  const [tempPin, setTempPin] = useState('');
  const [biometricSupported, setBiometricSupported] = useState(false);
  const [biometricEnabled, setBiometricEnabled] = useState(false);

  // Daily Templates State
  const [dailyTemplates, setDailyTemplates] = useState<any[]>([]);
  const [newTemplateName, setNewTemplateName] = useState('');
  const [newTemplateReminder, setNewTemplateReminder] = useState('');
  const [editingTemplate, setEditingTemplate] = useState<any | null>(null);

  const updatePreviews = () => {
    const now = new Date();
    const greg = new Intl.DateTimeFormat('id-ID', { dateStyle: 'full' }).format(now);
    setTodayGregorian(greg);
    
    const originalPref = localStorage.getItem('date_preference');
    localStorage.setItem('date_preference', 'hijri');
    setTodayHijri(getFormattedDate(now, 'full'));
    
    if (originalPref) {
        localStorage.setItem('date_preference', originalPref);
    } else {
        localStorage.removeItem('date_preference');
    }
  };

  const fetchCategories = async () => {
      const { data, error } = await supabase.from('finance_categories').select('*').order('name');
      if (data) setCategories(data);
  };

  const fetchMonthlyBudgets = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      
      const { data, error } = await supabase
          .from('monthly_budgets')
          .select('*')
          .eq('user_id', user.id)
          .eq('month', selectedMonth)
          .eq('year', selectedYear)
          .eq('calendar_type', budgetCalendarType);
          
      if (error) {
          if (error.code === '42P01' || error.message.includes('does not exist') || error.message.includes('calendar_type')) {
              setDbError(true);
          }
          return;
      }
      
      if (data) {
          setDbError(false);
          const budgetMap: Record<string, number> = {};
          data.forEach(b => {
              budgetMap[b.category_id] = b.amount;
          });
          setMonthlyBudgets(budgetMap);
      }
  };

  useEffect(() => {
      fetchMonthlyBudgets();
  }, [selectedMonth, selectedYear, budgetCalendarType]);

  const fetchDailyTemplates = async () => {
      const { data, error } = await supabase.from('daily_task_templates').select('*').order('created_at');
      if (data) setDailyTemplates(data);
  };

  useEffect(() => {
    const fetchProfile = async () => {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
            setFullName(user.user_metadata?.full_name || '');
            setEmail(user.email || '');
            setAvatarUrl(user.user_metadata?.avatar_url || null);
            
            const savedDateType = localStorage.getItem('date_preference') || 'gregorian';
            setDateType(savedDateType);

            const savedSound = localStorage.getItem('notification_sound_id') || 'default';
            setSelectedSoundId(savedSound);

            const savedReminder = localStorage.getItem('daily_reminder_time') || '20:00';
            setDailyReminderTime(savedReminder);

            const savedBudgetAlerts = localStorage.getItem('notif_budget_alerts');
            if (savedBudgetAlerts !== null) setNotifBudgetAlerts(savedBudgetAlerts === 'true');

            const savedDailyRem = localStorage.getItem('notif_daily_reminder');
            if (savedDailyRem !== null) setNotifDailyReminder(savedDailyRem === 'true');

            const savedStreakAlerts = localStorage.getItem('notif_streak_alerts');
            if (savedStreakAlerts !== null) setNotifStreakAlerts(savedStreakAlerts === 'true');

            // Load Telegram Settings
            const savedBotToken = localStorage.getItem('telegram_bot_token') || '';
            setTelegramBotToken(savedBotToken);
            const savedChatId = localStorage.getItem('telegram_chat_id') || '';
            setTelegramChatId(savedChatId);

            const savedPin = localStorage.getItem('app_pin');
            if (savedPin) setPinEnabled(true);

            const savedBio = localStorage.getItem('biometric_credential_id');
            if (savedBio) setBiometricEnabled(true);
        }
        
        isBiometricsAvailable().then(setBiometricSupported);
        updatePreviews();
        fetchCategories();
        fetchMonthlyBudgets();
        fetchDailyTemplates();
        setLoading(false);
    };
    fetchProfile();
  }, []);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
        const file = e.target.files[0];
        if (file.size > 2 * 1024 * 1024) {
            alert("Ukuran file maksimal 2MB");
            return;
        }
        setAvatarFile(file);
        setAvatarPreview(URL.createObjectURL(file));
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage(null);

    try {
        let uploadedUrl = avatarUrl;

        if (avatarFile) {
            const fileExt = avatarFile.name.split('.').pop();
            const sanitizedFileName = `${Date.now()}_profile.${fileExt}`;
            const filePath = `public/${sanitizedFileName}`;

            const { error: uploadError } = await supabase.storage
                .from('avatars')
                .upload(filePath, avatarFile, {
                    cacheControl: '3600',
                    upsert: false
                });

            if (uploadError) throw new Error(`Gagal upload foto: ${uploadError.message}`);

            const { data } = supabase.storage.from('avatars').getPublicUrl(filePath);
            uploadedUrl = data.publicUrl;
        }

        const { error } = await supabase.auth.updateUser({
            data: {
                full_name: fullName,
                avatar_url: uploadedUrl
            }
        });

        if (error) throw error;

        localStorage.setItem('date_preference', dateType);
        localStorage.setItem('notification_sound_id', selectedSoundId);
        localStorage.setItem('daily_reminder_time', dailyReminderTime);
        localStorage.setItem('notif_budget_alerts', notifBudgetAlerts.toString());
        localStorage.setItem('notif_daily_reminder', notifDailyReminder.toString());
        localStorage.setItem('notif_streak_alerts', notifStreakAlerts.toString());

        // Save Telegram Settings
        localStorage.setItem('telegram_bot_token', telegramBotToken);
        localStorage.setItem('telegram_chat_id', telegramChatId);

        // Update profiles table with telegram_chat_id
        const { data: { user: currentUser } } = await supabase.auth.getUser();
        if (currentUser) {
            const { error: profileError } = await supabase.from('profiles').update({ telegram_chat_id: telegramChatId }).eq('id', currentUser.id);
            if (profileError && profileError.message.includes('column "telegram_chat_id" of relation "profiles" does not exist')) {
                console.warn("Column telegram_chat_id missing in profiles table. Please add it: ALTER TABLE profiles ADD COLUMN telegram_chat_id TEXT;");
            }
        }

        setMessage({ type: 'success', text: 'Profil dan pengaturan berhasil diperbarui!' });
        setAvatarUrl(uploadedUrl);
        setAvatarFile(null);
        setAvatarPreview(null);
        
        updatePreviews();
        window.dispatchEvent(new Event('storage'));

    } catch (error: any) {
        setMessage({ type: 'error', text: error.message || "Gagal memperbarui profil." });
    } finally {
        setLoading(false);
    }
  };

  // Budgeting Handlers
  const handleAddCategory = async () => {
      if (!newCategoryName.trim()) return;
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const newCat = {
          user_id: user.id,
          name: newCategoryName.trim(),
          budget: 0 // Default legacy budget
      };

      const { data, error } = await supabase.from('finance_categories').insert(newCat).select().single();
      if (!error && data) {
          setCategories([...categories, data]);
          setNewCategoryName('');
      }
  };

  const handleUpdateCategoryName = async () => {
      if (!editingCategory || !editingCategory.name.trim()) return;
      const { error } = await supabase.from('finance_categories')
          .update({ name: editingCategory.name.trim() })
          .eq('id', editingCategory.id);
      
      if (!error) {
          setCategories(categories.map(c => c.id === editingCategory.id ? { ...c, name: editingCategory.name } : c));
          setEditingCategory(null);
      }
  };

  const handleSaveMonthlyBudget = async (categoryId: string, amount: number) => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // Check if exists
      const { data: existing } = await supabase
          .from('monthly_budgets')
          .select('id')
          .eq('user_id', user.id)
          .eq('category_id', categoryId)
          .eq('month', selectedMonth)
          .eq('year', selectedYear)
          .eq('calendar_type', budgetCalendarType)
          .single();

      if (amount <= 0 || isNaN(amount)) {
          if (existing) {
              await supabase.from('monthly_budgets').delete().eq('id', existing.id);
          }
          const newBudgets = { ...monthlyBudgets };
          delete newBudgets[categoryId];
          setMonthlyBudgets(newBudgets);
          setMessage({ type: 'success', text: 'Budget dihapus!' });
      } else {
          if (existing) {
              await supabase
                  .from('monthly_budgets')
                  .update({ amount })
                  .eq('id', existing.id);
          } else {
              await supabase
                  .from('monthly_budgets')
                  .insert({
                      user_id: user.id,
                      category_id: categoryId,
                      month: selectedMonth,
                      year: selectedYear,
                      amount,
                      calendar_type: budgetCalendarType
                  });
          }
          setMonthlyBudgets(prev => ({ ...prev, [categoryId]: amount }));
          setMessage({ type: 'success', text: 'Budget bulan ini berhasil disimpan!' });
      }
      setTimeout(() => setMessage(null), 3000);
  };

  const handleDeleteCategory = async (id: string) => {
      if (!window.confirm("Hapus kategori ini?")) return;
      const { error } = await supabase.from('finance_categories').delete().eq('id', id);
      if (error) {
          alert("Gagal menghapus kategori. Pastikan tidak ada transaksi yang menggunakan kategori ini.");
      } else {
          setCategories(categories.filter(c => c.id !== id));
      }
  };

  // Daily Template Handlers
  const handleAddTemplate = async () => {
      if (!newTemplateName.trim()) return;
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const newTemplate = {
          user_id: user.id,
          task_name: newTemplateName.trim(),
          reminder_time: newTemplateReminder || null
      };

      const { data, error } = await supabase.from('daily_task_templates').insert(newTemplate).select().single();
      if (!error && data) {
          setDailyTemplates([...dailyTemplates, data]);
          setNewTemplateName('');
          setNewTemplateReminder('');
      } else if (error) {
          // Fallback if column doesn't exist yet
          if (error.code === '42703') {
              alert("Kolom reminder_time belum ada di database. Silakan jalankan SQL: ALTER TABLE daily_task_templates ADD COLUMN reminder_time TIME NULL;");
          } else {
              alert("Gagal menambahkan template.");
          }
      }
  };

  const handleUpdateTemplate = async () => {
      if (!editingTemplate || !editingTemplate.task_name.trim()) return;
      const { error } = await supabase.from('daily_task_templates')
          .update({ 
              task_name: editingTemplate.task_name.trim(),
              reminder_time: editingTemplate.reminder_time || null
          })
          .eq('id', editingTemplate.id);
      
      if (!error) {
          setDailyTemplates(dailyTemplates.map(t => t.id === editingTemplate.id ? editingTemplate : t));
          setEditingTemplate(null);
      } else {
          if (error.code === '42703') {
              alert("Kolom reminder_time belum ada di database. Silakan jalankan SQL: ALTER TABLE daily_task_templates ADD COLUMN reminder_time TIME NULL;");
          } else {
              alert("Gagal memperbarui template.");
          }
      }
  };

  const handleDeleteTemplate = async (id: string) => {
      if (!window.confirm("Hapus template ini?")) return;
      const { error } = await supabase.from('daily_task_templates').delete().eq('id', id);
      if (!error) {
          setDailyTemplates(dailyTemplates.filter(t => t.id !== id));
      }
  };

  // PIN Handlers
  const handleSavePin = () => {
      if (tempPin.length >= 4) {
          localStorage.setItem('app_pin', tempPin);
          setPinEnabled(true);
          setShowPinSetup(false);
          setTempPin('');
          setMessage({ type: 'success', text: 'PIN berhasil diaktifkan!' });
      } else {
          setMessage({ type: 'error', text: 'PIN minimal 4 digit.' });
      }
  };

  const handleRemovePin = () => {
      if (window.confirm("Nonaktifkan PIN Keamanan?")) {
          localStorage.removeItem('app_pin');
          localStorage.removeItem('biometric_credential_id');
          setPinEnabled(false);
          setBiometricEnabled(false);
          setMessage({ type: 'success', text: 'PIN berhasil dinonaktifkan!' });
      }
  };

  const handleToggleBiometrics = async () => {
      if (biometricEnabled) {
          localStorage.removeItem('biometric_credential_id');
          setBiometricEnabled(false);
          setMessage({ type: 'success', text: 'Biometrik dinonaktifkan.' });
      } else {
          try {
              const credId = await registerBiometrics(email || 'user');
              localStorage.setItem('biometric_credential_id', credId);
              setBiometricEnabled(true);
              setMessage({ type: 'success', text: 'Biometrik berhasil diaktifkan!' });
          } catch (error: any) {
              setMessage({ type: 'error', text: 'Gagal mengaktifkan biometrik: ' + error.message });
          }
      }
  };

  if (loading && !fullName) return <p className="text-center p-4">Loading settings...</p>;

  if (activeTab === 'main') {
      return (
          <div className="space-y-6 pb-10 max-w-2xl mx-auto">
              <h1 className="text-3xl font-bold text-light-text mb-6">Pengaturan</h1>
              <div className="grid grid-cols-1 gap-3">
                  {tabs.map((tab) => (
                      <button
                          key={tab.id}
                          onClick={() => setActiveTab(tab.id)}
                          className="flex items-center justify-between p-4 bg-dark-card border border-slate-700 rounded-2xl hover:bg-slate-800 hover:border-primary/50 transition-all group shadow-sm"
                      >
                          <div className="flex items-center gap-4">
                              <div className="p-3 bg-dark-accent rounded-xl text-primary group-hover:bg-primary/20 transition-colors">
                                  {tab.icon}
                              </div>
                              <span className="font-semibold text-light-text text-base text-left">{tab.label}</span>
                          </div>
                          <svg className="w-5 h-5 text-medium-text group-hover:text-primary transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7"></path></svg>
                      </button>
                  ))}
              </div>
          </div>
      );
  }

  return (
    <div className="space-y-6 pb-10 max-w-3xl mx-auto">
        <button 
            onClick={() => setActiveTab('main')} 
            className="flex items-center gap-2 text-medium-text hover:text-light-text transition-colors mb-6 bg-dark-card px-4 py-2 rounded-full border border-slate-700 w-fit"
        >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7"></path></svg>
            Kembali ke Pengaturan
        </button>

        <AnimatePresence>
        {message && (
            <motion.div 
                initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                className={`p-4 rounded-xl border ${message.type === 'success' ? 'bg-emerald-500/10 border-emerald-500/50 text-emerald-400' : 'bg-red-500/10 border-red-500/50 text-red-400'}`}
            >
                {message.text}
            </motion.div>
        )}
        </AnimatePresence>

        <Card>
            {activeTab === 'profil' && (
                        <form onSubmit={handleUpdateProfile} className="space-y-6">
                            <h2 className="text-xl font-semibold text-light-text">Profil Pengguna</h2>
                            
                            <div className="flex flex-col items-center mb-6">
                                <div className="w-24 h-24 rounded-full bg-dark-accent border-2 border-slate-600 mb-3 overflow-hidden flex items-center justify-center relative shadow-inner">
                                    {avatarPreview ? (
                                        <img src={avatarPreview} alt="Preview" className="w-full h-full object-cover" />
                                    ) : avatarUrl ? (
                                        <img src={avatarUrl} alt="Current" className="w-full h-full object-cover" />
                                    ) : (
                                        <div className="text-3xl font-bold text-primary-light">?</div>
                                    )}
                                </div>
                                <label className="cursor-pointer bg-slate-700 hover:bg-slate-600 text-light-text px-4 py-2 rounded-full text-sm flex items-center gap-2 transition-colors">
                                    <UploadIcon />
                                    Ubah Foto
                                    <input type="file" accept="image/*" onChange={handleImageChange} className="hidden" />
                                </label>
                            </div>

                            <div className="space-y-4">
                                <div>
                                    <label className="block text-sm text-medium-text mb-1">Nama Lengkap</label>
                                    <input
                                        type="text"
                                        value={fullName}
                                        onChange={(e) => setFullName(e.target.value)}
                                        className="w-full p-3 rounded bg-dark-accent text-light-text border border-slate-700 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm text-medium-text mb-1">Email</label>
                                    <input
                                        type="email"
                                        value={email}
                                        disabled
                                        className="w-full p-3 rounded bg-dark-accent opacity-50 text-medium-text cursor-not-allowed border border-slate-800"
                                    />
                                </div>
                            </div>
                            <div className="pt-6 border-t border-slate-700">
                                <button type="submit" disabled={loading} className="w-full p-3 bg-primary hover:bg-primary-dark rounded-lg font-bold transition-colors disabled:bg-primary-light disabled:cursor-not-allowed text-white shadow-lg shadow-primary/20">
                                    {loading ? 'Menyimpan...' : 'Simpan Profil'}
                                </button>
                            </div>
                        </form>
                    )}

                    {activeTab === 'tanggal' && (
                        <form onSubmit={handleUpdateProfile} className="space-y-6">
                            <h2 className="text-xl font-semibold text-light-text">Pengaturan Tanggal</h2>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <button
                                    type="button"
                                    onClick={() => setDateType('gregorian')}
                                    className={`p-4 rounded-xl border text-left transition-all ${
                                        dateType === 'gregorian' 
                                        ? 'bg-primary/20 border-primary text-primary-light' 
                                        : 'bg-dark-accent border-slate-700 text-medium-text hover:border-slate-500'
                                    }`}
                                >
                                    <div className="font-bold mb-1">Masehi (Gregorian)</div>
                                    <div className="text-xs opacity-80">{todayGregorian}</div>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setDateType('hijri')}
                                    className={`p-4 rounded-xl border text-left transition-all ${
                                        dateType === 'hijri' 
                                        ? 'bg-primary/20 border-primary text-primary-light' 
                                        : 'bg-dark-accent border-slate-700 text-medium-text hover:border-slate-500'
                                    }`}
                                >
                                    <div className="font-bold mb-1">Hijriyah (Islamic)</div>
                                    <div className="text-xs opacity-80">{todayHijri}</div>
                                </button>
                            </div>
                            <div className="pt-6 border-t border-slate-700">
                                <button type="submit" disabled={loading} className="w-full p-3 bg-primary hover:bg-primary-dark rounded-lg font-bold transition-colors disabled:bg-primary-light disabled:cursor-not-allowed text-white shadow-lg shadow-primary/20">
                                    Simpan Pengaturan
                                </button>
                            </div>
                        </form>
                    )}

                    {activeTab === 'notifikasi' && (
                        <form onSubmit={handleUpdateProfile} className="space-y-6">
                            <h2 className="text-xl font-semibold text-light-text">Pengaturan Notifikasi</h2>
                            <div className="space-y-4">
                                <div>
                                    <label className="block text-sm text-medium-text mb-1">Suara Notifikasi</label>
                                    <select
                                        value={selectedSoundId}
                                        onChange={(e) => setSelectedSoundId(e.target.value)}
                                        className="w-full p-3 rounded bg-dark-accent text-light-text border border-slate-700 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                                    >
                                        <option value="default">Default</option>
                                        <option value="chime">Chime</option>
                                        <option value="bell">Bell</option>
                                        <option value="silent">Silent</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-sm text-medium-text mb-1">Waktu Pengingat Daily Checklist</label>
                                    <input
                                        type="time"
                                        value={dailyReminderTime}
                                        onChange={(e) => setDailyReminderTime(e.target.value)}
                                        className="w-full p-3 rounded bg-dark-accent text-light-text border border-slate-700 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                                    />
                                    <p className="text-xs text-medium-text mt-1">Notifikasi akan muncul setiap hari pada jam ini jika ada checklist yang belum selesai.</p>
                                </div>

                                <div className="space-y-3 pt-4 border-t border-slate-700/50">
                                    <h3 className="text-sm font-bold text-light-text mb-2">Pilih Notifikasi</h3>
                                    
                                    <label className="flex items-center justify-between p-3 rounded-lg bg-dark-accent border border-slate-700 cursor-pointer hover:border-primary/50 transition-colors">
                                        <div>
                                            <p className="text-sm font-medium text-light-text">Peringatan Budget</p>
                                            <p className="text-xs text-medium-text">Notifikasi saat pengeluaran mencapai 80% atau 100% dari budget.</p>
                                        </div>
                                        <div className="relative inline-block w-10 mr-2 align-middle select-none transition duration-200 ease-in">
                                            <input type="checkbox" checked={notifBudgetAlerts} onChange={(e) => setNotifBudgetAlerts(e.target.checked)} className="toggle-checkbox absolute block w-5 h-5 rounded-full bg-white border-4 appearance-none cursor-pointer transition-transform duration-200 ease-in-out" style={{ transform: notifBudgetAlerts ? 'translateX(100%)' : 'translateX(0)', borderColor: notifBudgetAlerts ? '#8b5cf6' : '#475569' }}/>
                                            <label className={`toggle-label block overflow-hidden h-5 rounded-full cursor-pointer transition-colors duration-200 ease-in-out ${notifBudgetAlerts ? 'bg-primary' : 'bg-slate-600'}`}></label>
                                        </div>
                                    </label>

                                    <label className="flex items-center justify-between p-3 rounded-lg bg-dark-accent border border-slate-700 cursor-pointer hover:border-primary/50 transition-colors">
                                        <div>
                                            <p className="text-sm font-medium text-light-text">Pengingat Daily Checklist</p>
                                            <p className="text-xs text-medium-text">Pengingat harian sesuai jam yang ditentukan di atas.</p>
                                        </div>
                                        <div className="relative inline-block w-10 mr-2 align-middle select-none transition duration-200 ease-in">
                                            <input type="checkbox" checked={notifDailyReminder} onChange={(e) => setNotifDailyReminder(e.target.checked)} className="toggle-checkbox absolute block w-5 h-5 rounded-full bg-white border-4 appearance-none cursor-pointer transition-transform duration-200 ease-in-out" style={{ transform: notifDailyReminder ? 'translateX(100%)' : 'translateX(0)', borderColor: notifDailyReminder ? '#8b5cf6' : '#475569' }}/>
                                            <label className={`toggle-label block overflow-hidden h-5 rounded-full cursor-pointer transition-colors duration-200 ease-in-out ${notifDailyReminder ? 'bg-primary' : 'bg-slate-600'}`}></label>
                                        </div>
                                    </label>

                                    <label className="flex items-center justify-between p-3 rounded-lg bg-dark-accent border border-slate-700 cursor-pointer hover:border-primary/50 transition-colors">
                                        <div>
                                            <p className="text-sm font-medium text-light-text">Penyemangat Streak</p>
                                            <p className="text-xs text-medium-text">Peringatan untuk menjaga streak harian Anda agar tidak putus.</p>
                                        </div>
                                        <div className="relative inline-block w-10 mr-2 align-middle select-none transition duration-200 ease-in">
                                            <input type="checkbox" checked={notifStreakAlerts} onChange={(e) => setNotifStreakAlerts(e.target.checked)} className="toggle-checkbox absolute block w-5 h-5 rounded-full bg-white border-4 appearance-none cursor-pointer transition-transform duration-200 ease-in-out" style={{ transform: notifStreakAlerts ? 'translateX(100%)' : 'translateX(0)', borderColor: notifStreakAlerts ? '#8b5cf6' : '#475569' }}/>
                                            <label className={`toggle-label block overflow-hidden h-5 rounded-full cursor-pointer transition-colors duration-200 ease-in-out ${notifStreakAlerts ? 'bg-primary' : 'bg-slate-600'}`}></label>
                                        </div>
                                    </label>

                                    <div className="pt-4 mt-4 border-t border-slate-700/50">
                                        <h3 className="text-sm font-bold text-light-text mb-3 flex items-center gap-2">
                                            <svg className="w-4 h-4 text-[#0088cc]" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69.01-.03.01-.14-.07-.2-.08-.06-.19-.04-.27-.02-.12.02-1.96 1.25-5.54 3.69-.52.36-1 .53-1.42.52-.47-.01-1.37-.26-2.03-.48-.82-.27-1.47-.42-1.42-.88.03-.24.35-.49.96-.75 3.78-1.65 6.31-2.74 7.58-3.27 3.61-1.51 4.35-1.77 4.84-1.78.11 0 .35.03.5.16.13.11.16.27.18.37.02.12.02.26.01.39z"></path></svg>
                                            Integrasi Telegram Bot
                                        </h3>
                                        <div className="space-y-4">
                                            <div>
                                                <label className="block text-xs text-medium-text mb-1">Bot Token</label>
                                                <input
                                                    type="password"
                                                    value={telegramBotToken}
                                                    onChange={(e) => setTelegramBotToken(e.target.value)}
                                                    placeholder="Bot Token dari @BotFather"
                                                    className="w-full p-2.5 rounded bg-dark text-light-text border border-slate-700 focus:border-primary focus:outline-none text-xs"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-xs text-medium-text mb-1">Chat ID</label>
                                                <input
                                                    type="text"
                                                    value={telegramChatId}
                                                    onChange={(e) => setTelegramChatId(e.target.value)}
                                                    placeholder="Chat ID Anda (Gunakan @userinfobot)"
                                                    className="w-full p-2.5 rounded bg-dark text-light-text border border-slate-700 focus:border-primary focus:outline-none text-xs"
                                                />
                                            </div>
                                            <p className="text-[10px] text-slate-500 italic">
                                                Bot ini akan mengirimkan notifikasi produktivitas ke akun Telegram Anda.
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            </div>
                            <div className="pt-6 border-t border-slate-700 space-y-3">
                                <button 
                                    type="button" 
                                    onClick={() => {
                                        if (Notification.permission !== 'granted') {
                                            Notification.requestPermission().then(perm => {
                                                if (perm === 'granted') {
                                                    alert("Izin diberikan! Coba klik tombol test lagi.");
                                                } else {
                                                    alert("Izin notifikasi ditolak oleh browser.");
                                                }
                                            });
                                        } else {
                                            if ('serviceWorker' in navigator) {
                                                navigator.serviceWorker.ready.then(registration => {
                                                    registration.showNotification("Test Notifikasi", {
                                                        body: "Jika Anda melihat ini, notifikasi berfungsi dengan baik!",
                                                        icon: 'https://i.ibb.co.com/nqYKsJTY/photo-6120477617308765612-x.jpg',
                                                        tag: 'zenith-test'
                                                    });
                                                });
                                            } else {
                                                new Notification("Test Notifikasi", {
                                                    body: "Jika Anda melihat ini, notifikasi berfungsi dengan baik!",
                                                    icon: 'https://i.ibb.co.com/nqYKsJTY/photo-6120477617308765612-x.jpg'
                                                } as any);
                                            }
                                            
                                            const soundId = localStorage.getItem('notification_sound_id') || 'default';
                                            const soundConfig = NOTIFICATION_SOUNDS.find(s => s.id === soundId) || NOTIFICATION_SOUNDS[0];
                                            try {
                                                const audio = new Audio(soundConfig.url);
                                                audio.play().catch(e => console.warn("Cannot play sound:", e));
                                            } catch (e) {}

                                            // Send Test Telegram Notification
                                            import('../lib/telegram').then(async ({ sendTelegramMessage, getTelegramConfig }) => {
                                                const config = getTelegramConfig();
                                                if (!config || !config.botToken || !config.chatId) {
                                                    alert("Bot Token atau Chat ID belum diisi. Silakan isi dan simpan pengaturan terlebih dahulu.");
                                                    return;
                                                }
                                                const success = await sendTelegramMessage(`<b>Test Notifikasi</b>\n\nJika Anda menerima pesan ini, integrasi Telegram bot Anda sudah berhasil dikonfigurasi! 🔥`);
                                                if (success) {
                                                    alert("Pesan test Telegram berhasil dikirim! Silakan cek Telegram Anda.");
                                                } else {
                                                    alert("Gagal mengirim pesan test Telegram. Pastikan Bot Token dan Chat ID benar, dan Anda sudah memulai obrolan (start) dengan bot Anda.");
                                                }
                                            });
                                        }
                                    }}
                                    className="w-full p-3 bg-slate-700 hover:bg-slate-600 rounded-lg font-bold transition-colors text-white"
                                >
                                    Test Notifikasi
                                </button>
                                <button type="submit" disabled={loading} className="w-full p-3 bg-primary hover:bg-primary-dark rounded-lg font-bold transition-colors disabled:bg-primary-light disabled:cursor-not-allowed text-white shadow-lg shadow-primary/20">
                                    Simpan Pengaturan
                                </button>
                            </div>
                        </form>
                    )}

                    {activeTab === 'budgeting' && (
                        <div className="space-y-6">
                            <h2 className="text-xl font-semibold text-light-text">Kategori & Budgeting Bulanan</h2>
                            <p className="text-medium-text text-sm mb-4">Kelola kategori pengeluaran dan tentukan batas budget spesifik untuk setiap bulan.</p>
                            
                            {dbError && (
                                <div className="p-4 bg-red-500/20 border border-red-500/50 rounded-xl text-red-400 text-sm mb-6">
                                    <p className="font-bold mb-2">Tabel Database Belum Tersedia!</p>
                                    <p>Untuk menggunakan fitur Budget Bulanan, Anda perlu menjalankan SQL berikut di Supabase SQL Editor Anda:</p>
                                    <pre className="mt-2 p-3 bg-slate-900 rounded text-xs overflow-x-auto text-slate-300">
{`CREATE TABLE monthly_budgets (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  category_id UUID REFERENCES finance_categories(id) ON DELETE CASCADE,
  month INTEGER NOT NULL,
  year INTEGER NOT NULL,
  amount NUMERIC NOT NULL DEFAULT 0,
  calendar_type VARCHAR(20) NOT NULL DEFAULT 'gregorian',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id, category_id, month, year, calendar_type)
);`}
                                    </pre>
                                </div>
                            )}

                            <div className="flex flex-col sm:flex-row gap-4 mb-6 bg-slate-800/50 p-4 rounded-xl border border-slate-700/50">
                                <div className="flex-1">
                                    <label className="block text-sm text-medium-text mb-1">Kalender</label>
                                    <select 
                                        value={budgetCalendarType} 
                                        onChange={(e) => {
                                            const newType = e.target.value as 'gregorian' | 'hijri';
                                            setBudgetCalendarType(newType);
                                            const d = new Date();
                                            if (newType === 'hijri') {
                                                const h = getHijriDate(d);
                                                setSelectedMonth(h.monthIdx + 1);
                                                setSelectedYear(h.year);
                                            } else {
                                                setSelectedMonth(d.getMonth() + 1);
                                                setSelectedYear(d.getFullYear());
                                            }
                                        }}
                                        className="w-full p-2.5 rounded-lg bg-dark-accent text-light-text border border-slate-700 focus:border-primary focus:outline-none"
                                    >
                                        <option value="gregorian">Masehi</option>
                                        <option value="hijri">Hijriyah</option>
                                    </select>
                                </div>
                                <div className="flex-1">
                                    <label className="block text-sm text-medium-text mb-1">Bulan</label>
                                    <select 
                                        value={selectedMonth} 
                                        onChange={(e) => setSelectedMonth(Number(e.target.value))}
                                        className="w-full p-2.5 rounded-lg bg-dark-accent text-light-text border border-slate-700 focus:border-primary focus:outline-none"
                                    >
                                        {Array.from({length: 12}, (_, i) => i + 1).map(m => (
                                            <option key={m} value={m}>
                                                {budgetCalendarType === 'hijri' ? ISLAMIC_MONTHS[m - 1] : new Date(2000, m - 1).toLocaleString('id-ID', { month: 'long' })}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div className="flex-1">
                                    <label className="block text-sm text-medium-text mb-1">Tahun</label>
                                    <select 
                                        value={selectedYear} 
                                        onChange={(e) => setSelectedYear(Number(e.target.value))}
                                        className="w-full p-2.5 rounded-lg bg-dark-accent text-light-text border border-slate-700 focus:border-primary focus:outline-none"
                                    >
                                        {[selectedYear - 1, selectedYear, selectedYear + 1].map(y => (
                                            <option key={y} value={y}>{y}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div className="flex flex-col sm:flex-row gap-2 mb-6">
                                <input 
                                    type="text" 
                                    placeholder="Nama Kategori Baru" 
                                    value={newCategoryName}
                                    onChange={(e) => setNewCategoryName(e.target.value)}
                                    className="flex-1 p-3 rounded-xl bg-dark-accent text-light-text border border-slate-700 focus:border-primary focus:outline-none"
                                />
                                <button 
                                    onClick={handleAddCategory}
                                    className="p-3 bg-primary hover:bg-primary-dark text-white rounded-xl font-medium transition-colors shadow-lg shadow-primary/20"
                                >
                                    Tambah Kategori
                                </button>
                            </div>

                            <div className="space-y-3">
                                {categories.map(c => (
                                    <div key={c.id} className="flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-xl bg-slate-700/30 border border-slate-700 gap-4">
                                        {editingCategory?.id === c.id ? (
                                            <div className="flex flex-col sm:flex-row flex-1 gap-2 w-full">
                                                <input 
                                                    value={editingCategory.name} 
                                                    onChange={e => setEditingCategory({...editingCategory, name: e.target.value})}
                                                    className="flex-1 bg-slate-800 p-2.5 rounded-lg text-light-text focus:ring-1 focus:ring-primary focus:outline-none border border-slate-600"
                                                    placeholder="Nama Kategori"
                                                />
                                                <div className="flex gap-2">
                                                    <button onClick={handleUpdateCategoryName} className="px-4 bg-green-500/20 text-green-400 hover:bg-green-500/30 rounded-lg font-medium">Simpan Nama</button>
                                                    <button onClick={() => setEditingCategory(null)} className="px-4 bg-slate-600 text-light-text hover:bg-slate-500 rounded-lg font-medium">Batal</button>
                                                </div>
                                            </div>
                                        ) : (
                                            <>
                                                <div className="flex-1 flex flex-col sm:flex-row sm:items-center gap-4">
                                                    <div className="flex-1">
                                                        <p className="font-semibold text-light-text text-lg">{c.name}</p>
                                                        <div className="flex gap-2 mt-1">
                                                            <button onClick={() => setEditingCategory(c)} className="text-xs text-primary hover:text-primary-light transition-colors">Edit Nama</button>
                                                            <span className="text-slate-600">|</span>
                                                            <button onClick={() => handleDeleteCategory(c.id)} className="text-xs text-red-400 hover:text-red-300 transition-colors">Hapus</button>
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-sm text-medium-text">Budget: Rp</span>
                                                        <input 
                                                            type="number"
                                                            value={monthlyBudgets[c.id] !== undefined ? monthlyBudgets[c.id] : ''}
                                                            onChange={(e) => setMonthlyBudgets({...monthlyBudgets, [c.id]: Number(e.target.value)})}
                                                            placeholder="0"
                                                            className="w-32 p-2 rounded-lg bg-slate-800 text-light-text border border-slate-600 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none text-right"
                                                        />
                                                        <button 
                                                            onClick={() => handleSaveMonthlyBudget(c.id, monthlyBudgets[c.id] || 0)}
                                                            className="px-3 py-2 bg-primary/20 text-primary-light hover:bg-primary/30 rounded-lg text-sm font-medium transition-colors"
                                                        >
                                                            Simpan
                                                        </button>
                                                    </div>
                                                </div>
                                            </>
                                        )}
                                    </div>
                                ))}
                                {categories.length === 0 && (
                                    <p className="text-center text-medium-text py-8 bg-slate-800/30 rounded-xl border border-slate-700/50">Belum ada kategori. Silakan tambahkan di atas.</p>
                                )}
                            </div>
                        </div>
                    )}

                    {activeTab === 'list_settings' && (
                        <div className="space-y-6">
                            <h2 className="text-xl font-semibold text-light-text">List Settings (Daily)</h2>
                            <p className="text-medium-text text-sm mb-4">Kelola daftar tugas harian Anda. Tugas yang ditambahkan di sini akan otomatis muncul di Daily Checklist setiap harinya.</p>
                            
                            <div className="flex flex-col sm:flex-row gap-2 mb-6">
                                <input 
                                    type="text" 
                                    placeholder="Nama Tugas Harian Baru" 
                                    value={newTemplateName}
                                    onChange={(e) => setNewTemplateName(e.target.value)}
                                    className="flex-1 p-3 rounded bg-dark-accent text-light-text border border-slate-700 focus:border-primary focus:outline-none"
                                />
                                <input 
                                    type="time" 
                                    value={newTemplateReminder}
                                    onChange={(e) => setNewTemplateReminder(e.target.value)}
                                    className="w-full sm:w-32 p-3 rounded bg-dark-accent text-light-text border border-slate-700 focus:border-primary focus:outline-none"
                                    title="Tenggat Waktu (Opsional)"
                                />
                                <button 
                                    onClick={handleAddTemplate}
                                    className="p-3 bg-primary hover:bg-primary-dark text-white rounded font-medium transition-colors"
                                >
                                    Tambah
                                </button>
                            </div>

                            <div className="space-y-2">
                                {dailyTemplates.map(t => (
                                    <div key={t.id} className="flex flex-col sm:flex-row sm:items-center justify-between p-3 rounded-lg bg-slate-700/30 border border-slate-700 gap-3">
                                        {editingTemplate?.id === t.id ? (
                                            <div className="flex flex-col sm:flex-row flex-1 gap-2 w-full">
                                                <input 
                                                    value={editingTemplate.task_name} 
                                                    onChange={e => setEditingTemplate({...editingTemplate, task_name: e.target.value})}
                                                    className="flex-1 bg-slate-800 p-2 rounded text-light-text focus:ring-1 focus:ring-primary focus:outline-none border border-slate-600"
                                                    placeholder="Nama Tugas"
                                                />
                                                <input 
                                                    type="time"
                                                    value={editingTemplate.reminder_time || ''} 
                                                    onChange={e => setEditingTemplate({...editingTemplate, reminder_time: e.target.value})}
                                                    className="w-full sm:w-32 bg-slate-800 p-2 rounded text-light-text focus:ring-1 focus:ring-primary focus:outline-none border border-slate-600"
                                                    title="Tenggat Waktu (Opsional)"
                                                />
                                                <div className="flex gap-2">
                                                    <button onClick={handleUpdateTemplate} className="px-3 bg-green-500/20 text-green-400 hover:bg-green-500/30 rounded font-medium">Simpan</button>
                                                    <button onClick={() => setEditingTemplate(null)} className="px-3 bg-slate-600 text-light-text hover:bg-slate-500 rounded font-medium">Batal</button>
                                                </div>
                                            </div>
                                        ) : (
                                            <>
                                                <div className="flex-1">
                                                    <p className="font-semibold text-light-text">{t.task_name}</p>
                                                    {t.reminder_time && (
                                                        <p className="text-xs text-primary mt-1 flex items-center gap-1">
                                                            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                                                            Tenggat: {t.reminder_time.substring(0, 5)}
                                                        </p>
                                                    )}
                                                </div>
                                                <div className="flex gap-2">
                                                    <button onClick={() => setEditingTemplate(t)} className="p-2 text-primary hover:bg-primary/10 rounded transition-colors">
                                                        Edit
                                                    </button>
                                                    <button onClick={() => handleDeleteTemplate(t.id)} className="p-2 text-red-400 hover:bg-red-400/10 rounded transition-colors">
                                                        Hapus
                                                    </button>
                                                </div>
                                            </>
                                        )}
                                    </div>
                                ))}
                                {dailyTemplates.length === 0 && (
                                    <p className="text-center text-medium-text py-4">Belum ada template tugas harian. Silakan tambahkan di atas.</p>
                                )}
                            </div>
                        </div>
                    )}

                    {activeTab === 'keamanan' && (
                        <div className="space-y-6">
                            <h2 className="text-xl font-semibold text-light-text">Keamanan & PIN</h2>
                            <p className="text-medium-text text-sm">Gunakan PIN untuk mengunci aplikasi saat dibuka.</p>
                            
                            <div className="p-4 bg-dark-accent rounded-lg border border-slate-700 flex flex-col sm:flex-row items-center justify-between gap-4">
                                <div>
                                    <p className="font-semibold text-light-text">Status PIN</p>
                                    <p className={`text-sm font-medium ${pinEnabled ? 'text-green-400' : 'text-red-400'}`}>
                                        {pinEnabled ? 'Aktif' : 'Tidak Aktif'}
                                    </p>
                                </div>
                                <div>
                                    {pinEnabled ? (
                                        <button 
                                            onClick={handleRemovePin}
                                            className="px-4 py-2 bg-red-500/20 text-red-400 hover:bg-red-500/30 rounded-lg font-medium transition-colors"
                                        >
                                            Nonaktifkan PIN
                                        </button>
                                    ) : (
                                        <button 
                                            onClick={() => setShowPinSetup(true)}
                                            className="px-4 py-2 bg-primary/20 text-primary-light hover:bg-primary/30 rounded-lg font-medium transition-colors"
                                        >
                                            Aktifkan PIN
                                        </button>
                                    )}
                                </div>
                            </div>

                            {pinEnabled && biometricSupported && (
                                <div className="p-4 bg-dark-accent rounded-lg border border-slate-700 flex flex-col sm:flex-row items-center justify-between gap-4 mt-4">
                                    <div>
                                        <p className="font-semibold text-light-text">Buka dengan Sidik Jari / Wajah</p>
                                        <p className={`text-sm font-medium ${biometricEnabled ? 'text-green-400' : 'text-medium-text'}`}>
                                            {biometricEnabled ? 'Aktif' : 'Tidak Aktif'}
                                        </p>
                                    </div>
                                    <div>
                                        <button 
                                            onClick={handleToggleBiometrics}
                                            className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                                                biometricEnabled 
                                                ? 'bg-red-500/20 text-red-400 hover:bg-red-500/30' 
                                                : 'bg-primary/20 text-primary-light hover:bg-primary/30'
                                            }`}
                                        >
                                            {biometricEnabled ? 'Nonaktifkan Biometrik' : 'Aktifkan Biometrik'}
                                        </button>
                                    </div>
                                </div>
                            )}

                            {showPinSetup && !pinEnabled && (
                                <motion.div 
                                    initial={{ opacity: 0, height: 0 }}
                                    animate={{ opacity: 1, height: 'auto' }}
                                    className="p-4 border border-primary/30 bg-primary/5 rounded-lg space-y-4"
                                >
                                    <h3 className="font-medium text-light-text">Buat PIN Baru</h3>
                                    <input 
                                        type="password" 
                                        maxLength={6}
                                        placeholder="Masukkan 4-6 digit PIN"
                                        value={tempPin}
                                        onChange={(e) => setTempPin(e.target.value.replace(/[^0-9]/g, ''))}
                                        className="w-full p-3 rounded bg-dark text-light-text border border-slate-600 focus:border-primary focus:outline-none tracking-[0.5em] font-mono text-center text-xl"
                                    />
                                    <div className="flex gap-2">
                                        <button 
                                            onClick={handleSavePin}
                                            className="flex-1 p-2 bg-primary hover:bg-primary-dark text-white rounded font-medium transition-colors"
                                        >
                                            Simpan PIN
                                        </button>
                                        <button 
                                            onClick={() => { setShowPinSetup(false); setTempPin(''); }}
                                            className="flex-1 p-2 bg-slate-700 hover:bg-slate-600 text-light-text rounded font-medium transition-colors"
                                        >
                                            Batal
                                        </button>
                                    </div>
                                </motion.div>
                            )}
                        </div>
                    )}
                </Card>
    </div>
  );
};

export default Settings;
