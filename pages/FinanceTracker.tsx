
import React, { useState, useEffect } from 'react';
import { FinanceRecord, FinanceCategory, FinanceCategoryWithBudget, WalletAccount } from '../types';
import Card from '../components/Card';
import { AnimatePresence, motion } from 'framer-motion';
import { PlusIcon, EditIcon, TrashIcon } from '../components/icons/Icons';
import { supabase } from '../lib/supabaseClient';
import { DEFAULT_FINANCE_CATEGORIES } from '../constants';
import { getFormattedDate, getCurrentMonthName, getHijriDate } from '../lib/dateUtils';

const FinanceTracker: React.FC = () => {
    const [records, setRecords] = useState<FinanceRecord[]>([]);
    const [categories, setCategories] = useState<FinanceCategoryWithBudget[]>([]);
    const [accounts, setAccounts] = useState<WalletAccount[]>([]);
    const [loading, setLoading] = useState(true);
    
    const [type, setType] = useState<'income' | 'expense'>('expense');
    const [amount, setAmount] = useState('');
    const [category, setCategory] = useState<FinanceCategory>('');
    const [notes, setNotes] = useState('');
    const [walletAccountId, setWalletAccountId] = useState<string>('');

    const [editingCategory, setEditingCategory] = useState<FinanceCategoryWithBudget | null>(null);
    const [newCategoryName, setNewCategoryName] = useState('');
    const [newCategoryBudget, setNewCategoryBudget] = useState('');

    // Mengambil label bulan saat ini (Hijriyah atau Masehi sesuai setting)
    const currentMonthLabel = getCurrentMonthName();

    // Helper untuk memfilter data berdasarkan bulan kalender yang aktif
    const isSameMonth = (recordDateStr: string) => {
        const pref = localStorage.getItem('date_preference') || 'gregorian';
        const recordDate = new Date(recordDateStr);
        const now = new Date();

        if (pref === 'hijri') {
            // Gunakan perhitungan manual Hijriyah yang sudah diperbaiki untuk mobile
            const recH = getHijriDate(recordDate);
            const nowH = getHijriDate(now);
            return recH.monthIdx === nowH.monthIdx && recH.year === nowH.year;
        }

        // Default Gregorian
        return recordDate.getMonth() === now.getMonth() && 
               recordDate.getFullYear() === now.getFullYear();
    };

    useEffect(() => {
        const fetchData = async () => {
            setLoading(true);
            const { data: { user } } = await supabase.auth.getUser();
            
            // Ambil data lebih jauh ke belakang untuk mengakomodasi perbedaan awal bulan Hijriyah/Masehi
            // Ambil 60 hari terakhir agar aman
            const fetchStartDate = new Date();
            fetchStartDate.setDate(fetchStartDate.getDate() - 60);
            const dateStr = fetchStartDate.toLocaleDateString('en-CA');

            const { data: recordsData, error: recordsError } = await supabase
                .from('finance_records')
                .select('*')
                .gte('date', dateStr) 
                .order('created_at', { ascending: false });
            
            // Kita fetch full history untuk list di bawah, tapi logic di atas untuk budget performance
            // Untuk simplifikasi di client side filtering list riwayat, kita ambil secukupnya atau semua jika sedikit
            // Disini saya fetch ulang semua untuk list riwayat agar tidak hilang data lama
            const { data: allRecords, error: allRecordsError } = await supabase.from('finance_records').select('*').order('created_at', { ascending: false });


            const { data: categoriesData, error: categoriesError } = await supabase.from('finance_categories').select('*');
            const { data: accountsData, error: accountsError } = await supabase.from('wallet_accounts').select('*');

            if (allRecordsError || categoriesError || accountsError) {
                console.error(allRecordsError || categoriesError || accountsError);
            } else {
                setRecords(allRecords || []); // Simpan semua record untuk list
                setAccounts(accountsData || []);
                if (accountsData && accountsData.length > 0) {
                    setWalletAccountId(accountsData[0].id);
                }

                if (categoriesData && categoriesData.length > 0) {
                    setCategories(categoriesData);
                    setCategory(categoriesData[0].name);
                } else if (user) {
                    // Insert default categories if none exist
                    const defaultCats = DEFAULT_FINANCE_CATEGORIES.map(c => ({ ...c, user_id: user.id }));
                    const { data: inserted } = await supabase.from('finance_categories').insert(defaultCats).select();
                    if (inserted) {
                        setCategories(inserted);
                        setCategory(inserted[0].name);
                    }
                }
            }
            setLoading(false);
        };
        fetchData();
    }, []);

    const formatCurrency = (value: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(value);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!amount || Number(amount) <= 0 || !walletAccountId || (type === 'expense' && !category)) {
            alert("Harap isi semua kolom yang diperlukan.");
            return;
        }

        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
            alert("Sesi Anda telah berakhir. Silakan login kembali.");
            return;
        }
        
        const recordToInsert = {
            date: new Date().toLocaleDateString('en-CA'), // Menggunakan tanggal lokal YYYY-MM-DD
            type,
            category: type === 'income' ? 'Pemasukan' : category,
            amount: Number(amount),
            notes,
            wallet_account_id: walletAccountId,
            user_id: user.id,
        };

        const { data: newRecord, error: recordError } = await supabase.from('finance_records').insert(recordToInsert).select().single();
        if (recordError) {
            console.error(recordError);
            alert('Gagal menyimpan transaksi.');
            return;
        }
        
        // Update wallet balance
        const accountToUpdate = accounts.find(acc => acc.id === walletAccountId);
        if (accountToUpdate) {
            const newBalance = type === 'income' ? accountToUpdate.balance + Number(amount) : accountToUpdate.balance - Number(amount);
            const { error: accountError } = await supabase.from('wallet_accounts').update({ balance: newBalance }).eq('id', walletAccountId);
            if(accountError) {
                console.error("Error updating balance:", accountError);
            } else {
                setAccounts(prev => prev.map(acc => acc.id === walletAccountId ? { ...acc, balance: newBalance } : acc));
            }
        }

        setRecords(prev => [newRecord, ...prev]);
        setAmount('');
        setNotes('');
    };
    
    const handleDeleteRecord = async (record: FinanceRecord) => {
        const { error } = await supabase.from('finance_records').delete().eq('id', record.id);
        if (error) {
            alert('Gagal menghapus transaksi.');
            return;
        }
        
        // Revert balance
        const accountToUpdate = accounts.find(acc => acc.id === record.wallet_account_id);
        if (accountToUpdate) {
             const newBalance = record.type === 'income' ? accountToUpdate.balance - record.amount : accountToUpdate.balance + record.amount;
             await supabase.from('wallet_accounts').update({ balance: newBalance }).eq('id', record.wallet_account_id);
             setAccounts(prev => prev.map(acc => acc.id === record.wallet_account_id ? { ...acc, balance: newBalance } : acc));
        }
        
        setRecords(prev => prev.filter(r => r.id !== record.id));
    };

    // Category CRUD
    const handleAddCategory = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newCategoryName.trim()) return;
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        const newCat = {
            name: newCategoryName,
            budget: Number(newCategoryBudget) || 0,
            user_id: user.id
        };

        const { data, error } = await supabase.from('finance_categories').insert(newCat).select().single();
        if (error) {
            alert('Gagal menambahkan kategori.');
        } else {
            setCategories(prev => [...prev, data]);
            setNewCategoryName('');
            setNewCategoryBudget('');
        }
    };

    const handleUpdateCategory = async () => {
        if (!editingCategory || !editingCategory.name.trim()) return;
        const { error } = await supabase.from('finance_categories').update({ name: editingCategory.name, budget: editingCategory.budget }).eq('id', editingCategory.id);
        if (error) alert('Gagal update kategori');
        else {
            setCategories(prev => prev.map(c => c.id === editingCategory.id ? editingCategory : c));
            setEditingCategory(null);
        }
    };

    const handleDeleteCategory = async (id: string) => {
        const { error } = await supabase.from('finance_categories').delete().eq('id', id);
        if (error) alert('Gagal hapus kategori. Pastikan tidak ada transaksi terkait.');
        else setCategories(prev => prev.filter(c => c.id !== id));
    };

    if (loading) return <p>Loading finance data...</p>;

    return (
        <div className="space-y-6">
            <h1 className="text-3xl font-bold text-light-text">Keuangan Pribadi</h1>

            <Card>
                <form onSubmit={handleSubmit} className="space-y-4">
                    <h2 className="text-lg font-semibold text-light-text">Tambah Transaksi</h2>
                    
                    <div className="space-y-4">
                        <select 
                            value={walletAccountId} 
                            onChange={e => setWalletAccountId(e.target.value)} 
                            className="w-full p-2 rounded bg-dark-accent text-light-text focus:outline-none focus:ring-2 focus:ring-primary" 
                            required
                        >
                            <option value="" disabled>Pilih Rekening</option>
                            {accounts.map(acc => <option key={acc.id} value={acc.id}>{acc.name} ({formatCurrency(acc.balance)})</option>)}
                        </select>

                        <select 
                            value={category} 
                            onChange={e => setCategory(e.target.value)} 
                            className="w-full p-2 rounded bg-dark-accent text-light-text focus:outline-none focus:ring-2 focus:ring-primary disabled:opacity-50" 
                            disabled={type === 'income'}
                        >
                            <option value="" disabled>Pilih Kategori</option>
                            {categories.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
                        </select>

                        <div className="grid grid-cols-2 gap-4">
                            <button 
                                type="button" 
                                onClick={() => setType('income')} 
                                className={`p-2 rounded-lg transition-colors font-medium ${type === 'income' ? 'bg-primary text-white' : 'bg-dark-accent text-medium-text hover:text-light-text'}`}
                            >
                                Pemasukan
                            </button>
                            <button 
                                type="button" 
                                onClick={() => setType('expense')} 
                                className={`p-2 rounded-lg transition-colors font-medium ${type === 'expense' ? 'bg-primary text-white' : 'bg-dark-accent text-medium-text hover:text-light-text'}`}
                            >
                                Pengeluaran
                            </button>
                        </div>

                        <input 
                            type="number" 
                            value={amount} 
                            onChange={e => setAmount(e.target.value)} 
                            placeholder="Jumlah (Rp)" 
                            className="w-full p-2 rounded bg-dark-accent text-light-text focus:outline-none focus:ring-2 focus:ring-primary" 
                            required
                        />
                        <input 
                            type="text" 
                            value={notes} 
                            onChange={e => setNotes(e.target.value)} 
                            placeholder="Catatan (Opsional)" 
                            className="w-full p-2 rounded bg-dark-accent text-light-text focus:outline-none focus:ring-2 focus:ring-primary" 
                        />
                    </div>

                    <button type="submit" className="w-full p-3 bg-primary hover:bg-primary-dark rounded-lg font-bold text-white transition-colors">
                        Simpan
                    </button>
                </form>
            </Card>

             {/* Budget Monitoring Section */}
             <Card>
                <h2 className="text-lg font-semibold mb-4 text-light-text">Monitoring Budget ({currentMonthLabel})</h2>
                <div className="space-y-5">
                    {categories.map(c => {
                        // Hitung pengeluaran kategori ini dengan fungsi isSameMonth yang sadar kalender (Masehi/Hijri)
                        const spent = records
                            .filter(r => r.type === 'expense' && r.category === c.name && isSameMonth(r.date))
                            .reduce((sum, r) => sum + r.amount, 0);
                        
                        const percentage = c.budget > 0 ? (spent / c.budget) * 100 : 0;
                        const isOverBudget = spent > c.budget;
                        
                        return (
                            <div key={c.id}>
                                 <div className="flex justify-between text-sm mb-1">
                                    <span className="text-light-text font-medium">{c.name}</span>
                                    <span className={isOverBudget ? "text-red-400 font-bold" : "text-medium-text"}>
                                        {formatCurrency(spent)} <span className="text-slate-500 font-normal">/ {formatCurrency(c.budget)}</span>
                                    </span>
                                </div>
                                <div className="w-full bg-slate-700 rounded-full h-3 overflow-hidden">
                                    <motion.div 
                                        initial={{ width: 0 }}
                                        animate={{ width: `${Math.min(percentage, 100)}%` }}
                                        transition={{ duration: 0.8, ease: "easeOut" }}
                                        className={`h-full rounded-full ${isOverBudget ? 'bg-red-500 shadow-[0_0_10px_rgba(239,68,68,0.5)]' : 'bg-green-500'}`} 
                                    />
                                </div>
                                {isOverBudget && (
                                    <p className="text-xs text-red-400 mt-1">Over budget sebesar {formatCurrency(spent - c.budget)}</p>
                                )}
                            </div>
                        )
                    })}
                    {categories.length === 0 && <p className="text-medium-text text-center text-sm">Belum ada kategori budget.</p>}
                </div>
            </Card>

            <Card>
                <h2 className="text-lg font-semibold mb-4 text-light-text">Kelola Kategori</h2>
                <form onSubmit={handleAddCategory} className="flex flex-col sm:flex-row gap-2 mb-4">
                    <input
                        type="text"
                        value={newCategoryName}
                        onChange={(e) => setNewCategoryName(e.target.value)}
                        placeholder="Nama Kategori Baru..."
                        className="flex-grow p-2 rounded bg-dark-accent text-light-text focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                    <input
                        type="number"
                        value={newCategoryBudget}
                        onChange={(e) => setNewCategoryBudget(e.target.value)}
                        placeholder="Budget (Rp)"
                        className="sm:w-32 p-2 rounded bg-dark-accent text-light-text focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                    <button type="submit" className="p-2 bg-primary rounded hover:bg-primary-dark text-white transition-colors flex items-center justify-center gap-2">
                        <PlusIcon /> <span className="sm:hidden md:inline">Tambah</span>
                    </button>
                </form>
                <ul className="space-y-2 max-h-60 overflow-y-auto custom-scrollbar">
                    {categories.map(c => (
                        <li key={c.id} className="flex items-center justify-between p-2 rounded-lg bg-slate-700/50">
                            {editingCategory?.id === c.id ? (
                                <div className="flex flex-col sm:flex-row flex-1 gap-2 w-full">
                                    <input 
                                        value={editingCategory.name} 
                                        onChange={e => setEditingCategory({...editingCategory, name: e.target.value})}
                                        className="flex-1 bg-slate-600 p-1 rounded text-light-text focus:ring-1 focus:ring-primary focus:outline-none"
                                        placeholder="Nama Kategori"
                                    />
                                    <div className="flex gap-2">
                                        <input 
                                            type="number"
                                            value={editingCategory.budget} 
                                            onChange={e => setEditingCategory({...editingCategory, budget: Number(e.target.value)})}
                                            className="flex-1 sm:w-32 bg-slate-600 p-1 rounded text-light-text focus:ring-1 focus:ring-primary focus:outline-none"
                                            placeholder="Budget"
                                        />
                                        <button onClick={handleUpdateCategory} className="text-green-400 hover:text-green-300 text-sm font-medium">Save</button>
                                        <button onClick={() => setEditingCategory(null)} className="text-red-400 hover:text-red-300 text-sm font-medium">Cancel</button>
                                    </div>
                                </div>
                            ) : (
                                <>
                                    <div className="flex-1 min-w-0">
                                        <p className="truncate text-light-text font-medium">{c.name}</p>
                                        <p className="text-xs text-medium-text block sm:hidden">Budget: {formatCurrency(c.budget)}</p>
                                    </div>
                                    <div className="flex items-center gap-4">
                                        <span className="text-sm text-medium-text hidden sm:block">{formatCurrency(c.budget)}</span>
                                        <div className="flex gap-2 flex-shrink-0">
                                            <button onClick={() => setEditingCategory(c)} className="text-medium-text hover:text-primary-light"><EditIcon /></button>
                                            <button onClick={() => handleDeleteCategory(c.id)} className="text-medium-text hover:text-red-500"><TrashIcon /></button>
                                        </div>
                                    </div>
                                </>
                            )}
                        </li>
                    ))}
                </ul>
            </Card>

            <Card>
                <h2 className="text-lg font-semibold mb-4 text-light-text">Riwayat Transaksi</h2>
                <ul className="space-y-3 max-h-96 overflow-y-auto pr-2 custom-scrollbar">
                    {records.slice(0, 20).map((record) => (
                        <motion.li 
                            key={record.id}
                            layout
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="flex justify-between items-center p-3 bg-slate-700/50 rounded-lg border border-slate-700/50 hover:border-slate-600 transition-colors"
                        >
                            <div>
                                <p className="font-semibold text-light-text">{record.notes || record.category}</p>
                                <p className="text-sm text-medium-text">
                                    {record.category} - {getFormattedDate(record.date, 'medium')}
                                </p>
                            </div>
                            
                            <div className="flex items-center gap-4">
                                 <p className={`font-bold ${record.type === 'income' ? 'text-green-400' : 'text-red-400'}`}>
                                    {record.type === 'income' ? '+' : '-'} {formatCurrency(record.amount)}
                                </p>
                                <button onClick={() => handleDeleteRecord(record)} className="text-medium-text hover:text-red-500"><TrashIcon /></button>
                            </div>
                        </motion.li>
                    ))}
                    {records.length === 0 && <p className="text-center text-medium-text py-4">Belum ada transaksi.</p>}
                </ul>
            </Card>
        </div>
    );
};

export default FinanceTracker;
