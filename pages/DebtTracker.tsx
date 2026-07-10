import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabaseClient';
import { Debt, DebtPayment } from '../types';
import Card from '../components/Card';
import { motion, AnimatePresence } from 'framer-motion';
import { PlusIcon, TrashIcon, EditIcon } from '../components/icons/Icons';

const DebtTracker: React.FC = () => {
    const [debts, setDebts] = useState<Debt[]>([]);
    const [accounts, setAccounts] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [showForm, setShowForm] = useState(false);
    const [selectedDebt, setSelectedDebt] = useState<Debt | null>(null);
    const [paymentAmount, setPaymentAmount] = useState<number | ''>('');
    const [showPaymentForm, setShowPaymentForm] = useState(false);
    const [addToFinance, setAddToFinance] = useState(false);
    const [paymentAddToFinance, setPaymentAddToFinance] = useState(false);
    const [paymentWalletAccountId, setPaymentWalletAccountId] = useState<string>('');
    
    // Form state
    const [personName, setPersonName] = useState('');
    const [type, setType] = useState<'payable' | 'receivable'>('payable');
    const [amount, setAmount] = useState<number | ''>('');
    const [dueDate, setDueDate] = useState('');
    const [notes, setNotes] = useState('');
    const [walletAccountId, setWalletAccountId] = useState<string>('');

    const [debtToDelete, setDebtToDelete] = useState<string | null>(null);

    const fetchData = async () => {
        setLoading(true);
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
            const [debtsRes, accountsRes] = await Promise.all([
                supabase.from('debts').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
                supabase.from('wallet_accounts').select('*').or('is_archived.eq.false,is_archived.is.null')
            ]);
            
            if (!debtsRes.error && debtsRes.data) {
                setDebts(debtsRes.data);
            }
            if (!accountsRes.error && accountsRes.data) {
                setAccounts(accountsRes.data);
                if (accountsRes.data.length > 0) {
                    setWalletAccountId(accountsRes.data[0].id);
                    setPaymentWalletAccountId(accountsRes.data[0].id);
                }
            }
        }
        setLoading(false);
    };

    useEffect(() => {
        fetchData();
    }, []);

    const handleAddDebt = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!personName || !amount || !walletAccountId) return;

        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        const newDebt = {
            user_id: user.id,
            person_name: personName,
            type,
            amount: Number(amount),
            remaining_amount: Number(amount),
            due_date: dueDate || null,
            notes,
            status: 'active'
        };

        const { data, error } = await supabase.from('debts').insert(newDebt).select().single();
        if (!error && data) {
            setDebts([data, ...debts]);
            
            if (addToFinance && walletAccountId) {
                const financeType = type === 'receivable' ? 'expense' : 'income';
                const financeRecord = {
                    date: new Date().toLocaleDateString('en-CA'),
                    type: financeType,
                    category: 'Debt',
                    amount: Number(amount),
                    notes: `${type === 'receivable' ? 'Piutang ke' : 'Hutang dari'} ${personName} ${notes ? '- ' + notes : ''}`,
                    wallet_account_id: walletAccountId,
                    user_id: user.id,
                };
                const { error: financeError } = await supabase.from('finance_records').insert(financeRecord);
                if (financeError) console.error("Error adding finance record:", financeError);
                const accountToUpdate = accounts.find(acc => acc.id === walletAccountId);
                if (accountToUpdate) {
                    const newBalance = financeType === 'income' ? accountToUpdate.balance + Number(amount) : accountToUpdate.balance - Number(amount);
                    const { error: accountError } = await supabase.from('wallet_accounts').update({ balance: newBalance }).eq('id', walletAccountId);
                    if (accountError) console.error("Error updating balance:", accountError);
                    else setAccounts(prev => prev.map(acc => acc.id === walletAccountId ? { ...acc, balance: newBalance } : acc));
                }
            }

            setShowForm(false);
            setPersonName('');
            setAmount('');
            setDueDate('');
            setNotes('');
        } else {
            console.error("Error adding debt:", error);
            alert("Gagal menambahkan data.");
        }
    };

    const confirmDelete = async () => {
        if (!debtToDelete) return;
        const { error } = await supabase.from('debts').delete().eq('id', debtToDelete);
        if (!error) {
            setDebts(debts.filter(d => d.id !== debtToDelete));
        }
        setDebtToDelete(null);
    };



    const handlePartialPayment = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedDebt || !paymentAmount || paymentAmount <= 0) return;

        const newRemaining = selectedDebt.remaining_amount - Number(paymentAmount);
        if (newRemaining < 0) {
            alert("Jumlah pembayaran melebihi sisa hutang/piutang.");
            return;
        }

        const status = newRemaining === 0 ? 'paid' : 'active';

        const { error } = await supabase
            .from('debts')
            .update({ remaining_amount: newRemaining, status })
            .eq('id', selectedDebt.id);

        if (!error) {
            if (paymentAddToFinance && paymentWalletAccountId) {
                const { data: { user } } = await supabase.auth.getUser();
                if (user) {
                    const financeType = selectedDebt.type === 'receivable' ? 'income' : 'expense';
                    const financeRecord = {
                        date: new Date().toLocaleDateString('en-CA'),
                        type: financeType,
                        category: 'Debt',
                        amount: Number(paymentAmount),
                        notes: `Pembayaran ${selectedDebt.type === 'receivable' ? 'Piutang dari' : 'Hutang ke'} ${selectedDebt.person_name}`,
                        wallet_account_id: paymentWalletAccountId,
                        user_id: user.id,
                    };
                    const { error: financeError } = await supabase.from('finance_records').insert(financeRecord);
                    if (financeError) console.error("Error adding finance record:", financeError);
                    
                    const accountToUpdate = accounts.find(acc => acc.id === paymentWalletAccountId);
                    if (accountToUpdate) {
                        const newBalance = financeType === 'income' ? accountToUpdate.balance + Number(paymentAmount) : accountToUpdate.balance - Number(paymentAmount);
                        const { error: accountError } = await supabase.from('wallet_accounts').update({ balance: newBalance }).eq('id', paymentWalletAccountId);
                        if (accountError) console.error("Error updating balance:", accountError);
                        else setAccounts(prev => prev.map(acc => acc.id === paymentWalletAccountId ? { ...acc, balance: newBalance } : acc));
                    }
                }
            }

            setDebts(debts.map(d => d.id === selectedDebt.id ? { ...d, remaining_amount: newRemaining, status } : d));
            setShowPaymentForm(false);
            setSelectedDebt(null);
            setPaymentAmount('');
        } else {
            console.error("Error updating debt:", error);
            alert("Gagal memproses pembayaran.");
        }
    };

    const totalPayable = debts.filter(d => d.type === 'payable' && d.status === 'active').reduce((sum, d) => sum + d.remaining_amount, 0);
    const totalReceivable = debts.filter(d => d.type === 'receivable' && d.status === 'active').reduce((sum, d) => sum + d.remaining_amount, 0);

    const sortedDebts = [...debts].sort((a, b) => {
        if (a.type === b.type) {
            return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
        }
        return a.type === 'payable' ? -1 : 1;
    });

    return (
        <div className="space-y-6 pb-10">
            <div className="flex justify-between items-center">
                <h1 className="text-3xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-primary-light to-primary tracking-tight">Debt Tracker</h1>
                <button 
                    onClick={() => setShowForm(!showForm)}
                    className="p-2 bg-primary text-white rounded-full hover:bg-primary-dark transition-colors shadow-lg"
                >
                    {showForm ? (
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                    ) : (
                        <PlusIcon />
                    )}
                </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card className="relative overflow-hidden group border-red-500/20 bg-gradient-to-br from-slate-800 to-slate-900 shadow-lg">
                    <div className="absolute top-0 right-0 -mt-4 -mr-4 w-32 h-32 bg-red-500/10 rounded-full blur-3xl pointer-events-none"></div>
                    <div className="relative z-10">
                        <div className="flex items-center gap-3 mb-3">
                            <div className="p-2.5 bg-red-500/10 rounded-xl text-red-400 border border-red-500/20">
                                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 17h8m0 0V9m0 8l-8-8-4 4-6-6" /></svg>
                            </div>
                            <h3 className="text-red-400 font-medium">Total Hutang (Harus Dibayar)</h3>
                        </div>
                        <p className="text-3xl font-bold text-light-text tracking-tight">Rp {totalPayable.toLocaleString('id-ID')}</p>
                    </div>
                </Card>
                <Card className="relative overflow-hidden group border-green-500/20 bg-gradient-to-br from-slate-800 to-slate-900 shadow-lg">
                    <div className="absolute top-0 right-0 -mt-4 -mr-4 w-32 h-32 bg-green-500/10 rounded-full blur-3xl pointer-events-none"></div>
                    <div className="relative z-10">
                        <div className="flex items-center gap-3 mb-3">
                            <div className="p-2.5 bg-green-500/10 rounded-xl text-green-400 border border-green-500/20">
                                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" /></svg>
                            </div>
                            <h3 className="text-green-400 font-medium">Total Piutang (Akan Diterima)</h3>
                        </div>
                        <p className="text-3xl font-bold text-light-text tracking-tight">Rp {totalReceivable.toLocaleString('id-ID')}</p>
                    </div>
                </Card>
            </div>

            <AnimatePresence>
                {showForm && (
                    <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="overflow-hidden"
                    >
                        <Card>
                            <form onSubmit={handleAddDebt} className="space-y-4">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm text-medium-text mb-1">Jenis</label>
                                        <select 
                                            value={type} 
                                            onChange={(e) => setType(e.target.value as any)}
                                            className="w-full p-3 rounded-xl bg-dark-accent text-light-text border border-slate-700 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none transition-all"
                                        >
                                            <option value="payable">Hutang (Saya Pinjam)</option>
                                            <option value="receivable">Piutang (Orang Pinjam)</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-sm text-medium-text mb-1">Nama Orang / Pihak</label>
                                        <input 
                                            type="text" 
                                            required
                                            value={personName}
                                            onChange={(e) => setPersonName(e.target.value)}
                                            className="w-full p-3 rounded-xl bg-dark-accent text-light-text border border-slate-700 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none transition-all"
                                            placeholder="Cth: Budi"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm text-medium-text mb-1">Jumlah (Rp)</label>
                                        <input 
                                            type="number" 
                                            required
                                            value={amount}
                                            onChange={(e) => setAmount(Number(e.target.value))}
                                            className="w-full p-3 rounded-xl bg-dark-accent text-light-text border border-slate-700 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none transition-all"
                                            placeholder="0"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm text-medium-text mb-1">Jatuh Tempo (Opsional)</label>
                                        <input 
                                            type="date" 
                                            value={dueDate}
                                            onChange={(e) => setDueDate(e.target.value)}
                                            className="w-full p-3 rounded-xl bg-dark-accent text-light-text border border-slate-700 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none transition-all"
                                        />
                                    </div>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm text-medium-text mb-1">Pilih Rekening</label>
                                        <select 
                                            value={walletAccountId} 
                                            onChange={e => setWalletAccountId(e.target.value)} 
                                            className="w-full p-3 rounded-xl bg-dark-accent text-light-text border border-slate-700 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none transition-all" 
                                            required
                                        >
                                            <option value="" disabled>Pilih Rekening</option>
                                            {accounts.map(acc => <option key={acc.id} value={acc.id}>{acc.name} (Rp {acc.balance.toLocaleString('id-ID')})</option>)}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-sm text-medium-text mb-1">Catatan</label>
                                        <input 
                                            type="text" 
                                            value={notes}
                                            onChange={(e) => setNotes(e.target.value)}
                                            className="w-full p-3 rounded-xl bg-dark-accent text-light-text border border-slate-700 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none transition-all"
                                            placeholder="Keterangan tambahan..."
                                        />
                                    </div>
                                </div>
                                <div className="flex items-center gap-2 pt-2">
                                    <input 
                                        type="checkbox" 
                                        checked={addToFinance} 
                                        onChange={e => setAddToFinance(e.target.checked)} 
                                        className="rounded border-slate-700 bg-dark-accent text-primary focus:ring-primary"
                                        id="addToFinance"
                                    />
                                    <label htmlFor="addToFinance" className="text-sm text-medium-text cursor-pointer">
                                        Tambahkan {type === 'receivable' ? 'pengeluaran piutang' : 'pemasukan hutang'} {personName ? `ke/dari ${personName}` : 'ini'} di finance?
                                    </label>
                                </div>
                                <div className="flex justify-end pt-2">
                                    <button type="submit" className="bg-primary hover:bg-primary-dark text-white px-6 py-2.5 rounded-xl font-bold transition-all shadow-lg shadow-primary/20">
                                        Simpan
                                    </button>
                                </div>
                            </form>
                        </Card>
                    </motion.div>
                )}
            </AnimatePresence>

            <div className="space-y-4">
                {loading ? (
                    <p className="text-center text-medium-text py-8">Memuat data...</p>
                ) : debts.length === 0 ? (
                    <Card className="text-center py-12">
                        <p className="text-medium-text">Belum ada catatan hutang/piutang.</p>
                    </Card>
                ) : (
                    sortedDebts.map(debt => (
                        <Card 
                            key={debt.id} 
                            className={`cursor-pointer hover:bg-slate-800/80 transition-colors p-4 ${selectedDebt?.id === debt.id ? 'border-primary/50' : 'border-slate-700/50'}`}
                            onClick={() => {
                                if (selectedDebt?.id === debt.id) {
                                    setSelectedDebt(null);
                                    setShowPaymentForm(false);
                                    setDebtToDelete(null);
                                } else {
                                    setSelectedDebt(debt);
                                    setShowPaymentForm(false);
                                    setDebtToDelete(null);
                                }
                            }}
                        >
                            <div className="flex justify-between items-start gap-4">
                               <div className="flex-1">
                                  <div className="flex items-center gap-2 mb-1">
                                     <span className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wide border ${debt.type === 'payable' ? 'bg-red-500/10 text-red-400 border-red-500/20' : 'bg-green-500/10 text-green-400 border-green-500/20'}`}>
                                         {debt.type === 'payable' ? 'Hutang' : 'Piutang'}
                                     </span>
                                     <h3 className="font-bold text-light-text text-base">{debt.personName || debt.person_name}</h3>
                                     {debt.status === 'paid' && (
                                         <span className="text-[10px] font-bold px-2 py-0.5 rounded uppercase bg-slate-800 text-slate-300 border border-slate-700">LUNAS</span>
                                     )}
                                  </div>
                                  {debt.notes && <p className="text-sm text-medium-text line-clamp-1">{debt.notes}</p>}
                               </div>

                               <div className="text-right">
                                  <p className="font-bold text-light-text">Rp {debt.remaining_amount.toLocaleString('id-ID')}</p>
                                  {debt.amount !== debt.remaining_amount && (
                                      <p className="text-xs text-medium-text line-through">Rp {debt.amount.toLocaleString('id-ID')}</p>
                                  )}
                               </div>
                            </div>

                            <div className="mt-3">
                                <div className="flex justify-between text-[10px] font-medium text-slate-400 mb-1">
                                    <span>Terbayar: Rp {(debt.amount - debt.remaining_amount).toLocaleString('id-ID')}</span>
                                    <span className="text-light-text">{Math.round(((debt.amount - debt.remaining_amount) / debt.amount) * 100)}%</span>
                                </div>
                                <div className="w-full bg-slate-800 rounded-full h-1.5 border border-slate-700/50 overflow-hidden">
                                    <div 
                                        className={`h-full rounded-full transition-all duration-500 ${debt.type === 'payable' ? 'bg-gradient-to-r from-red-600 to-red-400' : 'bg-gradient-to-r from-green-600 to-green-400'}`} 
                                        style={{ width: `${((debt.amount - debt.remaining_amount) / debt.amount) * 100}%` }}
                                    ></div>
                                </div>
                            </div>

                            <AnimatePresence>
                                {selectedDebt?.id === debt.id && (
                                    <motion.div
                                        initial={{ opacity: 0, height: 0 }}
                                        animate={{ opacity: 1, height: 'auto' }}
                                        exit={{ opacity: 0, height: 0 }}
                                        className="overflow-hidden mt-4 pt-4 border-t border-slate-700/50"
                                        onClick={(e) => e.stopPropagation()}
                                    >
                                        <div className="flex flex-wrap gap-2 mb-4">
                                            {debt.status === 'active' && (
                                                <>
                                                    <button 
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setShowPaymentForm(!showPaymentForm);
                                                            setPaymentAmount('');
                                                            setDebtToDelete(null);
                                                        }}
                                                        className="px-4 py-2 bg-slate-800 text-light-text hover:bg-slate-700 border border-slate-700 rounded-lg font-medium transition-all text-sm shadow-sm"
                                                    >
                                                        Bayar Sebagian
                                                    </button>
                                                    <button 
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setShowPaymentForm(true);
                                                            setPaymentAmount(debt.remaining_amount);
                                                            setDebtToDelete(null);
                                                        }}
                                                        className="px-4 py-2 bg-primary/10 text-primary-light hover:bg-primary/20 border border-primary/20 rounded-lg font-medium transition-all text-sm shadow-sm"
                                                    >
                                                        Tandai Lunas
                                                    </button>
                                                </>
                                            )}
                                            {debtToDelete === debt.id ? (
                                                <div className="flex gap-2 w-full sm:w-auto mt-2 sm:mt-0">
                                                    <button 
                                                        onClick={(e) => { e.stopPropagation(); confirmDelete(); }}
                                                        className="px-4 py-2 bg-red-500/20 text-red-400 hover:bg-red-500/30 border border-red-500/30 rounded-lg font-medium transition-all text-sm shadow-sm flex-1 sm:flex-none"
                                                    >
                                                        Yakin Hapus?
                                                    </button>
                                                    <button 
                                                        onClick={(e) => { e.stopPropagation(); setDebtToDelete(null); }}
                                                        className="px-4 py-2 bg-slate-800 text-light-text hover:bg-slate-700 border border-slate-700 rounded-lg font-medium transition-all text-sm shadow-sm flex-1 sm:flex-none"
                                                    >
                                                        Batal
                                                    </button>
                                                </div>
                                            ) : (
                                                <button 
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        setDebtToDelete(debt.id);
                                                        setShowPaymentForm(false);
                                                    }}
                                                    className="px-4 py-2 bg-red-500/5 text-red-400/80 hover:bg-red-500/10 hover:text-red-400 border border-transparent hover:border-red-500/20 rounded-lg font-medium transition-all text-sm flex items-center justify-center gap-1"
                                                >
                                                    <TrashIcon /> Hapus
                                                </button>
                                            )}
                                        </div>

                                        <AnimatePresence>
                                            {showPaymentForm && (
                                                <motion.div
                                                    initial={{ opacity: 0, height: 0 }}
                                                    animate={{ opacity: 1, height: 'auto' }}
                                                    exit={{ opacity: 0, height: 0 }}
                                                    className="overflow-hidden"
                                                >
                                                    <form onSubmit={handlePartialPayment} onClick={e => e.stopPropagation()} className="flex flex-col gap-3 bg-slate-800/30 p-4 rounded-xl border border-slate-700/30">
                                                        <div className="flex-1 w-full">
                                                            <label className="block text-sm font-medium text-slate-300 mb-1.5">Jumlah Pembayaran (Rp)</label>
                                                            <input 
                                                                type="number" 
                                                                required
                                                                value={paymentAmount}
                                                                onChange={(e) => setPaymentAmount(Number(e.target.value))}
                                                                className="w-full p-2.5 rounded-xl bg-dark-accent text-light-text border border-slate-700 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none transition-all"
                                                                placeholder="0"
                                                                max={debt.remaining_amount}
                                                            />
                                                        </div>
                                                        <div className="flex items-center gap-2">
                                                            <input 
                                                                type="checkbox" 
                                                                checked={paymentAddToFinance} 
                                                                onChange={e => setPaymentAddToFinance(e.target.checked)} 
                                                                className="rounded border-slate-700 bg-dark-accent text-primary focus:ring-primary"
                                                                id={`paymentAddToFinance-${debt.id}`}
                                                            />
                                                            <label htmlFor={`paymentAddToFinance-${debt.id}`} className="text-sm text-medium-text cursor-pointer">
                                                                Tambahkan {debt.type === 'receivable' ? 'pemasukan piutang' : 'pengeluaran hutang'} {debt.person_name} di finance?
                                                            </label>
                                                        </div>
                                                        {paymentAddToFinance && (
                                                            <div className="flex-1 w-full">
                                                                <label className="block text-sm font-medium text-slate-300 mb-1.5">Pilih Rekening</label>
                                                                <select
                                                                    value={paymentWalletAccountId}
                                                                    onChange={e => setPaymentWalletAccountId(e.target.value)}
                                                                    className="w-full p-2.5 rounded-xl bg-dark-accent text-light-text border border-slate-700 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none transition-all"
                                                                    required
                                                                >
                                                                    <option value="" disabled>Pilih Rekening</option>
                                                                    {accounts.map(acc => <option key={acc.id} value={acc.id}>{acc.name} (Rp {acc.balance.toLocaleString('id-ID')})</option>)}
                                                                </select>
                                                            </div>
                                                        )}
                                                        <div className="flex gap-2 w-full sm:justify-end mt-2">
                                                            <button 
                                                                type="button"
                                                                onClick={() => {
                                                                    setShowPaymentForm(false);
                                                                }}
                                                                className="flex-1 sm:flex-none px-5 py-2.5 bg-slate-700 text-light-text hover:bg-slate-600 rounded-xl font-medium transition-all"
                                                            >
                                                                Batal
                                                            </button>
                                                            <button 
                                                                type="submit"
                                                                className="flex-1 sm:flex-none px-5 py-2.5 bg-primary hover:bg-primary-dark text-white rounded-xl font-medium transition-all shadow-lg shadow-primary/20"
                                                            >
                                                                Simpan
                                                            </button>
                                                        </div>
                                                    </form>
                                                </motion.div>
                                            )}
                                        </AnimatePresence>
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </Card>
                    ))
                )}
            </div>
        </div>
    );
};

export default DebtTracker;
