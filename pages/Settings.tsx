
import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabaseClient';
import Card from '../components/Card';
import { UploadIcon, UserPlusIcon, TrashIcon, EditIcon } from '../components/icons/Icons';
import { motion, AnimatePresence } from 'framer-motion';
import { NOTIFICATION_SOUNDS } from '../constants';
import { getFormattedDate } from '../lib/dateUtils';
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
  
  const [message, setMessage] = useState<{type: 'success'|'error', text: string} | null>(null);

  // Tabs
  const [activeTab, setActiveTab] = useState('profil');

  const tabs = [
    { id: 'profil', label: 'Profil' },
    { id: 'tanggal', label: 'Tanggal' },
    { id: 'notifikasi', label: 'Notifikasi' },
    { id: 'budgeting', label: 'Budgeting (Kategori & Budget)' },
    { id: 'list_settings', label: 'List Settings (Daily)' },
    { id: 'keamanan', label: 'Keamanan & PIN' },
  ];

  // Helper untuk preview tanggal dinamis
  const [todayGregorian, setTodayGregorian] = useState('');
  const [todayHijri, setTodayHijri] = useState('');

  // Budgeting State
  const [categories, setCategories] = useState<FinanceCategoryWithBudget[]>([]);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryBudget, setNewCategoryBudget] = useState<number | ''>('');
  const [editingCategory, setEditingCategory] = useState<FinanceCategoryWithBudget | null>(null);

  // Security PIN State
  const [pinEnabled, setPinEnabled] = useState(false);
  const [showPinSetup, setShowPinSetup] = useState(false);
  const [tempPin, setTempPin] = useState('');
  const [biometricSupported, setBiometricSupported] = useState(false);
  const [biometricEnabled, setBiometricEnabled] = useState(false);

  // Daily Templates State
  const [dailyTemplates, setDailyTemplates] = useState<any[]>([]);
  const [newTemplateName, setNewTemplateName] = useState('');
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

            const savedPin = localStorage.getItem('app_pin');
            if (savedPin) setPinEnabled(true);

            const savedBio = localStorage.getItem('biometric_credential_id');
            if (savedBio) setBiometricEnabled(true);
        }
        
        isBiometricsAvailable().then(setBiometricSupported);
        updatePreviews();
        fetchCategories();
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
          budget: Number(newCategoryBudget) || 0
      };

      const { data, error } = await supabase.from('finance_categories').insert(newCat).select().single();
      if (!error && data) {
          setCategories([...categories, data]);
          setNewCategoryName('');
          setNewCategoryBudget('');
      }
  };

  const handleUpdateCategory = async () => {
      if (!editingCategory || !editingCategory.name.trim()) return;
      const { error } = await supabase.from('finance_categories')
          .update({ name: editingCategory.name.trim(), budget: editingCategory.budget })
          .eq('id', editingCategory.id);
      
      if (!error) {
          setCategories(categories.map(c => c.id === editingCategory.id ? editingCategory : c));
          setEditingCategory(null);
      }
  };

  const handleDeleteCategory = async (id: string) => {
      if (!window.confirm("Hapus kategori ini?")) return;
      const { error } = await supabase.from('finance_categories').delete().eq('id', id);
      if (!error) {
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
          task_name: newTemplateName.trim()
      };

      const { data, error } = await supabase.from('daily_task_templates').insert(newTemplate).select().single();
      if (!error && data) {
          setDailyTemplates([...dailyTemplates, data]);
          setNewTemplateName('');
      }
  };

  const handleUpdateTemplate = async () => {
      if (!editingTemplate || !editingTemplate.task_name.trim()) return;
      const { error } = await supabase.from('daily_task_templates')
          .update({ task_name: editingTemplate.task_name.trim() })
          .eq('id', editingTemplate.id);
      
      if (!error) {
          setDailyTemplates(dailyTemplates.map(t => t.id === editingTemplate.id ? editingTemplate : t));
          setEditingTemplate(null);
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

  return (
    <div className="space-y-6 pb-10">
        <h1 className="text-3xl font-bold text-light-text">Pengaturan</h1>

        <div className="flex flex-col md:flex-row gap-6">
            {/* Sidebar Tabs */}
            <div className="w-full md:w-64 flex-shrink-0">
                <Card className="p-2">
                    <div className="flex flex-col space-y-1">
                        {tabs.map((tab) => (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id)}
                                className={`text-left px-4 py-3 rounded-lg transition-colors ${
                                    activeTab === tab.id
                                    ? 'bg-primary text-white font-medium'
                                    : 'text-medium-text hover:bg-dark-accent hover:text-light-text'
                                }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>
                </Card>
            </div>

            {/* Content Area */}
            <div className="flex-1">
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
                            <h2 className="text-xl font-semibold text-light-text">Kategori & Budgeting</h2>
                            <p className="text-medium-text text-sm mb-4">Kelola kategori pengeluaran dan tentukan batas budget bulanan Anda.</p>
                            
                            <div className="flex flex-col sm:flex-row gap-2 mb-6">
                                <input 
                                    type="text" 
                                    placeholder="Nama Kategori Baru" 
                                    value={newCategoryName}
                                    onChange={(e) => setNewCategoryName(e.target.value)}
                                    className="flex-1 p-3 rounded bg-dark-accent text-light-text border border-slate-700 focus:border-primary focus:outline-none"
                                />
                                <input 
                                    type="number" 
                                    placeholder="Budget (Rp)" 
                                    value={newCategoryBudget}
                                    onChange={(e) => setNewCategoryBudget(Number(e.target.value))}
                                    className="w-full sm:w-40 p-3 rounded bg-dark-accent text-light-text border border-slate-700 focus:border-primary focus:outline-none"
                                />
                                <button 
                                    onClick={handleAddCategory}
                                    className="p-3 bg-primary hover:bg-primary-dark text-white rounded font-medium transition-colors"
                                >
                                    Tambah
                                </button>
                            </div>

                            <div className="space-y-2">
                                {categories.map(c => (
                                    <div key={c.id} className="flex flex-col sm:flex-row sm:items-center justify-between p-3 rounded-lg bg-slate-700/30 border border-slate-700 gap-3">
                                        {editingCategory?.id === c.id ? (
                                            <div className="flex flex-col sm:flex-row flex-1 gap-2 w-full">
                                                <input 
                                                    value={editingCategory.name} 
                                                    onChange={e => setEditingCategory({...editingCategory, name: e.target.value})}
                                                    className="flex-1 bg-slate-800 p-2 rounded text-light-text focus:ring-1 focus:ring-primary focus:outline-none border border-slate-600"
                                                    placeholder="Nama Kategori"
                                                />
                                                <div className="flex gap-2">
                                                    <input 
                                                        type="number"
                                                        value={editingCategory.budget} 
                                                        onChange={e => setEditingCategory({...editingCategory, budget: Number(e.target.value)})}
                                                        className="flex-1 sm:w-32 bg-slate-800 p-2 rounded text-light-text focus:ring-1 focus:ring-primary focus:outline-none border border-slate-600"
                                                        placeholder="Budget"
                                                    />
                                                    <button onClick={handleUpdateCategory} className="px-3 bg-green-500/20 text-green-400 hover:bg-green-500/30 rounded font-medium">Simpan</button>
                                                    <button onClick={() => setEditingCategory(null)} className="px-3 bg-slate-600 text-light-text hover:bg-slate-500 rounded font-medium">Batal</button>
                                                </div>
                                            </div>
                                        ) : (
                                            <>
                                                <div className="flex-1">
                                                    <p className="font-semibold text-light-text">{c.name}</p>
                                                    <p className="text-sm text-medium-text">Budget: Rp {c.budget.toLocaleString('id-ID')}</p>
                                                </div>
                                                <div className="flex gap-2">
                                                    <button onClick={() => setEditingCategory(c)} className="p-2 text-primary hover:bg-primary/10 rounded transition-colors">
                                                        Edit
                                                    </button>
                                                    <button onClick={() => handleDeleteCategory(c.id)} className="p-2 text-red-400 hover:bg-red-400/10 rounded transition-colors">
                                                        Hapus
                                                    </button>
                                                </div>
                                            </>
                                        )}
                                    </div>
                                ))}
                                {categories.length === 0 && (
                                    <p className="text-center text-medium-text py-4">Belum ada kategori. Silakan tambahkan di atas.</p>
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
                                                <div className="flex gap-2">
                                                    <button onClick={handleUpdateTemplate} className="px-3 bg-green-500/20 text-green-400 hover:bg-green-500/30 rounded font-medium">Simpan</button>
                                                    <button onClick={() => setEditingTemplate(null)} className="px-3 bg-slate-600 text-light-text hover:bg-slate-500 rounded font-medium">Batal</button>
                                                </div>
                                            </div>
                                        ) : (
                                            <>
                                                <div className="flex-1">
                                                    <p className="font-semibold text-light-text">{t.task_name}</p>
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

                    <AnimatePresence>
                    {message && (
                        <motion.div
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0 }}
                            className={`mt-6 p-3 rounded text-sm text-center border ${
                                message.type === 'success' 
                                ? 'bg-green-500/20 border-green-500/50 text-green-400' 
                                : 'bg-red-500/20 border-red-500/50 text-red-400'
                            }`}
                        >
                            {message.text}
                        </motion.div>
                    )}
                    </AnimatePresence>
                </Card>
            </div>
        </div>
    </div>
  );
};

export default Settings;
