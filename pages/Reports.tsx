
import React, { useState, useEffect, useRef } from 'react';
import Card from '../components/Card';
import { supabase } from '../lib/supabaseClient';
import { DownloadIcon, TrashIcon, EditIcon, XIcon, PlusIcon } from '../components/icons/Icons';
import { getFormattedDate, hijriToGregorian, getHijriDate, ISLAMIC_MONTHS } from '../lib/dateUtils';
import { WalletAccount, UnifiedTransaction, FinanceCategoryWithBudget, Business } from '../types';
import { motion, AnimatePresence } from 'framer-motion';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';

const Reports: React.FC = () => {
    const [transactions, setTransactions] = useState<UnifiedTransaction[]>([]);
    const [filteredTransactions, setFilteredTransactions] = useState<UnifiedTransaction[]>([]);
    const [wallets, setWallets] = useState<WalletAccount[]>([]);
    const [categories, setCategories] = useState<FinanceCategoryWithBudget[]>([]);
    const [businesses, setBusinesses] = useState<Business[]>([]);
    const [loading, setLoading] = useState(true);
    const [datePref, setDatePref] = useState(localStorage.getItem('date_preference') || 'gregorian');
    const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
    const exportBtnRef = useRef<HTMLDivElement>(null);

    // CRUD States
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [editingTransaction, setEditingTransaction] = useState<UnifiedTransaction | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Form States for Add/Edit
    const [formData, setFormData] = useState({
        source: 'personal' as 'personal' | 'business',
        type: 'expense' as 'income' | 'expense',
        category: '',
        amount: '',
        notes: '',
        wallet_account_id: '',
        date: new Date().toLocaleDateString('en-CA')
    });

    // Gregorian Filter States
    const [startDate, setStartDate] = useState(() => {
        const d = new Date();
        d.setDate(1);
        return d.toLocaleDateString('en-CA');
    });
    const [endDate, setEndDate] = useState(() => new Date().toLocaleDateString('en-CA'));

    // Hijri Filter States
    const todayH = getHijriDate(new Date());
    const [startH, setStartH] = useState({ day: 1, month: todayH.monthIdx, year: todayH.year });
    const [endH, setEndH] = useState({ day: 29, month: todayH.monthIdx, year: todayH.year });

    const [typeFilter, setTypeFilter] = useState<'all' | 'income' | 'expense'>('all');
    const [sourceFilter, setSourceFilter] = useState<'all' | 'personal' | 'business'>('all');
    const [categoryFilter, setCategoryFilter] = useState('all');

    const fetchData = async () => {
        setLoading(true);
        try {
            const [walletRes, categoryRes, businessRes, financeRes, bizRecordsRes] = await Promise.all([
                supabase.from('wallet_accounts').select('*').or('is_archived.eq.false,is_archived.is.null').order('name'),
                supabase.from('finance_categories').select('*'),
                supabase.from('business_names').select('*'),
                supabase.from('finance_records').select('*'),
                supabase.from('business_records').select('*')
            ]);

            setWallets(walletRes.data || []);
            setCategories(categoryRes.data || []);
            setBusinesses(businessRes.data || []);

            const walletMap: Record<string, string> = {};
            walletRes.data?.forEach((w: WalletAccount) => {
                walletMap[w.id] = w.name;
            });

            const unified: UnifiedTransaction[] = [];

            financeRes.data?.forEach((r: any) => {
                unified.push({
                    id: r.id,
                    date: r.date,
                    type: r.type,
                    category: r.category,
                    amount: r.amount,
                    notes: r.notes || '',
                    source: 'personal',
                    wallet_account_id: r.wallet_account_id,
                    wallet_name: walletMap[r.wallet_account_id] || 'Unknown',
                    created_at: r.created_at
                });
            });

            bizRecordsRes.data?.forEach((r: any) => {
                unified.push({
                    id: r.id,
                    date: r.date,
                    type: r.type,
                    category: r.business_name,
                    amount: r.amount,
                    notes: r.notes || '',
                    source: 'business',
                    wallet_account_id: r.wallet_account_id,
                    wallet_name: walletMap[r.wallet_account_id] || 'Unknown',
                    created_at: r.created_at
                });
            });

            unified.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
            setTransactions(unified);
        } catch (error) {
            console.error("Error fetching data:", error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
        const handleStorageChange = () => {
            setDatePref(localStorage.getItem('date_preference') || 'gregorian');
        };
        window.addEventListener('storage', handleStorageChange);

        const handleClickOutside = (event: MouseEvent) => {
            if (exportBtnRef.current && !exportBtnRef.current.contains(event.target as Node)) {
                setIsExportMenuOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);

        return () => {
            window.removeEventListener('storage', handleStorageChange);
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, []);

    useEffect(() => {
        let result = transactions;
        let finalStart = startDate;
        let finalEnd = endDate;

        if (datePref === 'hijri') {
            finalStart = hijriToGregorian(startH.day, startH.month, startH.year).toLocaleDateString('en-CA');
            finalEnd = hijriToGregorian(endH.day, endH.month, endH.year).toLocaleDateString('en-CA');
        }

        result = result.filter(t => t.date >= finalStart && t.date <= finalEnd);

        if (typeFilter !== 'all') result = result.filter(t => t.type === typeFilter);
        if (sourceFilter !== 'all') result = result.filter(t => t.source === sourceFilter);
        if (categoryFilter !== 'all') result = result.filter(t => t.category === categoryFilter);

        setFilteredTransactions(result);
    }, [transactions, startDate, endDate, startH, endH, typeFilter, sourceFilter, categoryFilter, datePref]);

    const formatCurrency = (value: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(value);

    const handleOpenAdd = () => {
        setFormData({
            source: 'personal',
            type: 'expense',
            category: categories[0]?.name || '',
            amount: '',
            notes: '',
            wallet_account_id: wallets[0]?.id || '',
            date: new Date().toLocaleDateString('en-CA')
        });
        setIsAddModalOpen(true);
    };

    const handleOpenEdit = (t: UnifiedTransaction) => {
        setFormData({
            source: t.source,
            type: t.type,
            category: t.category,
            amount: t.amount.toString(),
            notes: t.notes,
            wallet_account_id: t.wallet_account_id,
            date: t.date
        });
        setEditingTransaction(t);
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSubmitting(true);
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            const payload: any = {
                user_id: user.id,
                date: formData.date,
                type: formData.type,
                amount: Number(formData.amount),
                notes: formData.notes,
                wallet_account_id: formData.wallet_account_id
            };

            const table = formData.source === 'personal' ? 'finance_records' : 'business_records';
            if (formData.source === 'personal') payload.category = formData.category;
            else payload.business_name = formData.category;

            let diff = 0;
            const wallet = wallets.find(w => w.id === formData.wallet_account_id);

            if (editingTransaction) {
                // UPDATE Logic
                const { error } = await supabase.from(table).update(payload).eq('id', editingTransaction.id);
                if (error) throw error;

                // Balance Adjustment
                if (wallet) {
                    const oldEffect = editingTransaction.type === 'income' ? editingTransaction.amount : -editingTransaction.amount;
                    const newEffect = formData.type === 'income' ? payload.amount : -payload.amount;
                    diff = newEffect - oldEffect;
                }
            } else {
                // CREATE Logic
                const { error } = await supabase.from(table).insert([payload]);
                if (error) throw error;

                // Balance Adjustment
                if (wallet) {
                    diff = formData.type === 'income' ? payload.amount : -payload.amount;
                }
            }

            if (wallet && diff !== 0) {
                await supabase.from('wallet_accounts').update({ balance: wallet.balance + diff }).eq('id', wallet.id);
            }

            setIsAddModalOpen(false);
            setEditingTransaction(null);
            fetchData();
        } catch (err) {
            console.error(err);
            alert("Terjadi kesalahan saat menyimpan data.");
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDelete = async (t: UnifiedTransaction) => {
        if (!window.confirm('Hapus transaksi ini? Saldo rekening akan disesuaikan otomatis.')) return;
        
        try {
            setLoading(true);
            const table = t.source === 'personal' ? 'finance_records' : 'business_records';
            const { error: deleteError } = await supabase.from(table).delete().eq('id', t.id);
            if (deleteError) throw deleteError;

            // Update Wallet Balance
            const wallet = wallets.find(w => w.id === t.wallet_account_id);
            if (wallet) {
                const revertAmount = t.type === 'income' ? -t.amount : t.amount;
                await supabase.from('wallet_accounts').update({ balance: wallet.balance + revertAmount }).eq('id', wallet.id);
            }

            fetchData();
        } catch (e) {
            console.error(e);
            alert('Gagal menghapus.');
        } finally {
            setLoading(false);
        }
    };

    const totalIncome = filteredTransactions.filter(t => t.type === 'income').reduce((sum, t) => sum + t.amount, 0);
    const totalExpense = filteredTransactions.filter(t => t.type === 'expense').reduce((sum, t) => sum + t.amount, 0);
    const netFlow = totalIncome - totalExpense;

    const exportToCSV = () => {
        const headers = ["Tanggal", "Sumber", "Tipe", "Kategori/Bisnis", "Deskripsi", "Akun", "Jumlah"];
        const rows = filteredTransactions.map(t => [
            t.date,
            t.source === 'personal' ? 'Pribadi' : 'Bisnis',
            t.type === 'income' ? 'Pemasukan' : 'Pengeluaran',
            `"${t.category}"`,
            `"${t.notes}"`,
            `"${t.wallet_name}"`,
            t.amount
        ]);
        const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
        const blob = new Blob([csvContent], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `Laporan_Keuangan_${new Date().getTime()}.csv`;
        link.click();
        setIsExportMenuOpen(false);
    };

    const exportToPDF = () => {
        const doc = new jsPDF();
        const now = new Date();
        const periodStart = datePref === 'hijri' ? `${startH.day} ${ISLAMIC_MONTHS[startH.month]} ${startH.year} H` : startDate;
        const periodEnd = datePref === 'hijri' ? `${endH.day} ${ISLAMIC_MONTHS[endH.month]} ${endH.year} H` : endDate;

        // Header Title
        doc.setFontSize(22);
        doc.setTextColor(139, 92, 246); // violet-500
        doc.text('Self Finance Tracker', 14, 20);
        
        doc.setFontSize(12);
        doc.setTextColor(100);
        doc.text(`Laporan Keuangan: ${periodStart} s/d ${periodEnd}`, 14, 30);
        doc.text(`Generated at: ${now.toLocaleString('id-ID')}`, 14, 37);

        // Summary Section
        doc.setDrawColor(200);
        doc.line(14, 42, 196, 42);

        doc.setFontSize(14);
        doc.setTextColor(30, 41, 59); // slate-800
        doc.text('Ringkasan Keuangan:', 14, 52);
        
        doc.setFontSize(11);
        doc.text(`Total Pemasukan: ${formatCurrency(totalIncome)}`, 14, 62);
        doc.text(`Total Pengeluaran: ${formatCurrency(totalExpense)}`, 14, 70);
        
        doc.setFont(undefined, 'bold');
        const flowColor = netFlow >= 0 ? [34, 197, 94] : [239, 68, 68]; // green-500 or red-500
        doc.setTextColor(flowColor[0], flowColor[1], flowColor[2]);
        doc.text(`Net Flow: ${formatCurrency(netFlow)}`, 14, 78);

        // Data Table
        const tableHeaders = [["Tanggal", "Sumber", "Kategori", "Notes", "Akun", "Jumlah"]];
        const tableRows = filteredTransactions.map(t => [
            getFormattedDate(t.date, 'short'),
            t.source === 'personal' ? 'Pribadi' : 'Bisnis',
            t.category,
            t.notes || '-',
            t.wallet_name,
            `${t.type === 'expense' ? '-' : '+'} ${formatCurrency(t.amount)}`
        ]);

        (doc as any).autoTable({
            head: tableHeaders,
            body: tableRows,
            startY: 85,
            theme: 'striped',
            headStyles: { fillColor: [139, 92, 246] }, // violet-500
            styles: { fontSize: 9 },
            columnStyles: {
                5: { halign: 'right' }
            }
        });

        doc.save(`Laporan_Keuangan_${new Date().getTime()}.pdf`);
        setIsExportMenuOpen(false);
    };

    return (
        <div className="space-y-6 pb-10">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <h1 className="text-3xl font-bold text-light-text">Laporan Keuangan</h1>
                <div className="flex gap-2">
                    <button onClick={handleOpenAdd} className="flex items-center justify-center gap-2 bg-primary hover:bg-primary-dark text-white px-4 py-2 rounded-lg font-medium transition-colors shadow-lg shadow-primary/20">
                        <PlusIcon /> Tambah
                    </button>
                    
                    <div className="relative" ref={exportBtnRef}>
                        <button 
                            onClick={() => setIsExportMenuOpen(!isExportMenuOpen)} 
                            className="flex items-center justify-center gap-2 bg-green-600 hover:bg-green-500 text-white px-4 py-2 rounded-lg font-medium transition-colors shadow-lg shadow-green-900/20"
                        >
                            <DownloadIcon /> Export
                        </button>
                        
                        <AnimatePresence>
                            {isExportMenuOpen && (
                                <motion.div 
                                    initial={{ opacity: 0, scale: 0.95, y: 10 }}
                                    animate={{ opacity: 1, scale: 1, y: 0 }}
                                    exit={{ opacity: 0, scale: 0.95, y: 10 }}
                                    className="absolute right-0 mt-2 w-48 bg-dark-accent border border-slate-700 rounded-xl shadow-2xl z-50 overflow-hidden"
                                >
                                    <button 
                                        onClick={exportToCSV}
                                        className="w-full text-left px-4 py-3 text-sm text-light-text hover:bg-slate-700 transition-colors border-b border-slate-800 flex items-center gap-3"
                                    >
                                        <div className="w-2 h-2 rounded-full bg-green-500"></div>
                                        Excel / CSV
                                    </button>
                                    <button 
                                        onClick={exportToPDF}
                                        className="w-full text-left px-4 py-3 text-sm text-light-text hover:bg-slate-700 transition-colors flex items-center gap-3"
                                    >
                                        <div className="w-2 h-2 rounded-full bg-red-500"></div>
                                        PDF Document
                                    </button>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </div>
                </div>
            </div>

            <Card>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
                    {datePref === 'hijri' ? (
                        <>
                            <div>
                                <label className="block text-xs font-medium text-medium-text mb-1 uppercase tracking-tight">Mulai (Hijri)</label>
                                <div className="grid grid-cols-3 gap-1">
                                    <input type="number" min="1" max="30" value={startH.day} onChange={e => setStartH({...startH, day: parseInt(e.target.value)})} className="p-2 rounded bg-dark-accent text-light-text border border-slate-700 text-xs" />
                                    <select value={startH.month} onChange={e => setStartH({...startH, month: parseInt(e.target.value)})} className="p-2 rounded bg-dark-accent text-light-text border border-slate-700 text-xs">
                                        {ISLAMIC_MONTHS.map((m, i) => <option key={m} value={i}>{m}</option>)}
                                    </select>
                                    <input type="number" value={startH.year} onChange={e => setStartH({...startH, year: parseInt(e.target.value)})} className="p-2 rounded bg-dark-accent text-light-text border border-slate-700 text-xs" />
                                </div>
                            </div>
                            <div>
                                <label className="block text-xs font-medium text-medium-text mb-1 uppercase tracking-tight">Selesai (Hijri)</label>
                                <div className="grid grid-cols-3 gap-1">
                                    <input type="number" min="1" max="30" value={endH.day} onChange={e => setEndH({...endH, day: parseInt(e.target.value)})} className="p-2 rounded bg-dark-accent text-light-text border border-slate-700 text-xs" />
                                    <select value={endH.month} onChange={e => setEndH({...endH, month: parseInt(e.target.value)})} className="p-2 rounded bg-dark-accent text-light-text border border-slate-700 text-xs">
                                        {ISLAMIC_MONTHS.map((m, i) => <option key={m} value={i}>{m}</option>)}
                                    </select>
                                    <input type="number" value={endH.year} onChange={e => setEndH({...endH, year: parseInt(e.target.value)})} className="p-2 rounded bg-dark-accent text-light-text border border-slate-700 text-xs" />
                                </div>
                            </div>
                        </>
                    ) : (
                        <>
                            <div>
                                <label className="block text-xs font-medium text-medium-text mb-1 uppercase tracking-tight">Dari Tanggal</label>
                                <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="w-full p-2 rounded bg-dark-accent text-light-text border border-slate-700 focus:border-primary focus:outline-none" />
                            </div>
                            <div>
                                <label className="block text-xs font-medium text-medium-text mb-1 uppercase tracking-tight">Sampai Tanggal</label>
                                <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="w-full p-2 rounded bg-dark-accent text-light-text border border-slate-700 focus:border-primary focus:outline-none" />
                            </div>
                        </>
                    )}
                    <div>
                        <label className="block text-xs font-medium text-medium-text mb-1 uppercase tracking-tight">Sumber</label>
                        <select 
                            value={sourceFilter} 
                            onChange={e => {
                                setSourceFilter(e.target.value as any);
                                setCategoryFilter('all'); // Reset category when source changes
                            }} 
                            className="w-full p-2 rounded bg-dark-accent text-light-text border border-slate-700 focus:border-primary focus:outline-none"
                        >
                            <option value="all">Semua Sumber</option>
                            <option value="personal">Pribadi</option>
                            <option value="business">Bisnis</option>
                        </select>
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-medium-text mb-1 uppercase tracking-tight">Kategori / Bisnis</label>
                        <select 
                            value={categoryFilter} 
                            onChange={e => setCategoryFilter(e.target.value)} 
                            className="w-full p-2 rounded bg-dark-accent text-light-text border border-slate-700 focus:border-primary focus:outline-none"
                        >
                            <option value="all">Semua Kategori</option>
                            {sourceFilter === 'all' ? (
                                <>
                                    <optgroup label="Pribadi">
                                        {categories.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
                                    </optgroup>
                                    <optgroup label="Bisnis">
                                        {businesses.map(b => <option key={b.id} value={b.name}>{b.name}</option>)}
                                    </optgroup>
                                </>
                            ) : sourceFilter === 'personal' ? (
                                categories.map(c => <option key={c.id} value={c.name}>{c.name}</option>)
                            ) : (
                                businesses.map(b => <option key={b.id} value={b.name}>{b.name}</option>)
                            )}
                        </select>
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-medium-text mb-1 uppercase tracking-tight">Tipe</label>
                        <select value={typeFilter} onChange={e => setTypeFilter(e.target.value as any)} className="w-full p-2 rounded bg-dark-accent text-light-text border border-slate-700 focus:border-primary focus:outline-none">
                            <option value="all">Semua Tipe</option>
                            <option value="income">Pemasukan</option>
                            <option value="expense">Pengeluaran</option>
                        </select>
                    </div>
                </div>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Card className="bg-gradient-to-br from-green-900/30 to-green-800/10 border-green-800/30">
                    <p className="text-medium-text text-sm">Total Pemasukan</p>
                    <p className="text-2xl font-bold text-green-400 mt-1">{formatCurrency(totalIncome)}</p>
                </Card>
                <Card className="bg-gradient-to-br from-red-900/30 to-red-800/10 border-red-800/30">
                    <p className="text-medium-text text-sm">Total Pengeluaran</p>
                    <p className="text-2xl font-bold text-red-400 mt-1">{formatCurrency(totalExpense)}</p>
                </Card>
                <Card className="bg-gradient-to-br from-blue-900/30 to-blue-800/10 border-blue-800/30">
                    <p className="text-medium-text text-sm">Net Flow</p>
                    <p className={`text-2xl font-bold mt-1 ${netFlow >= 0 ? 'text-blue-400' : 'text-red-400'}`}>
                        {formatCurrency(netFlow)}
                    </p>
                </Card>
            </div>

            <Card className="overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b border-slate-700 text-medium-text text-xs uppercase tracking-wider">
                                <th className="p-3 font-semibold">Tanggal</th>
                                <th className="p-3 font-semibold">Sumber</th>
                                <th className="p-3 font-semibold">Kategori</th>
                                <th className="p-3 font-semibold">Deskripsi</th>
                                <th className="p-3 font-semibold">Akun</th>
                                <th className="p-3 font-semibold text-right">Jumlah</th>
                                <th className="p-3 font-semibold text-center">Aksi</th>
                            </tr>
                        </thead>
                        <tbody className="text-sm">
                            {filteredTransactions.map((t) => (
                                <tr key={`${t.source}-${t.id}`} className="border-b border-slate-800 hover:bg-slate-700/30 transition-colors group">
                                    <td className="p-3 text-light-text whitespace-nowrap">
                                        {getFormattedDate(t.date, 'medium')}
                                    </td>
                                    <td className="p-3">
                                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${t.source === 'personal' ? 'bg-indigo-500/20 text-indigo-300' : 'bg-orange-500/20 text-orange-300'}`}>
                                            {t.source === 'personal' ? 'Pribadi' : 'Bisnis'}
                                        </span>
                                    </td>
                                    <td className="p-3 text-light-text font-medium">{t.category}</td>
                                    <td className="p-3 text-medium-text max-w-xs truncate">{t.notes || '-'}</td>
                                    <td className="p-3 text-medium-text whitespace-nowrap">{t.wallet_name}</td>
                                    <td className={`p-3 text-right font-bold whitespace-nowrap ${t.type === 'income' ? 'text-green-400' : 'text-red-400'}`}>
                                        {t.type === 'expense' ? '-' : '+'} {formatCurrency(t.amount)}
                                    </td>
                                    <td className="p-3">
                                        <div className="flex items-center justify-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                            <button onClick={() => handleOpenEdit(t)} className="p-1 text-primary-light hover:text-white transition-colors"><EditIcon /></button>
                                            <button onClick={() => handleDelete(t)} className="p-1 text-red-500 hover:text-white transition-colors"><TrashIcon /></button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                            {filteredTransactions.length === 0 && (
                                <tr><td colSpan={7} className="p-8 text-center text-medium-text">Tidak ada data.</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </Card>

            {/* Add / Edit Modal */}
            <AnimatePresence>
                {(isAddModalOpen || editingTransaction) && (
                    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                        <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }} className="w-full max-w-md bg-dark-accent border border-slate-700 rounded-2xl shadow-2xl p-6 relative">
                            <button onClick={() => { setIsAddModalOpen(false); setEditingTransaction(null); }} className="absolute top-4 right-4 text-medium-text hover:text-white"><XIcon /></button>
                            <h2 className="text-xl font-bold mb-6 text-light-text">{editingTransaction ? 'Edit Transaksi' : 'Tambah Transaksi'}</h2>
                            <form onSubmit={handleSave} className="space-y-4">
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-medium text-medium-text mb-1 uppercase">Sumber</label>
                                        <select value={formData.source} onChange={e => setFormData({...formData, source: e.target.value as any, category: e.target.value === 'personal' ? (categories[0]?.name || '') : (businesses[0]?.name || '')})} className="w-full p-2.5 rounded bg-slate-800 border border-slate-700 text-light-text">
                                            <option value="personal">Pribadi</option>
                                            <option value="business">Bisnis</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-medium-text mb-1 uppercase">Tipe</label>
                                        <select value={formData.type} onChange={e => setFormData({...formData, type: e.target.value as any})} className="w-full p-2.5 rounded bg-slate-800 border border-slate-700 text-light-text">
                                            <option value="expense">Pengeluaran</option>
                                            <option value="income">Pemasukan</option>
                                        </select>
                                    </div>
                                </div>
                                
                                <div>
                                    <label className="block text-xs font-medium text-medium-text mb-1 uppercase">{formData.source === 'personal' ? 'Kategori' : 'Bisnis'}</label>
                                    <select value={formData.category} onChange={e => setFormData({...formData, category: e.target.value})} className="w-full p-2.5 rounded bg-slate-800 border border-slate-700 text-light-text">
                                        {formData.source === 'personal' ? (
                                            categories.map(c => <option key={c.id} value={c.name}>{c.name}</option>)
                                        ) : (
                                            businesses.map(b => <option key={b.id} value={b.name}>{b.name}</option>)
                                        )}
                                    </select>
                                </div>

                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-medium text-medium-text mb-1 uppercase">Jumlah (Rp)</label>
                                        <input type="number" value={formData.amount} onChange={e => setFormData({...formData, amount: e.target.value})} className="w-full p-2.5 rounded bg-slate-800 border border-slate-700 text-light-text" required />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-medium-text mb-1 uppercase">Tanggal</label>
                                        <input type="date" value={formData.date} onChange={e => setFormData({...formData, date: e.target.value})} className="w-full p-2.5 rounded bg-slate-800 border border-slate-700 text-light-text" required />
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-xs font-medium text-medium-text mb-1 uppercase">Rekening</label>
                                    <select value={formData.wallet_account_id} onChange={e => setFormData({...formData, wallet_account_id: e.target.value})} className="w-full p-2.5 rounded bg-slate-800 border border-slate-700 text-light-text">
                                        {wallets.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-xs font-medium text-medium-text mb-1 uppercase">Catatan</label>
                                    <textarea value={formData.notes} onChange={e => setFormData({...formData, notes: e.target.value})} className="w-full p-2.5 rounded bg-slate-800 border border-slate-700 text-light-text resize-none h-20" />
                                </div>

                                <button type="submit" disabled={isSubmitting} className="w-full p-3 bg-primary hover:bg-primary-dark rounded-xl font-bold text-white transition-all disabled:opacity-50">
                                    {isSubmitting ? 'Menyimpan...' : 'Simpan Transaksi'}
                                </button>
                            </form>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
};

export default Reports;
