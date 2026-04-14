
import React, { useState, useEffect } from 'react';
import { BusinessRecord, BusinessType, BusinessName, WalletAccount, Business } from '../types';
import Card from '../components/Card';
import { motion } from 'framer-motion';
import { PlusIcon, TrashIcon, EditIcon } from '../components/icons/Icons';
import { supabase } from '../lib/supabaseClient';
import { DEFAULT_BUSINESS_NAMES } from '../constants';
import { getFormattedDate } from '../lib/dateUtils';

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
        
        const recordToInsert = {
            date: new Date().toLocaleDateString('en-CA'), // Menggunakan tanggal lokal YYYY-MM-DD
            type, 
            business_name: businessName,
            amount: Number(amount), 
            notes, 
            wallet_account_id: walletAccountId, 
            user_id: user.id,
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
        setAmount('');
        setNotes('');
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
    
    if (loading) return <p>Loading business data...</p>;

    return (
        <div className="space-y-6">
            <h1 className="text-3xl font-bold text-light-text">Bisnis Tracker</h1>

            <Card>
                <form onSubmit={handleSubmit} className="space-y-4">
                    <h2 className="text-lg font-semibold text-light-text">Tambah Catatan Bisnis</h2>
                    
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

            <Card>
                <h2 className="text-lg font-semibold mb-4 text-light-text">Kelola Jenis Bisnis</h2>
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
                <ul className="space-y-2">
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

            <Card>
                <h2 className="text-lg font-semibold mb-4 text-light-text">Riwayat Transaksi Bisnis</h2>
                <ul className="space-y-3 max-h-96 overflow-y-auto pr-2">
                    {records.slice(0, 20).map((r) => (
                        <motion.li 
                            key={r.id}
                            layout
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="flex justify-between items-center p-3 bg-slate-700/50 rounded-lg"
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
                                <button onClick={() => handleDeleteRecord(r)} className="text-medium-text hover:text-red-500"><TrashIcon /></button>
                            </div>
                        </motion.li>
                    ))}
                </ul>
            </Card>
        </div>
    );
};

export default BusinessTracker;
