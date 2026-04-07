
import React, { useState, useEffect } from 'react';
import { WalletAccount, WalletHistory } from '../types';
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

    // State for money transfer
    const [fromAccountId, setFromAccountId] = useState<string>('');
    const [toAccountId, setToAccountId] = useState<string>('');
    const [transferAmount, setTransferAmount] = useState('');
    const [isTransferring, setIsTransferring] = useState(false);

    useEffect(() => {
        const fetchData = async () => {
            setLoading(true);
            try {
                // 1. Get Current Accounts (Source of Truth)
                const { data: accountsData, error: accountsError } = await supabase.from('wallet_accounts').select('*').order('created_at', { ascending: true });
                
                if (accountsError) throw accountsError;
                
                const currentAccounts = accountsData || [];
                setAccounts(currentAccounts);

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

                // Fetch transactions from last 30 days
                const thirtyDaysAgo = new Date();
                thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
                const dateStr = thirtyDaysAgo.toISOString().split('T')[0];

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

                // Loop backwards from today to 30 days ago
                for (let i = 0; i < 30; i++) {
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
                    // Logic: Balance Yesterday = Balance Today - Income Today + Expense Today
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
    }, []);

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

    const handleUpdateAccount = async () => {
        if (!editingAccount || !editingAccount.name.trim()) return;
        const { name, balance } = editingAccount;
        const { error } = await supabase.from('wallet_accounts').update({ name, balance }).eq('id', editingAccount.id);
        
        if (error) console.error(error);
        else setAccounts(prev => prev.map(acc => acc.id === editingAccount.id ? editingAccount : acc));
        
        setEditingAccount(null);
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
            setAccounts(prevAccounts => 
                prevAccounts.map(acc => {
                    if (acc.id === fromAccountId) return { ...acc, balance: acc.balance - amount };
                    if (acc.id === toAccountId) return { ...acc, balance: acc.balance + amount };
                    return acc;
                })
            );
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
                <h2 className="font-bold text-lg mb-4 text-light-text">Tren Saldo (30 Hari Terakhir)</h2>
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
                <h2 className="text-lg font-semibold mb-4 text-light-text">Tambah Rekening Baru</h2>
                <form onSubmit={handleAddAccount} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                        type="text"
                        value={newAccountName}
                        onChange={(e) => setNewAccountName(e.target.value)}
                        placeholder="Nama Rekening (e.g., BCA, Tunai)"
                        className="sm:col-span-1 p-2 rounded bg-dark-accent focus:outline-none focus:ring-2 focus:ring-primary text-light-text"
                    />
                    <input
                        type="number"
                        value={newAccountBalance}
                        onChange={(e) => setNewAccountBalance(e.target.value)}
                        placeholder="Saldo Awal (Rp)"
                        className="sm:col-span-1 p-2 rounded bg-dark-accent focus:outline-none focus:ring-2 focus:ring-primary text-light-text"
                    />
                    <button type="submit" className="sm:col-span-1 p-2 bg-primary rounded hover:bg-primary-dark transition-colors flex justify-center items-center gap-2 font-bold text-white">
                        <PlusIcon /> Tambah
                    </button>
                </form>
            </Card>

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
                <h2 className="text-lg font-semibold mb-4 text-light-text">Daftar Rekening</h2>
                <ul className="space-y-3">
                    <AnimatePresence>
                        {accounts.map((acc) => (
                            <motion.li
                                key={acc.id}
                                layout
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, x: -20 }}
                                className="flex items-center justify-between p-3 rounded-lg bg-slate-700/50"
                            >
                                {editingAccount?.id === acc.id ? (
                                    <>
                                        <input 
                                            type="text"
                                            value={editingAccount.name}
                                            onChange={(e) => setEditingAccount({...editingAccount, name: e.target.value})}
                                            className="mx-3 flex-1 bg-slate-600 p-1 rounded text-light-text"
                                            autoFocus
                                        />
                                        <div className="flex items-center gap-2">
                                            <button onClick={handleUpdateAccount} className="text-green-400">Save</button>
                                            <button onClick={() => setEditingAccount(null)} className="text-red-400">Cancel</button>
                                        </div>
                                    </>
                                ) : (
                                    <>
                                        <div className="flex-1">
                                            <p className="font-semibold text-light-text">{acc.name}</p>
                                            <p className="text-medium-text">{formatCurrency(acc.balance)}</p>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <button onClick={() => setEditingAccount(acc)} className="text-medium-text hover:text-primary-light"><EditIcon /></button>
                                            <button onClick={() => handleDeleteAccount(acc.id)} className="text-medium-text hover:text-red-500"><TrashIcon /></button>
                                        </div>
                                    </>
                                )}
                            </motion.li>
                        ))}
                    </AnimatePresence>
                </ul>
            </Card>
        </div>
    );
};

export default Wallet;
