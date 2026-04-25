
import React, { useState, useEffect } from 'react';
import { BusinessRecord, BusinessType, BusinessName, WalletAccount, Business } from '../types';
import Card from '../components/Card';
import { motion, AnimatePresence } from 'framer-motion';
import { PlusIcon, TrashIcon, EditIcon } from '../components/icons/Icons';
import { supabase } from '../lib/supabaseClient';
import { DEFAULT_BUSINESS_NAMES } from '../constants';
import { getFormattedDate } from '../lib/dateUtils';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

const BusinessTracker: React.FC = () => {
    const [records, setRecords] = useState<BusinessRecord[]>([]);
    const [accounts, setAccounts] = useState<WalletAccount[]>([]);
    const [businessNames, setBusinessNames] = useState<Business[]>([]);
    const [loading, setLoading] = useState(true);
    
    // State for transaction form
    const [type, setType] = useState<BusinessType>('income');
    const [amount, setAmount] = useState('');
    const [businessName, setBusinessName] = useState<BusinessName>('');
    const [notes, setNotes] = useState('');
    const [walletAccountId, setWalletAccountId] = useState<string>('');

    // State for business CRUD
    const [newBusinessName, setNewBusinessName] = useState('');
    const [editingBusiness, setEditingBusiness] = useState<{ id: string; name: string; originalName: string } | null>(null);

    // State for modals and pagination
    // State for modals and pagination
    const [isMenuModalOpen, setIsMenuModalOpen] = useState(false);
    const [isTransactionModalOpen, setIsTransactionModalOpen] = useState(false);
    const [isManageBusinessModalOpen, setIsManageBusinessModalOpen] = useState(false);
    
    const [currentPage, setCurrentPage] = useState(0);
    const itemsPerPage = 50;
    
    const [selectedRecord, setSelectedRecord] = useState<BusinessRecord | null>(null);
    const [isOptionsModalOpen, setIsOptionsModalOpen] = useState(false);
    const [isEditMode, setIsEditMode] = useState(false);
    const [editingRecordId, setEditingRecordId] = useState<string | null>(null);

    // Chart state
    const [chartFilter, setChartFilter] = useState<'1_month' | '1_year'>('1_month');
    const [isChartMenuOpen, setIsChartMenuOpen] = useState(false);

    useEffect(() => {
        const fetchData = async () => {
            setLoading(true);
            const { data: { user } } = await supabase.auth.getUser();

            const [recordsRes, accountsRes, businessesRes] = await Promise.all([
                supabase.from('business_records').select('*').order('created_at', { ascending: false }),
                supabase.from('wallet_accounts').select('*').or('is_archived.eq.false,is_archived.is.null'),
                supabase.from('business_names').select('*')
            ]);

            if (recordsRes.error || accountsRes.error || businessesRes.error) {
                console.error(recordsRes.error || accountsRes.error || businessesRes.error);
            } else {
                setRecords(recordsRes.data || []);
                setAccounts(accountsRes.data || []);
                if (accountsRes.data && accountsRes.data.length > 0) {
                    setWalletAccountId(accountsRes.data[0].id);
                }

                if (businessesRes.data && businessesRes.data.length > 0) {
                    setBusinessNames(businessesRes.data);
                    setBusinessName(businessesRes.data[0].name);
                } else if (user) {
                    // Auto-populate default business names for new users
                    const defaultBusinesses = DEFAULT_BUSINESS_NAMES.map(name => ({ name, user_id: user.id }));
                    const { data: inserted, error: insertErr } = await supabase.from('business_names').insert(defaultBusinesses).select();
                    if (!insertErr && inserted) {
                        setBusinessNames(inserted);
                        setBusinessName(inserted[0].name);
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
        if (!amount || Number(amount) <= 0 || !businessName || !walletAccountId) {
            alert("Harap isi semua kolom yang diperlukan.");
            return;
        }

        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return alert("Sesi Anda telah berakhir. Silakan login kembali.");
        
        const recordData = {
            type, 
            business_name: businessName,
            amount: Number(amount), 
            notes, 
            wallet_account_id: walletAccountId, 
            user_id: user.id,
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

            const { data: updatedRecord, error: updateError } = await supabase.from('business_records').update(recordData).eq('id', editingRecordId).select().single();
            if (updateError) {
                console.error(updateError);
                alert('Gagal memperbarui catatan bisnis.');
                return;
            }
            setRecords(prev => prev.map(r => r.id === editingRecordId ? updatedRecord : r));
        } else {
            const recordToInsert = {
                ...recordData,
                date: new Date().toLocaleDateString('en-CA'), // Menggunakan tanggal lokal YYYY-MM-DD
            };

            const { data: newRecord, error: recordError } = await supabase.from('business_records').insert(recordToInsert).select().single();
            if (recordError) return alert('Gagal menyimpan catatan bisnis.');

            const accountToUpdate = accounts.find(acc => acc.id === walletAccountId);
            if (accountToUpdate) {
                const newBalance = type === 'income' ? accountToUpdate.balance + Number(amount) : accountToUpdate.balance - Number(amount);
                const { error: accountError } = await supabase.from('wallet_accounts').update({ balance: newBalance }).eq('id', walletAccountId);
                if(accountError) console.error("Error updating balance:", accountError);
                else setAccounts(prev => prev.map(acc => acc.id === walletAccountId ? { ...acc, balance: newBalance } : acc));
            }
            
            setRecords(prev => [newRecord, ...prev]);
        }

        // Fetch accounts again to be safe
        const { data: accountsData } = await supabase.from('wallet_accounts').select('*').or('is_archived.eq.false,is_archived.is.null');
        if (accountsData) setAccounts(accountsData);

        setAmount('');
        setNotes('');
        setIsEditMode(false);
        setEditingRecordId(null);
        setIsTransactionModalOpen(false);
    };

    const handleDeleteRecord = async (record: BusinessRecord) => {
        const { error } = await supabase.from('business_records').delete().eq('id', record.id);
        if (error) return alert('Gagal menghapus catatan.');
        
        const accountToUpdate = accounts.find(acc => acc.id === record.wallet_account_id);
        if (accountToUpdate) {
            const newBalance = record.type === 'income' ? accountToUpdate.balance - record.amount : accountToUpdate.balance + record.amount;
            const { error: accountError } = await supabase.from('wallet_accounts').update({ balance: newBalance }).eq('id', record.wallet_account_id);
            if (accountError) console.error("Error reverting balance:", accountError);
            else setAccounts(prev => prev.map(acc => acc.id === record.wallet_account_id ? {...acc, balance: newBalance} : acc));
        }

        setRecords(prev => prev.filter(r => r.id !== record.id));
    };

    const openEditModal = (record: BusinessRecord) => {
        setIsEditMode(true);
        setEditingRecordId(record.id);
        setType(record.type);
        setAmount(record.amount.toString());
        setBusinessName(record.business_name);
        setNotes(record.notes || '');
        setWalletAccountId(record.wallet_account_id);
        setIsOptionsModalOpen(false);
        setIsTransactionModalOpen(true);
    };

    const openAddModal = () => {
        setIsEditMode(false);
        setEditingRecordId(null);
        setType('income');
        setAmount('');
        setNotes('');
        setIsMenuModalOpen(false);
        setIsTransactionModalOpen(true);
    };

    const openManageBusinessModal = () => {
        setIsMenuModalOpen(false);
        setIsManageBusinessModalOpen(true);
    };

    // --- Business CRUD Functions ---

    const handleAddBusiness = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newBusinessName.trim()) return;
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return alert("Sesi Anda telah berakhir.");
        
        const { data, error } = await supabase.from('business_names').insert({ name: newBusinessName, user_id: user.id }).select().single();
        if (error) {
            if (error.code === '23505') alert('Nama bisnis sudah ada.');
            else alert('Gagal menambahkan bisnis.');
        } else {
            setBusinessNames(prev => [...prev, data]);
            setNewBusinessName('');
        }
    };

    const handleDeleteBusiness = async (business: Business) => {
        const { data: existingRecords } = await supabase.from('business_records').select('id').eq('business_name', business.name).limit(1);
        if (existingRecords && existingRecords.length > 0) {
            return alert('Tidak dapat menghapus bisnis yang sudah memiliki catatan transaksi.');
        }

        const { error } = await supabase.from('business_names').delete().eq('id', business.id);
        if (error) alert('Gagal menghapus bisnis.');
        else setBusinessNames(prev => prev.filter(b => b.id !== business.id));
    };

    const handleUpdateBusiness = async () => {
        if (!editingBusiness || !editingBusiness.name.trim()) return;

        // Update name in business_names table
        const { error: updateNameError } = await supabase.from('business_names').update({ name: editingBusiness.name }).eq('id', editingBusiness.id);
        if (updateNameError) return alert('Gagal memperbarui nama bisnis.');

        // Update all related records in business_records table
        const { error: updateRecordsError } = await supabase.from('business_records').update({ business_name: editingBusiness.name }).eq('business_name', editingBusiness.originalName);
        if (updateRecordsError) console.error("Error updating records for business name change:", updateRecordsError);

        setBusinessNames(prev => prev.map(b => b.id === editingBusiness.id ? { ...b, name: editingBusiness.name } : b));
        setRecords(prev => prev.map(r => r.business_name === editingBusiness.originalName ? { ...r, business_name: editingBusiness.name } : r));
        setEditingBusiness(null);
    };
    
    const chartData = React.useMemo(() => {
        const now = new Date();
        const filteredRecords = records.filter(r => {
            const recordDate = new Date(r.date);
            const diffTime = Math.abs(now.getTime() - recordDate.getTime());
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
            if (chartFilter === '1_month') return diffDays <= 30;
            if (chartFilter === '1_year') return diffDays <= 365;
            return true;
        });

        const profitMap: Record<string, number> = {};
        filteredRecords.forEach(r => {
            if (!profitMap[r.business_name]) profitMap[r.business_name] = 0;
            if (r.type === 'income') profitMap[r.business_name] += r.amount;
            else profitMap[r.business_name] -= r.amount;
        });

        return Object.keys(profitMap).map(name => ({
            name,
            profit: profitMap[name]
        })).sort((a, b) => b.profit - a.profit);
    }, [records, chartFilter]);

    const totalPages = Math.ceil(records.length / itemsPerPage);

    if (loading) return <p>Loading business data...</p>;

    return (
        <div className="space-y-6 relative">
            <div className="flex justify-between items-center">
                <h1 className="text-3xl font-bold text-light-text">Bisnis Tracker</h1>
                <div className="relative">
                    <button 
                        onClick={() => setIsMenuModalOpen(!isMenuModalOpen)}
                        className="p-2 bg-primary text-white rounded-full hover:bg-primary-dark transition-colors shadow-lg"
                    >
                        <PlusIcon />
                    </button>
                    
                    {/* Menu Dropdown */}
                    <AnimatePresence>
                        {isMenuModalOpen && (
                            <>
                                <div className="fixed inset-0 z-40" onClick={() => setIsMenuModalOpen(false)}></div>
                                <motion.div 
                                    initial={{ opacity: 0, y: -10, scale: 0.95 }}
                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                    exit={{ opacity: 0, y: -10, scale: 0.95 }}
                                    className="absolute right-0 mt-2 w-48 bg-dark-card border border-slate-700 rounded-xl shadow-2xl z-50 overflow-hidden"
                                >
                                    <button 
                                        onClick={openAddModal}
                                        className="w-full text-left px-4 py-3 text-light-text hover:bg-slate-700/50 transition-colors text-sm font-medium"
                                    >
                                        Tambah Transaksi
                                    </button>
                                    <button 
                                        onClick={openManageBusinessModal}
                                        className="w-full text-left px-4 py-3 text-light-text hover:bg-slate-700/50 transition-colors text-sm font-medium border-t border-slate-700/50"
                                    >
                                        Kelola Jenis Bisnis
                                    </button>
                                </motion.div>
                            </>
                        )}
                    </AnimatePresence>
                </div>
            </div>

            <Card>
                <div className="flex justify-between items-center mb-6">
                    <h2 className="text-lg font-semibold text-light-text">Profit per Bisnis</h2>
                    <div className="relative">
                        <button 
                            onClick={() => setIsChartMenuOpen(!isChartMenuOpen)}
                            className="p-2 text-medium-text hover:text-light-text transition-colors rounded-full hover:bg-slate-700/50"
                        >
                            <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path d="M10 6a2 2 0 110-4 2 2 0 010 4zM10 12a2 2 0 110-4 2 2 0 010 4zM10 18a2 2 0 110-4 2 2 0 010 4z"></path></svg>
                        </button>
                        <AnimatePresence>
                            {isChartMenuOpen && (
                                <>
                                    <div className="fixed inset-0 z-40" onClick={() => setIsChartMenuOpen(false)}></div>
                                    <motion.div 
                                        initial={{ opacity: 0, y: -10, scale: 0.95 }}
                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                        exit={{ opacity: 0, y: -10, scale: 0.95 }}
                                        className="absolute right-0 mt-2 w-32 bg-dark-card border border-slate-700 rounded-xl shadow-2xl z-50 overflow-hidden"
                                    >
                                        <button 
                                            onClick={() => { setChartFilter('1_month'); setIsChartMenuOpen(false); }}
                                            className={`w-full text-left px-4 py-3 transition-colors text-sm font-medium ${chartFilter === '1_month' ? 'bg-primary/20 text-primary-light' : 'text-light-text hover:bg-slate-700/50'}`}
                                        >
                                            1 Bulan
                                        </button>
                                        <button 
                                            onClick={() => { setChartFilter('1_year'); setIsChartMenuOpen(false); }}
                                            className={`w-full text-left px-4 py-3 transition-colors text-sm font-medium border-t border-slate-700/50 ${chartFilter === '1_year' ? 'bg-primary/20 text-primary-light' : 'text-light-text hover:bg-slate-700/50'}`}
                                        >
                                            1 Tahun
                                        </button>
                                    </motion.div>
                                </>
                            )}
                        </AnimatePresence>
                    </div>
                </div>
                <div className="h-64 w-full">
                    {chartData.length > 0 ? (
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={chartData} margin={{ top: 10, right: 10, left: 20, bottom: 20 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                                <XAxis dataKey="name" stroke="#94a3b8" tick={{ fill: '#94a3b8', fontSize: 12 }} tickLine={false} axisLine={false} />
                                <YAxis stroke="#94a3b8" tick={{ fill: '#94a3b8', fontSize: 12 }} tickLine={false} axisLine={false} tickFormatter={(value) => `Rp ${value / 1000}k`} />
                                <Tooltip 
                                    cursor={{ fill: '#334155', opacity: 0.4 }}
                                    contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: '0.5rem', color: '#f8fafc' }}
                                    formatter={(value: number) => [`Rp ${value.toLocaleString('id-ID')}`, 'Profit']}
                                />
                                <Bar dataKey="profit" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    ) : (
                        <div className="flex items-center justify-center h-full text-medium-text">
                            Belum ada data profit untuk periode ini.
                        </div>
                    )}
                </div>
            </Card>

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
                                        {isEditMode ? 'Edit Transaksi Bisnis' : 'Tambah Transaksi Bisnis'}
                                    </h2>
                                    <button onClick={() => setIsTransactionModalOpen(false)} className="text-medium-text hover:text-light-text">
                                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                                    </button>
                                </div>
                                <form onSubmit={handleSubmit} className="space-y-4">
                                    <select value={walletAccountId} onChange={e => setWalletAccountId(e.target.value)} className="w-full p-2 rounded bg-dark-accent text-light-text focus:outline-none focus:ring-2 focus:ring-primary" required>
                                        <option value="" disabled>Pilih Rekening</option>
                                        {accounts.map(acc => <option key={acc.id} value={acc.id}>{acc.name} ({formatCurrency(acc.balance)})</option>)}
                                    </select>

                                    <select value={businessName} onChange={e => setBusinessName(e.target.value)} className="w-full p-2 rounded bg-dark-accent text-light-text focus:outline-none focus:ring-2 focus:ring-primary" required>
                                        <option value="" disabled>Pilih Bisnis</option>
                                        {businessNames.map(b => <option key={b.id} value={b.name}>{b.name}</option>)}
                                    </select>
                                    <div className="grid grid-cols-2 gap-4">
                                        <button type="button" onClick={() => setType('income')} className={`p-2 rounded-lg transition-colors font-medium ${type === 'income' ? 'bg-primary text-white' : 'bg-dark-accent text-medium-text hover:text-light-text'}`}>Pemasukan</button>
                                        <button type="button" onClick={() => setType('expense')} className={`p-2 rounded-lg transition-colors font-medium ${type === 'expense' ? 'bg-primary text-white' : 'bg-dark-accent text-medium-text hover:text-light-text'}`}>Pengeluaran</button>
                                    </div>
                                    <input type="number" value={amount} onChange={e => setAmount(e.target.value)} placeholder="Jumlah (Rp)" className="w-full p-2 rounded bg-dark-accent text-light-text focus:outline-none focus:ring-2 focus:ring-primary" required/>
                                    <input type="text" value={notes} onChange={e => setNotes(e.target.value)} placeholder="Catatan" className="w-full p-2 rounded bg-dark-accent text-light-text focus:outline-none focus:ring-2 focus:ring-primary" />
                                    <button type="submit" className="w-full p-3 bg-primary hover:bg-primary-dark rounded-lg font-bold text-white transition-colors">Simpan</button>
                                </form>
                            </Card>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* Manage Business Modal */}
            <AnimatePresence>
                {isManageBusinessModalOpen && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                        <motion.div 
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            className="w-full max-w-md"
                        >
                            <Card className="shadow-2xl border-slate-700/50 bg-dark-card/95 backdrop-blur-xl">
                                <div className="flex justify-between items-center mb-4">
                                    <h2 className="text-lg font-semibold text-light-text">Kelola Jenis Bisnis</h2>
                                    <button onClick={() => setIsManageBusinessModalOpen(false)} className="text-medium-text hover:text-light-text">
                                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                                    </button>
                                </div>
                                <form onSubmit={handleAddBusiness} className="flex gap-2 mb-4">
                                    <input
                                        type="text"
                                        value={newBusinessName}
                                        onChange={(e) => setNewBusinessName(e.target.value)}
                                        placeholder="Nama Bisnis Baru..."
                                        className="flex-grow p-2 rounded bg-dark-accent text-light-text focus:outline-none focus:ring-2 focus:ring-primary"
                                    />
                                    <button type="submit" className="p-2 bg-primary rounded hover:bg-primary-dark text-white transition-colors"><PlusIcon /></button>
                                </form>
                                <ul className="space-y-2 max-h-60 overflow-y-auto pr-2 custom-scrollbar">
                                    {businessNames.map(b => (
                                        <li key={b.id} className="flex items-center justify-between p-2 rounded-lg bg-slate-700/50">
                                            {editingBusiness?.id === b.id ? (
                                                <input
                                                    type="text"
                                                    value={editingBusiness.name}
                                                    onChange={(e) => setEditingBusiness({...editingBusiness, name: e.target.value})}
                                                    className="flex-1 bg-slate-600 p-1 rounded text-light-text"
                                                    autoFocus
                                                    onBlur={handleUpdateBusiness}
                                                    onKeyDown={e => e.key === 'Enter' && handleUpdateBusiness()}
                                                />
                                            ) : (
                                                <span className="flex-1 text-light-text">{b.name}</span>
                                            )}
                                            <div className="flex items-center gap-2">
                                                <button onClick={() => setEditingBusiness({ id: b.id, name: b.name, originalName: b.name })} className="text-medium-text hover:text-primary-light"><EditIcon /></button>
                                                <button onClick={() => handleDeleteBusiness(b)} className="text-medium-text hover:text-red-500"><TrashIcon /></button>
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            </Card>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            <Card>
                <h2 className="text-lg font-semibold mb-4 text-light-text">Riwayat Transaksi Bisnis</h2>
                <ul className="space-y-3">
                    {records.slice(currentPage * itemsPerPage, (currentPage + 1) * itemsPerPage).map((r) => (
                        <motion.li 
                            key={r.id}
                            layout
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            onClick={() => {
                                setSelectedRecord(r);
                                setIsOptionsModalOpen(true);
                            }}
                            className="flex justify-between items-center p-3 bg-slate-700/50 rounded-lg border border-slate-700/50 hover:border-slate-500 transition-colors cursor-pointer"
                        >
                            <div>
                                <p className="font-semibold text-light-text">{r.notes || r.business_name}</p>
                                <p className="text-sm text-medium-text">
                                    {r.business_name} - {getFormattedDate(r.date, 'medium')}
                                </p>
                            </div>
                            <div className="flex items-center gap-4">
                                <p className={`font-bold ${r.type === 'income' ? 'text-green-400' : 'text-red-400'}`}>
                                    {r.type === 'income' ? '+' : '-'} {formatCurrency(r.amount)}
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
                                <p className="text-sm text-medium-text text-center mt-1">{selectedRecord.notes || selectedRecord.business_name}</p>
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

export default BusinessTracker;
