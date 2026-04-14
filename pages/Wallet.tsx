
import React, { useState, useEffect } from 'react';
import { WalletAccount, WalletHistory, WalletTransfer } from '../types';
import Card from '../components/Card';
import { PlusIcon, EditIcon, TrashIcon } from '../components/icons/Icons';
import { AnimatePresence, motion } from 'framer-motion';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { supabase } from '../lib/supabaseClient';
import { getShortDateLabel } from '../lib/dateUtils';

const Wallet: React.FC = () => {
    const [accounts, setAccounts] = useState<WalletAccount[]>([]);
    const [walletHistory, setWalletHistory] = useState<WalletHistory[]>([]);
    const [loading, setLoading] = useState(true);
    const [totalPayable, setTotalPayable] = useState(0);
    const [totalReceivable, setTotalReceivable] = useState(0);

    const [newAccountName, setNewAccountName] = useState('');
    const [newAccountBalance, setNewAccountBalance] = useState('');
    const [editingAccount, setEditingAccount] = useState<WalletAccount | null>(null);
    const [selectedAccount, setSelectedAccount] = useState<WalletAccount | null>(null);

    // State for money transfer
    const [fromAccountId, setFromAccountId] = useState<string>('');
    const [toAccountId, setToAccountId] = useState<string>('');
    const [transferAmount, setTransferAmount] = useState('');
    const [isTransferring, setIsTransferring] = useState(false);
    const [transferHistory, setTransferHistory] = useState<WalletTransfer[]>([]);
    const [chartRange, setChartRange] = useState<'1m' | '1y'>('1m');
    const [showChartMenu, setShowChartMenu] = useState(false);
    const [showAddAccountModal, setShowAddAccountModal] = useState(false);
    const [showArchivedModal, setShowArchivedModal] = useState(false);
    const [archivedAccounts, setArchivedAccounts] = useState<WalletAccount[]>([]);

    useEffect(() => {
        const fetchData = async () => {
            setLoading(true);
            try {
                // 1. Get Current Accounts (Source of Truth)
                const { data: accountsData, error: accountsError } = await supabase.from('wallet_accounts').select('*').or('is_archived.eq.false,is_archived.is.null').order('created_at', { ascending: true });
                
                if (accountsError) throw accountsError;
                
                const currentAccounts = accountsData || [];
                setAccounts(currentAccounts);

                const { data: archivedData } = await supabase.from('wallet_accounts').select('*').eq('is_archived', true).order('created_at', { ascending: true });
                if (archivedData) setArchivedAccounts(archivedData);

                // Fetch Transfers
                const { data: transfersData } = await supabase
                    .from('wallet_transfers')
                    .select('*')
                    .order('created_at', { ascending: false });
                if (transfersData) setTransferHistory(transfersData);

                // Fetch Debts
                const { data: { user } } = await supabase.auth.getUser();
                if (user) {
                    const { data: debtsData } = await supabase
                        .from('debts')
                        .select('type, remaining_amount')
                        .eq('user_id', user.id)
                        .eq('status', 'active');
                    
                    if (debtsData) {
                        const payable = debtsData.filter(d => d.type === 'payable').reduce((sum, d) => sum + d.remaining_amount, 0);
                        const receivable = debtsData.filter(d => d.type === 'receivable').reduce((sum, d) => sum + d.remaining_amount, 0);
                        setTotalPayable(payable);
                        setTotalReceivable(receivable);
                    }
                }

                // Set initial transfer fields
                if (currentAccounts.length > 1) {
                    setFromAccountId(currentAccounts[0].id);
                    setToAccountId(currentAccounts[1].id);
                } else if (currentAccounts.length > 0) {
                    setFromAccountId(currentAccounts[0].id);
                }

                // 2. Calculate History (Backtracking Logic)
                // Calculate total current balance
                const currentTotalBalance = currentAccounts.reduce((sum, acc) => sum + acc.balance, 0);

                // Fetch transactions based on range
                const startDate = new Date();
                if (chartRange === '1m') startDate.setDate(startDate.getDate() - 30);
                else startDate.setFullYear(startDate.getFullYear() - 1);
                
                const dateStr = startDate.toISOString().split('T')[0];

                const [financeRes, businessRes] = await Promise.all([
                    supabase.from('finance_records').select('date, type, amount').gte('date', dateStr),
                    supabase.from('business_records').select('date, type, amount').gte('date', dateStr)
                ]);

                const transactions = [
                    ...(financeRes.data || []), 
                    ...(businessRes.data || [])
                ];

                const calculatedHistory: WalletHistory[] = [];
                let runningBalance = currentTotalBalance;
                const userId = user?.id || 'temp';

                const days = chartRange === '1m' ? 30 : 365;

                // Loop backwards from today
                for (let i = 0; i < days; i++) {
                    const d = new Date();
                    d.setDate(d.getDate() - i);
                    const dateKey = d.toLocaleDateString('en-CA'); // YYYY-MM-DD

                    // Store the balance for this day (End of Day Balance)
                    calculatedHistory.push({
                        user_id: userId,
                        date: dateKey,
                        total_balance: runningBalance
                    });

                    // Find transactions for this specific date
                    const daysTransactions = transactions.filter((t: any) => t.date === dateKey);
                    
                    const daysIncome = daysTransactions
                        .filter((t: any) => t.type === 'income')
                        .reduce((sum: number, t: any) => sum + t.amount, 0);
                    
                    const daysExpense = daysTransactions
                        .filter((t: any) => t.type === 'expense')
                        .reduce((sum: number, t: any) => sum + t.amount, 0);

                    // Calculate Previous Day's Balance
                    runningBalance = runningBalance - daysIncome + daysExpense;
                }

                // Reverse array to show oldest to newest
                setWalletHistory(calculatedHistory.reverse());

            } catch (error) {
                console.error("Error fetching wallet data:", error);
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, [chartRange]);

    const formatCurrency = (value: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(value);

    const handleAddAccount = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newAccountName.trim() || !newAccountBalance) return;
        
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
            alert("Sesi Anda telah berakhir. Silakan login kembali.");
            return;
        }

        const accountToInsert = {
            name: newAccountName.trim(),
            balance: Number(newAccountBalance),
            user_id: user.id,
        };
        const { data: newAccount, error } = await supabase.from('wallet_accounts').insert(accountToInsert).select().single();
        
        if (error) {
            console.error(error);
        } else {
            setAccounts(prev => [...prev, newAccount]);
            setNewAccountName('');
            setNewAccountBalance('');
        }
    };

    const handleUpdateAccount = async () => {
        if (!editingAccount) return;
        const { error } = await supabase.from('wallet_accounts').update({ name: editingAccount.name }).eq('id', editingAccount.id);
        if (error) console.error(error);
        else {
            setAccounts(prev => prev.map(acc => acc.id === editingAccount.id ? editingAccount : acc));
            setEditingAccount(null);
        }
    };

    const handleDeleteAccount = async (id: string) => {
        const { data } = await supabase.from('finance_records').select('id').eq('wallet_account_id', id).limit(1);
        if (data && data.length > 0) {
            alert('Tidak dapat menghapus rekening yang sudah memiliki transaksi.');
            return;
        }

        const { error } = await supabase.from('wallet_accounts').delete().eq('id', id);
        if (error) console.error(error);
        else setAccounts(prev => prev.filter(acc => acc.id !== id));
    };

    const handleArchiveAccount = async (id: string) => {
        const { error } = await supabase.from('wallet_accounts').update({ is_archived: true }).eq('id', id);
        if (error) {
            console.error(error);
        } else {
            const archivedAcc = accounts.find(a => a.id === id);
            if (archivedAcc) {
                setArchivedAccounts(prev => [...prev, { ...archivedAcc, is_archived: true }]);
            }
            setAccounts(prev => prev.filter(acc => acc.id !== id));
        }
        setSelectedAccount(null);
    };

    const handleUnarchiveAccount = async (id: string) => {
        const { error } = await supabase.from('wallet_accounts').update({ is_archived: false }).eq('id', id);
        if (error) {
            console.error(error);
        } else {
            const unarchivedAcc = archivedAccounts.find(a => a.id === id);
            if (unarchivedAcc) {
                setAccounts(prev => [...prev, { ...unarchivedAcc, is_archived: false }]);
            }
            setArchivedAccounts(prev => prev.filter(acc => acc.id !== id));
        }
    };

    const handleTransfer = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsTransferring(true);
        const amount = Number(transferAmount);
        const fromAccount = accounts.find(acc => acc.id === fromAccountId);

        if (!fromAccount || !toAccountId || !amount || amount <= 0 || fromAccountId === toAccountId) {
            alert("Data transfer tidak valid.");
            setIsTransferring(false);
            return;
        }
        if (amount > fromAccount.balance) {
            alert("Saldo tidak mencukupi untuk melakukan transfer.");
            setIsTransferring(false);
            return;
        }

        const { error } = await supabase.rpc('transfer_balance', {
            amount_to_transfer: amount,
            from_id: fromAccountId,
            to_id: toAccountId,
        });

        if (error) {
            console.error("Error during transfer:", error);
            alert(`Gagal melakukan transfer: ${error.message}`);
        } else {
            // Insert transfer record
            const { data: { user } } = await supabase.auth.getUser();
            if (user) {
                await supabase.from('wallet_transfers').insert({
                    user_id: user.id,
                    from_account_id: fromAccountId,
                    to_account_id: toAccountId,
                    amount: amount
                });
            }

            setAccounts(prevAccounts => 
                prevAccounts.map(acc => {
                    if (acc.id === fromAccountId) return { ...acc, balance: acc.balance - amount };
                    if (acc.id === toAccountId) return { ...acc, balance: acc.balance + amount };
                    return acc;
                })
            );
            
            // Refresh transfers
            const { data: transfersData } = await supabase
                .from('wallet_transfers')
                .select('*')
                .order('created_at', { ascending: false });
            if (transfersData) setTransferHistory(transfersData);
            
            alert("Transfer berhasil!");
            setTransferAmount('');
        }
        setIsTransferring(false);
    };


    const totalRekening = accounts.reduce((sum, acc) => sum + acc.balance, 0);
    const totalAssets = totalRekening + totalReceivable - totalPayable;
    const fromAccountBalance = accounts.find(acc => acc.id === fromAccountId)?.balance ?? 0;
    const isTransferDisabled = !fromAccountId || !toAccountId || !transferAmount || Number(transferAmount) <= 0 || Number(transferAmount) > fromAccountBalance || isTransferring;


    const chartData = walletHistory.map(h => ({
        name: getShortDateLabel(h.date),
        Saldo: h.total_balance,
    }));

    if (loading) return <p>Loading wallet data...</p>;

    return (
        <div className="space-y-6">
            <h1 className="text-3xl font-bold text-light-text">Wallet & Rekening</h1>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <Card className="text-center">
                    <p className="text-sm text-medium-text">Saldo Rekening</p>
                    <p className="text-xl font-bold text-light-text">
                        {formatCurrency(totalRekening)}
                    </p>
                </Card>
                <Card className="text-center bg-green-500/10 border-green-500/20">
                    <p className="text-sm text-green-400">Total Piutang</p>
                    <p className="text-xl font-bold text-green-400">
                        +{formatCurrency(totalReceivable)}
                    </p>
                </Card>
                <Card className="text-center bg-red-500/10 border-red-500/20">
                    <p className="text-sm text-red-400">Total Hutang</p>
                    <p className="text-xl font-bold text-red-400">
                        -{formatCurrency(totalPayable)}
                    </p>
                </Card>
                <Card className="text-center bg-primary/10 border-primary/20">
                    <p className="text-sm text-primary-light font-medium">Murni Asset</p>
                    <p className="text-2xl font-bold text-primary-light">
                        {formatCurrency(totalAssets)}
                    </p>
                </Card>
            </div>

            <Card>
                <div className="flex justify-between items-center mb-4">
                    <h2 className="font-bold text-lg text-light-text">Tren Saldo ({chartRange === '1m' ? '1 Bulan' : '1 Tahun'} Terakhir)</h2>
                    <div className="relative">
                        <button onClick={() => setShowChartMenu(!showChartMenu)} className="p-2 text-medium-text hover:text-light-text">
                            <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path d="M10 6a2 2 0 110-4 2 2 0 010 4zM10 12a2 2 0 110-4 2 2 0 010 4zM10 18a2 2 0 110-4 2 2 0 010 4z" /></svg>
                        </button>
                        {showChartMenu && (
                            <div className="absolute right-0 mt-2 w-32 bg-dark-card border border-slate-700 rounded-lg shadow-xl z-20">
                                <button onClick={() => { setChartRange('1m'); setShowChartMenu(false); }} className="block w-full text-left px-4 py-2 text-sm hover:bg-slate-700">1 bulan</button>
                                <button onClick={() => { setChartRange('1y'); setShowChartMenu(false); }} className="block w-full text-left px-4 py-2 text-sm hover:bg-slate-700">1 tahun</button>
                            </div>
                        )}
                    </div>
                </div>
                <div style={{ width: '100%', height: 300 }}>
                    <ResponsiveContainer>
                        <LineChart data={chartData} margin={{ top: 5, right: 20, left: -10, bottom: 5 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                            <XAxis dataKey="name" stroke="#94a3b8" tick={{fill: '#94a3b8'}} />
                            <YAxis stroke="#94a3b8" tickFormatter={(value) => `${Number(value) / 1000000}jt`} tick={{fill: '#94a3b8'}} />
                            <Tooltip 
                                contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: '8px' }} 
                                formatter={(value: number) => [formatCurrency(value), 'Saldo']}
                                labelStyle={{ color: '#e2e8f0' }}
                            />
                            <Legend />
                            <Line type="monotone" dataKey="Saldo" stroke="#8b5cf6" strokeWidth={3} dot={false} activeDot={{ r: 6, fill: '#fff' }} />
                        </LineChart>
                    </ResponsiveContainer>
                </div>
            </Card>
            
            <Card>
                <div className="flex justify-between items-center mb-4">
                    <h2 className="text-lg font-semibold text-light-text">Daftar Rekening</h2>
                    <div className="flex gap-2">
                        <button onClick={() => setShowArchivedModal(true)} className="p-2 text-medium-text hover:text-light-text" title="Lihat Rekening Diarsipkan">
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" /></svg>
                        </button>
                        <button onClick={() => setShowAddAccountModal(true)} className="p-2 text-primary-light hover:text-primary">
                            <PlusIcon />
                        </button>
                    </div>
                </div>
                <ul className="space-y-3">
                    <AnimatePresence>
                        {accounts.map((acc) => (
                            <motion.li
                                key={acc.id}
                                layout
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, x: -20 }}
                                className="flex items-center justify-between p-3 rounded-lg bg-slate-700/50 cursor-pointer hover:bg-slate-700"
                                onClick={() => setSelectedAccount(acc)}
                            >
                                <div className="flex-1">
                                    <p className="font-semibold text-light-text">{acc.name}</p>
                                    <p className="text-medium-text">{formatCurrency(acc.balance)}</p>
                                </div>
                            </motion.li>
                        ))}
                    </AnimatePresence>
                </ul>
            </Card>

            {selectedAccount && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <Card className="w-full max-w-sm">
                        <h2 className="text-lg font-semibold mb-4 text-light-text">Pilihan untuk {selectedAccount.name}</h2>
                        <div className="space-y-2">
                            <button onClick={() => { setEditingAccount(selectedAccount); setSelectedAccount(null); }} className="w-full text-left p-2 hover:bg-slate-700 rounded">Edit</button>
                            <button onClick={() => { handleArchiveAccount(selectedAccount.id); }} className="w-full text-left p-2 hover:bg-slate-700 text-yellow-400">Arsipkan</button>
                            <button onClick={() => { handleDeleteAccount(selectedAccount.id); setSelectedAccount(null); }} className="w-full text-left p-2 hover:bg-slate-700 text-red-400">Hapus</button>
                            <button onClick={() => setSelectedAccount(null)} className="w-full text-left p-2 hover:bg-slate-700 text-medium-text">Batal</button>
                        </div>
                    </Card>
                </div>
            )}

            {editingAccount && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <Card className="w-full max-w-md">
                        <h2 className="text-lg font-semibold mb-4 text-light-text">Edit Rekening</h2>
                        <form onSubmit={(e) => { e.preventDefault(); handleUpdateAccount(); }} className="space-y-4">
                            <input 
                                type="text"
                                value={editingAccount.name}
                                onChange={(e) => setEditingAccount({...editingAccount, name: e.target.value})}
                                className="w-full p-2 rounded bg-dark-accent focus:outline-none focus:ring-2 focus:ring-primary text-light-text"
                            />
                            <div className="flex justify-end gap-2">
                                <button type="button" onClick={() => setEditingAccount(null)} className="p-2 text-medium-text hover:text-light-text">Batal</button>
                                <button type="submit" className="p-2 bg-primary rounded hover:bg-primary-dark transition-colors font-bold text-white">Simpan</button>
                            </div>
                        </form>
                    </Card>
                </div>
            )}

            {showAddAccountModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <Card className="w-full max-w-md">
                        <h2 className="text-lg font-semibold mb-4 text-light-text">Tambah Rekening Baru</h2>
                        <form onSubmit={(e) => { handleAddAccount(e); setShowAddAccountModal(false); }} className="space-y-4">
                            <input
                                type="text"
                                value={newAccountName}
                                onChange={(e) => setNewAccountName(e.target.value)}
                                placeholder="Nama Rekening (e.g., BCA, Tunai)"
                                className="w-full p-2 rounded bg-dark-accent focus:outline-none focus:ring-2 focus:ring-primary text-light-text"
                            />
                            <input
                                type="number"
                                value={newAccountBalance}
                                onChange={(e) => setNewAccountBalance(e.target.value)}
                                placeholder="Saldo Awal (Rp)"
                                className="w-full p-2 rounded bg-dark-accent focus:outline-none focus:ring-2 focus:ring-primary text-light-text"
                            />
                            <div className="flex justify-end gap-2">
                                <button type="button" onClick={() => setShowAddAccountModal(false)} className="p-2 text-medium-text hover:text-light-text">Batal</button>
                                <button type="submit" className="p-2 bg-primary rounded hover:bg-primary-dark transition-colors font-bold text-white">Tambah</button>
                            </div>
                        </form>
                    </Card>
                </div>
            )}

            {showArchivedModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <Card className="w-full max-w-md">
                        <div className="flex justify-between items-center mb-4">
                            <h2 className="text-lg font-semibold text-light-text">Rekening Diarsipkan</h2>
                            <button onClick={() => setShowArchivedModal(false)} className="text-medium-text hover:text-light-text">
                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                            </button>
                        </div>
                        {archivedAccounts.length === 0 ? (
                            <p className="text-medium-text text-center py-4">Tidak ada rekening yang diarsipkan.</p>
                        ) : (
                            <ul className="space-y-3 max-h-60 overflow-y-auto pr-2">
                                {archivedAccounts.map((acc) => (
                                    <li key={acc.id} className="flex items-center justify-between p-3 rounded-lg bg-slate-700/50">
                                        <div>
                                            <p className="font-semibold text-light-text">{acc.name}</p>
                                            <p className="text-medium-text">{formatCurrency(acc.balance)}</p>
                                        </div>
                                        <button 
                                            onClick={() => handleUnarchiveAccount(acc.id)}
                                            className="px-3 py-1 text-sm bg-primary/20 text-primary-light rounded hover:bg-primary/30 transition-colors"
                                        >
                                            Aktifkan
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Card>
                </div>
            )}

            {accounts.length > 1 && (
                <Card>
                    <h2 className="text-lg font-semibold mb-4 text-light-text">Pindahkan Uang</h2>
                    <form onSubmit={handleTransfer} className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label htmlFor="fromAccount" className="block text-sm font-medium text-medium-text mb-1">Dari Rekening</label>
                                <select id="fromAccount" value={fromAccountId} onChange={e => setFromAccountId(e.target.value)} className="w-full p-2 rounded bg-dark-accent focus:outline-none focus:ring-2 focus:ring-primary text-light-text">
                                    {accounts.map(acc => <option key={acc.id} value={acc.id}>{acc.name} ({formatCurrency(acc.balance)})</option>)}
                                </select>
                            </div>
                            <div>
                                <label htmlFor="toAccount" className="block text-sm font-medium text-medium-text mb-1">Ke Rekening</label>
                                <select id="toAccount" value={toAccountId} onChange={e => setToAccountId(e.target.value)} className="w-full p-2 rounded bg-dark-accent focus:outline-none focus:ring-2 focus:ring-primary text-light-text">
                                    {accounts.filter(acc => acc.id !== fromAccountId).map(acc => <option key={acc.id} value={acc.id}>{acc.name}</option>)}
                                </select>
                            </div>
                        </div>
                        <div>
                            <label htmlFor="transferAmount" className="block text-sm font-medium text-medium-text mb-1">Jumlah</label>
                            <input
                                id="transferAmount"
                                type="number"
                                value={transferAmount}
                                onChange={e => setTransferAmount(e.target.value)}
                                placeholder="Jumlah (Rp)"
                                className="w-full p-2 rounded bg-dark-accent focus:outline-none focus:ring-2 focus:ring-primary text-light-text"
                            />
                        </div>
                        <button type="submit" disabled={isTransferDisabled} className="w-full p-3 bg-primary hover:bg-primary-dark rounded-lg font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-white">
                            {isTransferring ? 'Memindahkan...' : 'Pindahkan'}
                        </button>
                    </form>
                </Card>
            )}

            <Card>
                <h2 className="text-lg font-semibold mb-4 text-light-text">Riwayat Pemindahan Uang</h2>
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm text-medium-text">
                        <thead>
                            <tr className="border-b border-slate-700">
                                <th className="p-2">Tanggal</th>
                                <th className="p-2">Dari</th>
                                <th className="p-2">Ke</th>
                                <th className="p-2 text-right">Jumlah</th>
                            </tr>
                        </thead>
                        <tbody>
                            {transferHistory.map(t => {
                                const fromAcc = accounts.find(a => a.id === t.from_account_id);
                                const toAcc = accounts.find(a => a.id === t.to_account_id);
                                return (
                                    <tr key={t.id} className="border-b border-slate-700/50">
                                        <td className="p-2">{new Date(t.created_at).toLocaleDateString()}</td>
                                        <td className="p-2 text-light-text">{fromAcc?.name || 'Unknown'}</td>
                                        <td className="p-2 text-light-text">{toAcc?.name || 'Unknown'}</td>
                                        <td className="p-2 text-right text-primary-light font-medium">{formatCurrency(t.amount)}</td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                    {transferHistory.length === 0 && <p className="text-center p-4">Belum ada riwayat transfer.</p>}
                </div>
            </Card>
        </div>
    );
};

export default Wallet;
