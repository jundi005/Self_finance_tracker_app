
import React, { useState, useEffect } from 'react';
import { FinanceRecord, FinanceCategory, FinanceCategoryWithBudget, WalletAccount } from '../types';
import Card from '../components/Card';
import { AnimatePresence, motion } from 'framer-motion';
import { PlusIcon, EditIcon, TrashIcon } from '../components/icons/Icons';
import { supabase } from '../lib/supabaseClient';
import { DEFAULT_FINANCE_CATEGORIES } from '../constants';
import { getFormattedDate, getCurrentMonthName, getHijriDate, isSameMonth } from '../lib/dateUtils';
import { useToast } from '../contexts/ToastContext';

const FinanceTracker: React.FC = () => {
    const [records, setRecords] = useState<FinanceRecord[]>([]);
    const [categories, setCategories] = useState<FinanceCategoryWithBudget[]>([]);
    const [accounts, setAccounts] = useState<WalletAccount[]>([]);
    const [loading, setLoading] = useState(true);
    const { addToast } = useToast();
    
    const [type, setType] = useState<'income' | 'expense'>('expense');
    const [amount, setAmount] = useState('');
    const [category, setCategory] = useState<FinanceCategory>('');
    const [notes, setNotes] = useState('');
    const [isUnbudgeted, setIsUnbudgeted] = useState(false);
    const [walletAccountId, setWalletAccountId] = useState<string>('');

    const [editingCategory, setEditingCategory] = useState<FinanceCategoryWithBudget | null>(null);
    const [newCategoryName, setNewCategoryName] = useState('');
    const [newCategoryBudget, setNewCategoryBudget] = useState('');

    const [isTransactionModalOpen, setIsTransactionModalOpen] = useState(false);
    const [currentPage, setCurrentPage] = useState(0);
    const itemsPerPage = 50;
    
    const [selectedRecord, setSelectedRecord] = useState<FinanceRecord | null>(null);
    const [isOptionsModalOpen, setIsOptionsModalOpen] = useState(false);
    const [isEditMode, setIsEditMode] = useState(false);
    const [editingRecordId, setEditingRecordId] = useState<string | null>(null);

    // Mengambil label bulan saat ini (Hijriyah atau Masehi sesuai setting)
    const currentMonthLabel = getCurrentMonthName();

    // Helper removed, using dateUtils.isSameMonth instead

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
            const { data: accountsData, error: accountsError } = await supabase.from('wallet_accounts').select('*').or('is_archived.eq.false,is_archived.is.null');

            if (allRecordsError || categoriesError || accountsError) {
                console.error(allRecordsError || categoriesError || accountsError);
            } else {
                setRecords(allRecords || []); // Simpan semua record untuk list
                setAccounts(accountsData || []);
                if (accountsData && accountsData.length > 0) {
                    setWalletAccountId(accountsData[0].id);
                }

                if (categoriesData && categoriesData.length > 0) {
                    // Fetch monthly budgets
                    let monthlyBudgetsMap: Record<string, number> = {};
                    try {
                        const now = new Date();
                        const pref = localStorage.getItem('date_preference') || 'gregorian';
                        
                        let currentMonthQuery = now.getMonth() + 1;
                        let currentYearQuery = now.getFullYear();
                        
                        if (pref === 'hijri') {
                            const hDate = getHijriDate(now);
                            currentMonthQuery = hDate.monthIdx + 1;
                            currentYearQuery = hDate.year;
                        }

                        const { data: mbData, error: mbError } = await supabase
                            .from('monthly_budgets')
                            .select('*')
                            .eq('user_id', user?.id)
                            .eq('month', currentMonthQuery)
                            .eq('year', currentYearQuery)
                            .eq('calendar_type', pref);
                        
                        if (!mbError && mbData) {
                            mbData.forEach(b => {
                                monthlyBudgetsMap[b.category_id] = b.amount;
                            });
                        }
                    } catch (e) {
                        console.error("Error fetching monthly budgets", e);
                    }

                    const categoriesWithMonthlyBudget = categoriesData.map(cat => ({
                        ...cat,
                        budget: monthlyBudgetsMap[cat.id] !== undefined ? monthlyBudgetsMap[cat.id] : 0
                    }));

                    setCategories(categoriesWithMonthlyBudget);
                    const activeCats = categoriesWithMonthlyBudget.filter(c => c.budget > 0);
                    if (activeCats.length > 0) {
                        setCategory(activeCats[0].name);
                    } else if (categoriesWithMonthlyBudget.length > 0) {
                        setCategory(categoriesWithMonthlyBudget[0].name);
                    }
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
        
        const finalNotes = (type === 'expense' && isUnbudgeted) ? `${notes} #unbudgeted`.trim() : notes;

        const recordData = {
            type,
            category: type === 'income' ? 'Pemasukan' : category,
            amount: Number(amount),
            notes: finalNotes,
            wallet_account_id: walletAccountId,
            user_id: user.id,
            date: new Date().toLocaleDateString('en-CA'),
        };

        if (isEditMode && editingRecordId) {
            // Revert old balance first
            const oldRecord = records.find(r => r.id === editingRecordId);
            if (oldRecord) {
                const oldAccount = accounts.find(acc => acc.id === oldRecord.wallet_account_id);
                if (oldAccount) {
                    const revertedBalance = oldRecord.type === 'income' ? oldAccount.balance - oldRecord.amount : oldAccount.balance + oldRecord.amount;
                    await supabase.from('wallet_accounts').update({ balance: revertedBalance }).eq('id', oldRecord.wallet_account_id);
                    
                    // Apply new balance
                    const newAccount = oldRecord.wallet_account_id === walletAccountId ? { ...oldAccount, balance: revertedBalance } : accounts.find(acc => acc.id === walletAccountId);
                    if (newAccount) {
                        const newBalance = type === 'income' ? newAccount.balance + Number(amount) : newAccount.balance - Number(amount);
                        await supabase.from('wallet_accounts').update({ balance: newBalance }).eq('id', walletAccountId);
                    }
                }
            }

            const { data: updatedRecord, error: updateError } = await supabase.from('finance_records').update(recordData).eq('id', editingRecordId).select().single();
            if (updateError) {
                console.error(updateError);
                alert('Gagal memperbarui transaksi.');
                return;
            }
            setRecords(prev => prev.map(r => r.id === editingRecordId ? updatedRecord : r));
            addToast('Transaksi Diperbarui', 'Transaksi berhasil diperbarui.', 'success');
        } else {
            const recordToInsert = {
                ...recordData,
                date: new Date().toLocaleDateString('en-CA'), // Menggunakan tanggal lokal YYYY-MM-DD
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
            
            // Smart Alerts Logic
            if (type === 'expense') {
                const catData = categories.find(c => c.name === category);
                if (catData && catData.budget > 0 && !isUnbudgeted) {
                    const pref = localStorage.getItem('date_preference') || 'gregorian';
                    const spentSoFar = records
                        .filter(r => r.type === 'expense' && r.category === category && isSameMonth(r.date, pref as "gregorian" | "hijri") && !r.notes?.includes('#unbudgeted'))
                        .reduce((sum, r) => sum + r.amount, 0);
                    
                    const newTotal = spentSoFar + Number(amount);
                    const budget = catData.budget;
                    const notifBudget = localStorage.getItem('notif_budget_alerts') !== 'false';
                    
                    if (newTotal >= budget && spentSoFar < budget) {
                        if (notifBudget) addToast('Budget Habis! 🚨', `Pengeluaran ${category} Anda telah mencapai 100% dari budget bulan ini.`, 'error');
                    } else if (newTotal >= budget * 0.8 && spentSoFar < budget * 0.8) {
                        if (notifBudget) addToast('Peringatan Budget ⚠️', `Pengeluaran ${category} Anda sudah mencapai 80% dari budget bulan ini.`, 'warning');
                    } else {
                        addToast('Transaksi Berhasil', `Pengeluaran ${category} sebesar ${formatCurrency(Number(amount))} telah dicatat.`, 'success');
                    }
                } else {
                    addToast('Transaksi Berhasil', `Pengeluaran sebesar ${formatCurrency(Number(amount))} telah dicatat.`, 'success');
                }
            } else {
                addToast('Transaksi Berhasil', `Pemasukan sebesar ${formatCurrency(Number(amount))} telah dicatat.`, 'success');
            }
        }

        // Fetch accounts again to be safe
        const { data: accountsData } = await supabase.from('wallet_accounts').select('*').or('is_archived.eq.false,is_archived.is.null');
        if (accountsData) setAccounts(accountsData);

        setAmount('');
        setNotes('');
        setIsUnbudgeted(false);
        setIsEditMode(false);
        setEditingRecordId(null);
        setIsTransactionModalOpen(false);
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

    const openEditModal = (record: FinanceRecord) => {
        setIsEditMode(true);
        setEditingRecordId(record.id);
        setType(record.type);
        setAmount(record.amount.toString());
        setCategory(record.category);
        const hasUnbudgeted = record.notes?.includes('#unbudgeted');
        setIsUnbudgeted(!!hasUnbudgeted);
        setNotes(record.notes ? record.notes.replace('#unbudgeted', '').trim() : '');
        setWalletAccountId(record.wallet_account_id);
        setIsOptionsModalOpen(false);
        setIsTransactionModalOpen(true);
    };

    const openAddModal = () => {
        setIsEditMode(false);
        setEditingRecordId(null);
        setType('expense');
        setAmount('');
        setNotes('');
        setIsUnbudgeted(false);
        setIsTransactionModalOpen(true);
    };

    const totalPages = Math.ceil(records.length / itemsPerPage);

    if (loading) return <p>Loading finance data...</p>;

    return (
        <div className="space-y-6 relative">
            <div className="flex justify-between items-center">
                <h1 className="text-3xl font-bold text-light-text">Keuangan Pribadi</h1>
                <button 
                    onClick={openAddModal}
                    className="p-2 bg-primary text-white rounded-full hover:bg-primary-dark transition-colors shadow-lg"
                >
                    <PlusIcon />
                </button>
            </div>

            {/* Transaction Modal */}
            <AnimatePresence>
                {isTransactionModalOpen && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                        <motion.div 
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            className="w-full max-w-md"
                        >
                            <Card className="shadow-2xl border-slate-700/50 bg-dark-card/95 backdrop-blur-xl">
                                <div className="flex justify-between items-center mb-4">
                                    <h2 className="text-lg font-semibold text-light-text">
                                        {isEditMode ? 'Edit Transaksi' : 'Tambah Transaksi'}
                                    </h2>
                                    <button onClick={() => setIsTransactionModalOpen(false)} className="text-medium-text hover:text-light-text">
                                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                                    </button>
                                </div>
                                <form onSubmit={handleSubmit} className="space-y-4">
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
                                            {categories.filter(c => c.budget > 0).map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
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
                                        {type === 'expense' && (
                                            <label className="flex items-center gap-2 text-sm text-medium-text cursor-pointer">
                                                <input 
                                                    type="checkbox" 
                                                    checked={isUnbudgeted}
                                                    onChange={e => setIsUnbudgeted(e.target.checked)}
                                                    className="rounded border-slate-700 bg-dark-accent text-primary focus:ring-primary"
                                                />
                                                Pengeluaran di luar budget (Unbudgeted)
                                            </label>
                                        )}
                                    </div>

                                    <button type="submit" className="w-full p-3 bg-primary hover:bg-primary-dark rounded-lg font-bold text-white transition-colors">
                                        Simpan
                                    </button>
                                </form>
                            </Card>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

             {/* Budget Monitoring Section */}
             <Card>
                <h2 className="text-lg font-semibold mb-4 text-light-text">Monitoring Budget ({currentMonthLabel})</h2>
                <div className="space-y-5">
                    {categories.filter(c => {
                        const pref = localStorage.getItem('date_preference') as any || 'gregorian';
                        const spent = records
                            .filter(r => r.type === 'expense' && r.category === c.name && isSameMonth(r.date, pref as "gregorian" | "hijri") && !r.notes?.includes('#unbudgeted'))
                            .reduce((sum, r) => sum + r.amount, 0);
                        return c.budget > 0 || spent > 0;
                    }).map(c => {
                        const pref = localStorage.getItem('date_preference') as any || 'gregorian';
                        // Hitung pengeluaran kategori ini dengan fungsi isSameMonth yang sadar kalender (Masehi/Hijri)
                        const spent = records
                            .filter(r => r.type === 'expense' && r.category === c.name && isSameMonth(r.date, pref as "gregorian" | "hijri") && !r.notes?.includes('#unbudgeted'))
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
                    
                    {(() => {
                        const pref = localStorage.getItem('date_preference') as any || 'gregorian';
                        const unbudgetedSpent = records
                            .filter(r => r.type === 'expense' && r.notes?.includes('#unbudgeted') && isSameMonth(r.date, pref as "gregorian" | "hijri"))
                            .reduce((sum, r) => sum + r.amount, 0);
                            
                        if (unbudgetedSpent > 0) {
                            return (
                                <div className="mt-6 pt-4 border-t border-slate-700/50">
                                    <div className="flex justify-between text-sm mb-1">
                                        <span className="text-light-text font-medium flex items-center gap-2">
                                            <svg className="w-4 h-4 text-orange-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path></svg>
                                            Tak Terduga (Unbudgeted)
                                        </span>
                                        <span className="text-orange-400 font-bold">
                                            {formatCurrency(unbudgetedSpent)}
                                        </span>
                                    </div>
                                    <p className="text-xs text-medium-text mt-1">Pengeluaran di luar budget yang direncanakan</p>
                                </div>
                            );
                        }
                        return null;
                    })()}
                </div>
            </Card>

            <Card>
                <h2 className="text-lg font-semibold mb-4 text-light-text">Riwayat Transaksi</h2>
                <ul className="space-y-3">
                    {records.slice(currentPage * itemsPerPage, (currentPage + 1) * itemsPerPage).map((record) => (
                        <motion.li 
                            key={record.id}
                            layout
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            onClick={() => {
                                setSelectedRecord(record);
                                setIsOptionsModalOpen(true);
                            }}
                            className="flex justify-between items-center p-3 bg-slate-700/50 rounded-lg border border-slate-700/50 hover:border-slate-500 transition-colors cursor-pointer"
                        >
                            <div>
                                <p className="font-semibold text-light-text">{record.notes ? record.notes.replace('#unbudgeted', '').trim() || record.category : record.category}</p>
                                <p className="text-sm text-medium-text">
                                    {record.category} - {getFormattedDate(record.date, 'medium')}
                                </p>
                            </div>
                            
                            <div className="flex items-center gap-4">
                                 <p className={`font-bold ${record.type === 'income' ? 'text-green-400' : 'text-red-400'}`}>
                                    {record.type === 'income' ? '+' : '-'} {formatCurrency(record.amount)}
                                </p>
                            </div>
                        </motion.li>
                    ))}
                    {records.length === 0 && <p className="text-center text-medium-text py-4">Belum ada transaksi.</p>}
                </ul>

                {/* Pagination Controls */}
                {totalPages > 1 && (
                    <div className="flex justify-between items-center mt-6 pt-4 border-t border-slate-700/50">
                        <button 
                            onClick={() => setCurrentPage(p => Math.max(0, p - 1))}
                            disabled={currentPage === 0}
                            className="px-4 py-2 bg-dark-accent text-light-text rounded-lg disabled:opacity-50 hover:bg-slate-700 transition-colors"
                        >
                            Prev
                        </button>
                        <span className="text-medium-text text-sm">
                            Halaman {currentPage + 1} dari {totalPages}
                        </span>
                        <button 
                            onClick={() => setCurrentPage(p => Math.min(totalPages - 1, p + 1))}
                            disabled={currentPage === totalPages - 1}
                            className="px-4 py-2 bg-dark-accent text-light-text rounded-lg disabled:opacity-50 hover:bg-slate-700 transition-colors"
                        >
                            Next
                        </button>
                    </div>
                )}
            </Card>

            {/* Options Modal */}
            <AnimatePresence>
                {isOptionsModalOpen && selectedRecord && (
                    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setIsOptionsModalOpen(false)}>
                        <motion.div 
                            initial={{ opacity: 0, y: 50 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 50 }}
                            onClick={e => e.stopPropagation()}
                            className="w-full max-w-sm bg-dark-card border border-slate-700 rounded-2xl overflow-hidden shadow-2xl"
                        >
                            <div className="p-4 border-b border-slate-700/50">
                                <h3 className="text-lg font-semibold text-light-text text-center">Opsi Transaksi</h3>
                                <p className="text-sm text-medium-text text-center mt-1">{selectedRecord.notes ? selectedRecord.notes.replace('#unbudgeted', '').trim() || selectedRecord.category : selectedRecord.category}</p>
                            </div>
                            <div className="flex flex-col">
                                <button 
                                    onClick={() => openEditModal(selectedRecord)}
                                    className="p-4 text-left text-light-text hover:bg-slate-700/50 transition-colors flex items-center gap-3"
                                >
                                    <EditIcon /> Edit Transaksi
                                </button>
                                <button 
                                    onClick={() => {
                                        if (window.confirm('Apakah Anda yakin ingin menghapus transaksi ini?')) {
                                            handleDeleteRecord(selectedRecord);
                                            setIsOptionsModalOpen(false);
                                        }
                                    }}
                                    className="p-4 text-left text-red-400 hover:bg-slate-700/50 transition-colors flex items-center gap-3"
                                >
                                    <TrashIcon /> Hapus Transaksi
                                </button>
                                <button 
                                    onClick={() => setIsOptionsModalOpen(false)}
                                    className="p-4 text-center text-medium-text hover:bg-slate-700/50 transition-colors border-t border-slate-700/50"
                                >
                                    Batal
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
};

export default FinanceTracker;
