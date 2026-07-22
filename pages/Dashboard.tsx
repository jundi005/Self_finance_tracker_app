
import React, { useState, useEffect } from 'react';
import Card from '../components/Card';
import { Page, FinanceCategoryWithBudget, DailyTask, WeeklyTask, MonthlyTask, FinanceRecord, BusinessRecord, Todo } from '../types';
import { motion, AnimatePresence } from 'framer-motion';
import ProgressBar from '../components/ProgressBar';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend, LineChart, Line, CartesianGrid } from 'recharts';
import { supabase } from '../lib/supabaseClient';
import { DEFAULT_DAILY_TASKS, DEFAULT_WEEKLY_TASKS, DEFAULT_MONTHLY_TASKS } from '../constants';
import { getShortDateLabel, getCurrentMonthName, getHijriDate, getFormattedDate, isSameMonth } from '../lib/dateUtils';
import { useToast } from '../contexts/ToastContext';

const getWeekNumber = (d: Date) => {
    d = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
    return weekNo;
};

const QUOTES = [
    "Maka sesungguhnya bersama kesulitan ada kemudahan. (QS. Al-Insyirah: 5)",
    "Barangsiapa bersungguh-sungguh, maka dia akan mendapatkan kesuksesan. (Man Jadda Wajada)",
    "Waktu itu seperti pedang. Jika kau tidak memotongnya, ia akan memotongmu.",
    "Sebaik-baik manusia adalah yang paling bermanfaat bagi orang lain.",
    "Jangan menunda pekerjaanmu hingga besok, apa yang bisa kau kerjakan hari ini.",
    "Fokuslah pada prosesnya, bukan hanya pada hasilnya.",
    "Sedekah tidak akan mengurangi harta. (HR. Muslim)"
];

const Dashboard: React.FC<{ setActivePage: (page: Page) => void }> = ({ setActivePage }) => {
    const [loading, setLoading] = useState(true);
    const [userName, setUserName] = useState('');
    const [quote, setQuote] = useState('');
    const [upcomingTodos, setUpcomingTodos] = useState<Todo[]>([]);
    const [recentTransactions, setRecentTransactions] = useState<(FinanceRecord | BusinessRecord)[]>([]);
    const [isFabOpen, setIsFabOpen] = useState(false);
    
    const [todaysSchedules, setTodaysSchedules] = useState<any[]>([]);
    
    // State for Quick Action Dialogs
    const [isFinanceDialogOpen, setIsFinanceDialogOpen] = useState(false);
    const [financeDialogType, setFinanceDialogType] = useState<'income' | 'expense'>('income');
    const [isTodoDialogOpen, setIsTodoDialogOpen] = useState(false);
    const { addToast } = useToast();
    
    // State for Finance Dialog
    const [financeAmount, setFinanceAmount] = useState('');
    const [financeCategory, setFinanceCategory] = useState('');
    const [financeNotes, setFinanceNotes] = useState('');
    const [financeWalletId, setFinanceWalletId] = useState('');
    const [financeCategories, setFinanceCategories] = useState<{id: string, name: string, budget: number}[]>([]);
    const [financeAccounts, setFinanceAccounts] = useState<{id: string, name: string, balance: number}[]>([]);

    // State for Todo Dialog
    const [todoText, setTodoText] = useState('');
    const [todoDueDate, setTodoDueDate] = useState('');
    const [todoReminder, setTodoReminder] = useState('');
    
    const [stats, setStats] = useState({
        dailyCompleted: 0,
        totalDailyTasks: DEFAULT_DAILY_TASKS.length,
        dailyProgress: 0,
        weeklyProgress: 0,
        monthlyProgress: 0,
        todoProgress: 0,
        scheduleProgress: 0,
        completedSchedules: 0,
        totalSchedules: 0,
        budgetRemaining: 0,
        profitThisMonth: 0,
        financeCategoryData: [] as { name: string, value: number }[],
        businessProfitData: [] as { name: string, profit: number }[],
        dailyHistoryData: [] as { name: string, progress: number }[],
        budgetVsSpendingData: [] as { name: string, spending: number, budget: number }[],
    });

    const isSameMonth = (dateString: string, calendarType: 'gregorian' | 'islamic-umalqura') => {
        let date = new Date(dateString);
        if (typeof dateString === 'string' && dateString.length === 10 && dateString.indexOf('-') === 4) {
            const parts = dateString.split('-');
            date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        }
        const now = new Date();
        if (calendarType === 'islamic-umalqura') {
            const dateHijri = getHijriDate(date);
            const nowHijri = getHijriDate(now);
            return dateHijri.monthIdx === nowHijri.monthIdx && dateHijri.year === nowHijri.year;
        }
        return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
    };

    useEffect(() => {
        const fetchData = async () => {
            setLoading(true);
            const now = new Date();
            const today = now.toLocaleDateString('en-CA');
            const currentWeek = getWeekNumber(now);
            const currentMonth = now.getMonth();
            const currentYear = now.getFullYear();
            const pref = localStorage.getItem('date_preference') || 'gregorian';
            const calendarType = pref === 'hijri' ? 'islamic-umalqura' : 'gregorian';

            const thirtyDaysAgoDate = new Date();
            thirtyDaysAgoDate.setDate(thirtyDaysAgoDate.getDate() - 45);
            const thirtyDaysAgoStr = thirtyDaysAgoDate.toLocaleDateString('en-CA');

            try {
                const { data: { user } } = await supabase.auth.getUser();
                if (user) {
                    setUserName(user.user_metadata?.full_name?.split(' ')[0] || 'User');
                }
                
                // Set random quote based on day of year
                const dayOfYear = Math.floor((now.getTime() - new Date(now.getFullYear(), 0, 0).getTime()) / 1000 / 60 / 60 / 24);
                setQuote(QUOTES[dayOfYear % QUOTES.length]);

                const [
                    dailyTasksRes, weeklyTasksRes, monthlyTasksRes, todosRes,
                    dailyHistoryRes, financeRecordsRes, businessRecordsRes, financeCategoriesRes, accountsRes,
                    weeklySchedulesRes, dailyScheduleLogsRes, timeBlocksRes
                ] = await Promise.all([
                    supabase.from('daily_tasks').select('*').eq('date', today),
                    supabase.from('weekly_tasks').select('*').eq('week_number', currentWeek).eq('year', currentYear),
                    supabase.from('monthly_tasks').select('*').eq('month', currentMonth).eq('year', currentYear),
                    supabase.from('todos').select('*'),
                    supabase.from('daily_tasks').select('*').gte('date', thirtyDaysAgoStr).order('date', { ascending: true }),
                    supabase.from('finance_records').select('*').gte('date', thirtyDaysAgoStr),
                    supabase.from('business_records').select('*'),
                    supabase.from('finance_categories').select('*'),
                    supabase.from('wallet_accounts').select('*').or('is_archived.eq.false,is_archived.is.null'),
                    supabase.from('weekly_schedules').select('*'),
                    supabase.from('daily_schedule_logs').select('*').gte('date', thirtyDaysAgoStr),
                    supabase.from('schedule_time_blocks').select('*')
                ]);

                // Check for errors in any of the responses
                const results = [dailyTasksRes, weeklyTasksRes, monthlyTasksRes, todosRes, dailyHistoryRes, financeRecordsRes, businessRecordsRes, financeCategoriesRes, accountsRes, weeklySchedulesRes, dailyScheduleLogsRes];
                const firstError = results.find(r => r.error)?.error;
                if (firstError) throw firstError;

                const dailyTasks: DailyTask[] = dailyTasksRes.data || [];
                const dailyCompleted = dailyTasks.filter(t => t.is_checked).length;
                const totalDailyTasks = dailyTasks.length || DEFAULT_DAILY_TASKS.length;
                const dailyProgress = totalDailyTasks > 0 ? (dailyCompleted / totalDailyTasks) * 100 : 0;
                
                const weeklyTasks: WeeklyTask[] = weeklyTasksRes.data || [];
                const weeklyCompleted = weeklyTasks.filter(t => t.is_checked).length;
                const totalWeeklyTasks = weeklyTasks.length || DEFAULT_WEEKLY_TASKS.length;
                const weeklyProgress = totalWeeklyTasks > 0 ? (weeklyCompleted / totalWeeklyTasks) * 100 : 0;

                const monthlyTasks: MonthlyTask[] = monthlyTasksRes.data || [];
                const monthlyCompleted = monthlyTasks.filter(t => t.is_checked).length;
                const totalMonthlyTasks = monthlyTasks.length || DEFAULT_MONTHLY_TASKS.length;
                const monthlyProgress = totalMonthlyTasks > 0 ? (monthlyCompleted / totalMonthlyTasks) * 100 : 0;
                
                const todos: Todo[] = todosRes.data || [];
                const todoProgress = todos.length > 0 ? (todos.filter(t => t.is_completed).length / todos.length) * 100 : 0;
                
                // Upcoming Deadlines (Todos)
                const upcoming = todos
                    .filter(t => !t.is_completed && t.due_date)
                    .sort((a, b) => new Date(a.due_date!).getTime() - new Date(b.due_date!).getTime())
                    .slice(0, 4);
                setUpcomingTodos(upcoming);

                const weeklySchedules: any[] = weeklySchedulesRes.data || [];
                const dailyScheduleLogs: any[] = dailyScheduleLogsRes.data || [];
                
                const todayDayOfWeek = now.getDay();
                const todaySchedules = weeklySchedules.filter(s => s.day_of_week === todayDayOfWeek);
                const todayLogs = dailyScheduleLogs.filter(l => l.date === today);
                const completedSchedules = todayLogs.filter(l => l.is_completed).length;
                const totalSchedules = todaySchedules.length;
                const scheduleProgress = totalSchedules > 0 ? (completedSchedules / totalSchedules) * 100 : 0;

                const timeBlocks = timeBlocksRes?.data || [];
                
                const formattedTodaysSchedules = todaySchedules.map(sched => {
                    const block = timeBlocks.find(b => b.id === sched.time_block_id);
                    const log = todayLogs.find(l => l.schedule_id === sched.id);
                    return {
                        id: sched.id,
                        activity_name: sched.activity_name,
                        block_name: block ? block.block_name : 'Unknown Block',
                        notification_time: block ? block.notification_time : null,
                        order_index: block ? block.order_index : 0,
                        is_completed: log ? log.is_completed : false
                    };
                }).sort((a, b) => a.order_index - b.order_index);
                
                setTodaysSchedules(formattedTodaysSchedules);

                const dailyHistoryData = [];
                for (let i = 29; i >= 0; i--) {
                    const d = new Date();
                    d.setDate(d.getDate() - i);
                    const dateStr = d.toLocaleDateString('en-CA');
                    const dayOfWeek = d.getDay();
                    
                    const daySchedules = weeklySchedules.filter(s => s.day_of_week === dayOfWeek);
                    const logsForDay = dailyScheduleLogs.filter(l => l.date === dateStr);
                    const progress = daySchedules.length > 0 ? (logsForDay.filter(l => l.is_completed).length / daySchedules.length) * 100 : 0;
                    
                    dailyHistoryData.push({ name: getShortDateLabel(d), progress: Math.round(progress) });
                }

                const financeCategories: FinanceCategoryWithBudget[] = financeCategoriesRes.data || [];
                setFinanceCategories(financeCategories);

                // Fetch monthly budgets
                let monthlyBudgetsMap: Record<string, number> = {};
                try {
                    const now = new Date();
                    let currentMonthQuery = currentMonth + 1;
                    let currentYearQuery = currentYear;
                    
                    if (calendarType === 'islamic-umalqura') {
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
                        .eq('calendar_type', calendarType === 'islamic-umalqura' ? 'hijri' : 'gregorian');
                    
                    if (!mbError && mbData) {
                        mbData.forEach(b => {
                            monthlyBudgetsMap[b.category_id] = b.amount;
                        });
                    }
                } catch (e) {
                    console.error("Error fetching monthly budgets", e);
                }

                // Update financeCategories with monthly budgets if available
                const categoriesWithMonthlyBudget = financeCategories.map(cat => ({
                    ...cat,
                    budget: monthlyBudgetsMap[cat.id] !== undefined ? monthlyBudgetsMap[cat.id] : 0
                }));

                setFinanceCategories(categoriesWithMonthlyBudget);

                if (accountsRes.data && accountsRes.data.length > 0) {
                    setFinanceAccounts(accountsRes.data);
                    setFinanceWalletId(accountsRes.data[0].id);
                }
                const financeRecords: FinanceRecord[] = financeRecordsRes.data || [];
                const businessRecords: BusinessRecord[] = businessRecordsRes.data || [];
                const thisMonthFinanceRecords = financeRecords.filter(r => isSameMonth(r.date, calendarType));
                const thisMonthBusinessRecords = businessRecords.filter(r => isSameMonth(r.date, calendarType));

                const totalBudget = categoriesWithMonthlyBudget.reduce((sum, c) => sum + c.budget, 0);
                const spending = thisMonthFinanceRecords.filter(r => r.type === 'expense' && !r.notes?.includes('#unbudgeted')).reduce((sum, r) => sum + r.amount, 0);
                const budgetRemaining = totalBudget - spending;

                const bIncome = thisMonthBusinessRecords.filter(r => r.type === 'income').reduce((s, r) => s + r.amount, 0);
                const bExpense = thisMonthBusinessRecords.filter(r => r.type === 'expense').reduce((s, r) => s + r.amount, 0);
                const profitThisMonth = bIncome - bExpense;

                const monitoredCategories = categoriesWithMonthlyBudget.filter(cat => {
                    const spent = thisMonthFinanceRecords.filter(r => r.type === 'expense' && r.category === cat.name && !r.notes?.includes('#unbudgeted')).reduce((s, r) => s + r.amount, 0);
                    return cat.budget > 0 || spent > 0;
                });

                const financeCategoryData = monitoredCategories.map(cat => ({
                    name: cat.name,
                    value: thisMonthFinanceRecords.filter(r => r.type === 'expense' && r.category === cat.name).reduce((s, r) => s + r.amount, 0)
                }));

                const budgetVsSpendingData = monitoredCategories.map(cat => ({
                    name: cat.name,
                    spending: thisMonthFinanceRecords.filter(r => r.type === 'expense' && r.category === cat.name && !r.notes?.includes('#unbudgeted')).reduce((s, r) => s + r.amount, 0),
                    budget: cat.budget
                }));

                const uniqueBusinessNames = [...new Set(thisMonthBusinessRecords.map(r => r.business_name))];
                const businessProfitData = uniqueBusinessNames.map(name => {
                    const inc = thisMonthBusinessRecords.filter(r => r.business_name === name && r.type === 'income').reduce((s, r) => s + r.amount, 0);
                    const exp = thisMonthBusinessRecords.filter(r => r.business_name === name && r.type === 'expense').reduce((s, r) => s + r.amount, 0);
                    return { name, profit: inc - exp };
                });

                // Recent Transactions
                const allRecent = [...financeRecords, ...businessRecords]
                    .sort((a, b) => new Date(b.created_at || b.date).getTime() - new Date(a.created_at || a.date).getTime())
                    .slice(0, 4);
                setRecentTransactions(allRecent);

                setStats({
                    dailyCompleted, totalDailyTasks, dailyProgress, weeklyProgress, monthlyProgress, todoProgress, scheduleProgress,
                    completedSchedules, totalSchedules,
                    budgetRemaining, profitThisMonth, financeCategoryData, businessProfitData, dailyHistoryData, budgetVsSpendingData
                });
            } catch (error) { console.error(error); } finally { setLoading(false); }
        };
        fetchData();
    }, []);

    const formatCurrency = (amount: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(amount);
    const COLORS = ['#8b5cf6', '#a78bfa', '#c4b5fd', '#6d28d9', '#ddd6fe'];
    const currentMonthLabel = getCurrentMonthName();
    const axisColor = '#94a3b8';
    const gridColor = '#1e293b';

    const hour = new Date().getHours();
    const greetingTime = hour < 12 ? 'Pagi' : hour < 15 ? 'Siang' : hour < 18 ? 'Sore' : 'Malam';
    const todayFormatted = getFormattedDate(new Date(), 'full');

    const handleFinanceSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!financeAmount || Number(financeAmount) <= 0 || !financeWalletId || (financeDialogType === 'expense' && !financeCategory)) {
            alert("Harap isi semua kolom yang diperlukan.");
            return;
        }

        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;
        
        const recordToInsert = {
            date: new Date().toLocaleDateString('en-CA'),
            type: financeDialogType,
            category: financeDialogType === 'income' ? 'Pemasukan' : financeCategory,
            amount: Number(financeAmount),
            notes: financeNotes,
            wallet_account_id: financeWalletId,
            user_id: user.id,
        };

        const { data: newRecord, error } = await supabase.from('finance_records').insert(recordToInsert).select().single();
        if (error) {
            alert('Gagal menyimpan transaksi.');
            return;
        }

        const accountToUpdate = financeAccounts.find(acc => acc.id === financeWalletId);
        if (accountToUpdate) {
            const newBalance = financeDialogType === 'income' ? accountToUpdate.balance + Number(financeAmount) : accountToUpdate.balance - Number(financeAmount);
            await supabase.from('wallet_accounts').update({ balance: newBalance }).eq('id', financeWalletId);
        }

        // Smart Alerts Logic
        if (financeDialogType === 'expense') {
            const catData = financeCategories.find(c => c.name === financeCategory);
            if (catData && catData.budget > 0) {
                const pref = localStorage.getItem('date_preference') || 'gregorian';
                // Calculate spent so far for this category in the current month
                // We need to fetch it or estimate it from existing stats.
                // Since we have budgetVsSpendingData in stats, we can use it.
                const catStat = stats.budgetVsSpendingData.find(c => c.name === financeCategory);
                const spentSoFar = catStat ? catStat.spending : 0;
                
                const newTotal = spentSoFar + Number(financeAmount);
                const budget = catData.budget;
                const notifBudget = localStorage.getItem('notif_budget_alerts') !== 'false';
                
                if (newTotal >= budget && spentSoFar < budget) {
                    if (notifBudget) addToast('Budget Habis! 🚨', `Pengeluaran ${financeCategory} Anda telah mencapai 100% dari budget bulan ini.`, 'error');
                } else if (newTotal >= budget * 0.8 && spentSoFar < budget * 0.8) {
                    if (notifBudget) addToast('Peringatan Budget ⚠️', `Pengeluaran ${financeCategory} Anda sudah mencapai 80% dari budget bulan ini.`, 'warning');
                } else {
                    addToast('Transaksi Berhasil', `Pengeluaran ${financeCategory} berhasil dicatat.`, 'success');
                }
            } else {
                addToast('Transaksi Berhasil', `Pengeluaran berhasil dicatat.`, 'success');
            }
        } else {
            addToast('Transaksi Berhasil', `Pemasukan berhasil dicatat.`, 'success');
        }

        setRecentTransactions(prev => [newRecord, ...prev].slice(0, 4));
        setIsFinanceDialogOpen(false);
        setFinanceAmount('');
        setFinanceNotes('');
        
        // Refresh stats
        const now = new Date();
        const currentMonth = now.getMonth();
        const currentYear = now.getFullYear();
        const pref = localStorage.getItem('date_preference') || 'gregorian';
        const calendarType = pref === 'hijri' ? 'islamic-umalqura' : 'gregorian';
        
        if (isSameMonth(recordToInsert.date, calendarType)) {
            setStats(prev => {
                let updatedData = [...prev.budgetVsSpendingData];
                if (financeDialogType === 'expense' && !financeNotes.includes('#unbudgeted')) {
                    const idx = updatedData.findIndex(c => c.name === financeCategory);
                    if (idx >= 0) {
                        updatedData[idx] = { ...updatedData[idx], spending: updatedData[idx].spending + Number(financeAmount) };
                    }
                }
                const newSpending = updatedData.reduce((s,c)=>s+c.spending,0);
                const newBudgetRemaining = updatedData.reduce((s,c)=>s+c.budget,0) - newSpending;
                return { ...prev, budgetRemaining: newBudgetRemaining, budgetVsSpendingData: updatedData };
            });
        }
    };

    const handleToggleScheduleLog = async (scheduleId: string, currentStatus: boolean) => {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;
        
        const newStatus = !currentStatus;
        const now = new Date();
        const today = now.toLocaleDateString('en-CA');
        
        // Optimistic update
        setTodaysSchedules(prev => prev.map(s => s.id === scheduleId ? { ...s, is_completed: newStatus } : s));
        
        // Check if log exists
        const { data: existingLog } = await supabase
            .from('daily_schedule_logs')
            .select('id')
            .eq('user_id', user.id)
            .eq('schedule_id', scheduleId)
            .eq('date', today)
            .single();
            
        if (existingLog) {
            await supabase
                .from('daily_schedule_logs')
                .update({ is_completed: newStatus })
                .eq('id', existingLog.id);
        } else {
            await supabase
                .from('daily_schedule_logs')
                .insert({
                    user_id: user.id,
                    schedule_id: scheduleId,
                    date: today,
                    is_completed: newStatus
                });
        }
    };

    const handleTodoSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (todoText.trim() === '') return;

        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        const todoToInsert = {
            text: todoText.trim(),
            is_completed: false,
            due_date: todoDueDate || null,
            reminder_time: todoReminder || null,
            user_id: user.id,
        };

        const { data: newTodo, error } = await supabase.from('todos').insert(todoToInsert).select().single();
        if (error) return;

        if (newTodo.due_date) {
            setUpcomingTodos(prev => {
                const updated = [...prev, newTodo].sort((a, b) => new Date(a.due_date!).getTime() - new Date(b.due_date!).getTime());
                return updated.slice(0, 4);
            });
        }
        
        setIsTodoDialogOpen(false);
        setTodoText('');
        setTodoDueDate('');
        setTodoReminder('');
    };

    if (loading) return <div className="p-4 text-center text-slate-500">Loading dashboard...</div>;

    return (
        <div className="space-y-8 pb-10">
            {/* Greeting Section */}
            <motion.div 
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
                className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-800 to-slate-900 border border-slate-700/50 p-6 md:p-8 shadow-xl"
            >
                {/* Decorative background elements */}
                <div className="absolute top-0 right-0 -mt-4 -mr-4 w-32 h-32 bg-primary/20 rounded-full blur-3xl pointer-events-none"></div>
                <div className="absolute bottom-0 left-0 -mb-4 -ml-4 w-24 h-24 bg-blue-500/20 rounded-full blur-2xl pointer-events-none"></div>
                
                <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                    <div className="space-y-3 flex-1">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-800/80 border border-slate-700 text-xs font-medium text-slate-300 backdrop-blur-sm">
                            <svg className="w-4 h-4 text-primary-light" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                            </svg>
                            {todayFormatted}
                        </div>
                        
                        <h1 className="text-3xl md:text-4xl font-extrabold text-white tracking-tight">
                            Selamat {greetingTime}, <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary-light to-primary">{userName}!</span>
                        </h1>
                        
                        <div className="flex items-start gap-3 mt-2 max-w-2xl">
                            <div className="mt-1 text-primary/60">
                                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                                    <path d="M14.017 21v-7.391c0-5.704 3.731-9.57 8.983-10.609l.995 2.151c-2.432.917-3.995 3.638-3.995 5.849h4v10h-9.983zm-14.017 0v-7.391c0-5.704 3.748-9.57 9-10.609l.996 2.151c-2.433.917-3.996 3.638-3.996 5.849h3.983v10h-9.983z" />
                                </svg>
                            </div>
                            <p className="text-slate-300 text-sm md:text-base italic leading-relaxed">
                                {quote}
                            </p>
                        </div>
                    </div>
                </div>
            </motion.div>

            {/* Top Stats Row */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
                    <Card className="!p-6 relative overflow-hidden group border-slate-700/50 hover:border-primary/50 transition-colors">
                        <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                            <svg className="w-16 h-16 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                        </div>
                        <p className="text-medium-text text-sm font-medium mb-1 relative z-10">Sisa Budget Bulan Ini</p>
                        <p className="text-3xl font-black text-light-text relative z-10 tracking-tight">{formatCurrency(stats.budgetRemaining)}</p>
                        <div className="mt-4 flex items-center gap-2 text-xs text-medium-text relative z-10">
                            {stats.budgetRemaining < 0 ? (
                                <><span className="inline-block w-2 h-2 rounded-full bg-red-500"></span><span className="text-red-400 font-medium">Overbudget!</span></>
                            ) : stats.budgetRemaining < (stats.budgetRemaining + stats.budgetVsSpendingData.reduce((s,c)=>s+c.spending,0)) * 0.2 ? (
                                <><span className="inline-block w-2 h-2 rounded-full bg-yellow-500"></span><span className="text-yellow-400 font-medium">Hati-hati, budget menipis</span></>
                            ) : (
                                <><span className="inline-block w-2 h-2 rounded-full bg-emerald-500"></span><span className="text-emerald-400 font-medium">Aman, pengeluaran terkendali</span></>
                            )}
                        </div>
                    </Card>
                </motion.div>

                <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
                    <Card className="!p-6 relative overflow-hidden group border-slate-700/50 hover:border-primary/50 transition-colors">
                        <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                            <svg className="w-16 h-16 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"></path></svg>
                        </div>
                        <p className="text-medium-text text-sm font-medium mb-1 relative z-10">Profit Bisnis Bulan Ini</p>
                        <p className={`text-3xl font-black relative z-10 tracking-tight ${stats.profitThisMonth >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                            {stats.profitThisMonth >= 0 ? '+' : ''}{formatCurrency(stats.profitThisMonth)}
                        </p>
                        <div className="mt-4 flex items-center gap-2 text-xs text-medium-text relative z-10">
                            <span className={`inline-block w-2 h-2 rounded-full ${stats.profitThisMonth >= 0 ? 'bg-emerald-400' : 'bg-red-400'}`}></span>
                            Total bersih bulan ini
                        </div>
                    </Card>
                </motion.div>
            </div>

            {/* Trackers Grid */}
            <div>
                <h2 className="text-lg font-bold text-light-text mb-4 flex items-center gap-2">
                    <svg className="w-5 h-5 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"></path></svg>
                    Progress Tracker
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 w-full">
                    {[
                        { title: `Schedule Selesai ${stats.completedSchedules} / ${stats.totalSchedules}`, progress: stats.scheduleProgress, page: 'productivity', icon: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z' },
                        { title: 'Productivity', progress: stats.dailyProgress, page: 'productivity', icon: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z' },
                        { title: 'To-Do List', progress: stats.todoProgress, page: 'todolist', icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01' }
                    ].map((item, idx) => (
                        <motion.div key={item.title} initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.1 * idx }} className={idx === 2 ? "md:col-span-2 lg:col-span-1" : ""}>
                            <Card 
                                className="cursor-pointer h-full flex flex-col justify-between hover:bg-dark-accent/80 hover:border-primary/50 transition-all border-slate-700/50 group" 
                                onClick={() => setActivePage(item.page as Page)}
                            >
                                <div>
                                    <div className="flex items-center justify-between mb-4">
                                        <div className="p-2 bg-dark-bg rounded-lg group-hover:bg-primary/20 transition-colors">
                                            <svg className="w-5 h-5 text-primary-light" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d={item.icon}></path></svg>
                                        </div>
                                        <span className="text-xs font-bold px-2 py-1 bg-dark-bg rounded text-medium-text">{item.progress.toFixed(0)}%</span>
                                    </div>
                                    <h2 className="font-bold text-base mb-3 text-light-text group-hover:text-primary-light transition-colors">{item.title}</h2>
                                    <ProgressBar progress={item.progress} />
                                </div>
                            </Card>
                        </motion.div>
                    ))}
                </div>
            </div>

            {/* Schedule Konsistensi & Terdekat */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <Card className="lg:col-span-2 border-slate-700/50">
                    <div className="flex items-center justify-between mb-6">
                        <h2 className="font-bold text-lg text-light-text">Konsistensi Schedule</h2>
                        <span className="text-xs text-medium-text bg-dark-bg px-2 py-1 rounded">30 Hari Terakhir</span>
                    </div>
                    <div className="w-full h-[250px] md:h-[300px]">
                        <ResponsiveContainer>
                            <LineChart data={stats.dailyHistoryData} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                                <defs>
                                    <linearGradient id="colorProgress" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.3}/>
                                        <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0}/>
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                                <XAxis dataKey="name" stroke={axisColor} tick={{fontSize: 10}} axisLine={false} tickLine={false} />
                                <YAxis stroke={axisColor} domain={[0, 100]} tickFormatter={(val) => `${val}%`} axisLine={false} tickLine={false} />
                                <Tooltip 
                                    contentStyle={{ backgroundColor: '#0f172a', border: `1px solid ${gridColor}`, borderRadius: '8px', color: '#fff', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)' }} 
                                    itemStyle={{ color: '#c4b5fd' }}
                                />
                                <Line type="monotone" dataKey="progress" stroke="#8b5cf6" strokeWidth={3} dot={false} activeDot={{ r: 6, fill: '#8b5cf6', stroke: '#fff', strokeWidth: 2 }} />
                            </LineChart>
                        </ResponsiveContainer>
                    </div>
                </Card>

                <Card className="border-slate-700/50 flex flex-col">
                    <div className="flex items-center justify-between mb-4">
                        <h2 className="font-bold text-lg text-light-text flex items-center gap-2">
                            <svg className="w-5 h-5 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                            Schedule Terdekat
                        </h2>
                        <button onClick={() => setActivePage('productivity')} className="text-xs text-primary hover:text-primary-light transition-colors">Lihat Semua</button>
                    </div>
                    <div className="flex-1 flex flex-col gap-3 pr-2">
                        {todaysSchedules.filter(s => !s.is_completed).slice(0, 4).length > 0 ? (
                            todaysSchedules.filter(s => !s.is_completed).slice(0, 4).map((schedule, idx) => (
                                <motion.div 
                                    key={schedule.id}
                                    initial={{ opacity: 0, x: -10 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    transition={{ delay: idx * 0.05 }}
                                    className={`flex items-center justify-between p-3 rounded-lg border ${schedule.is_completed ? 'bg-slate-800/30 border-slate-700/30' : 'bg-dark-bg border-slate-700/50 hover:border-primary/50'} transition-colors`}
                                >
                                    <div className="flex items-center gap-3">
                                        <input 
                                            type="checkbox"
                                            checked={schedule.is_completed}
                                            onChange={() => handleToggleScheduleLog(schedule.id, schedule.is_completed)}
                                            className="h-4 w-4 rounded-md border-2 bg-transparent border-slate-500 text-primary focus:ring-primary focus:ring-offset-slate-800 cursor-pointer hover:border-primary checked:border-primary transition-all"
                                        />
                                        <div>
                                            <p className={`text-sm font-medium ${schedule.is_completed ? 'line-through text-slate-500' : 'text-light-text'}`}>{schedule.activity_name}</p>
                                            <p className="text-xs mt-1 text-medium-text">
                                                {schedule.block_name} {schedule.notification_time ? `(${schedule.notification_time.substring(0, 5)})` : ''}
                                            </p>
                                        </div>
                                    </div>
                                    {!schedule.is_completed && <div className="w-2 h-2 rounded-full bg-primary flex-shrink-0 shadow-[0_0_8px_rgba(139,92,246,0.8)]"></div>}
                                </motion.div>
                            ))
                        ) : (
                            <div className="flex-1 flex flex-col items-center justify-center text-medium-text text-sm py-6">
                                <svg className="w-10 h-10 text-slate-600 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M5 13l4 4L19 7"></path></svg>
                                Tidak ada schedule hari ini
                            </div>
                        )}
                    </div>
                </Card>
            </div>

            {/* Budget & Transaksi Terakhir */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <Card className="lg:col-span-2 border-slate-700/50">
                    <div className="flex items-center justify-between mb-6">
                        <h2 className="font-bold text-lg text-light-text">Budget vs Pengeluaran</h2>
                        <span className="text-xs text-medium-text bg-dark-bg px-2 py-1 rounded">{currentMonthLabel}</span>
                    </div>
                    <div className="w-full h-[250px] md:h-[300px]">
                        <ResponsiveContainer>
                            <BarChart data={stats.budgetVsSpendingData} margin={{ top: 5, right: 5, left: -20, bottom: 0 }} barGap={2}>
                                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                                <XAxis dataKey="name" stroke={axisColor} tick={{fontSize: 10}} axisLine={false} tickLine={false} />
                                <YAxis stroke={axisColor} tickFormatter={(value) => `${value / 1000}k`} axisLine={false} tickLine={false} />
                                <Tooltip 
                                    contentStyle={{ backgroundColor: '#0f172a', border: `1px solid ${gridColor}`, borderRadius: '8px', color: '#fff' }}
                                    cursor={{fill: '#1e293b', opacity: 0.4}}
                                />
                                <Legend iconType="circle" wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                                <Bar dataKey="budget" name="Budget" fill="#334155" radius={[4, 4, 0, 0]} maxBarSize={40} />
                                <Bar dataKey="spending" name="Aktual" fill="#8b5cf6" radius={[4, 4, 0, 0]} maxBarSize={40} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </Card>

                <Card className="border-slate-700/50 flex flex-col">
                    <div className="flex items-center justify-between mb-4">
                        <h2 className="font-bold text-lg text-light-text flex items-center gap-2">
                            <svg className="w-5 h-5 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg>
                            Transaksi Terakhir
                        </h2>
                        <button onClick={() => setActivePage('finance')} className="text-xs text-primary hover:text-primary-light transition-colors">Lihat Semua</button>
                    </div>
                    <div className="flex-1 flex flex-col gap-3">
                        {recentTransactions.length > 0 ? (
                            recentTransactions.slice(0, 4).map((t, idx) => {
                                const isIncome = t.type === 'income';
                                const title = 'business_name' in t ? t.business_name : t.category;
                                return (
                                    <div key={t.id || idx} className="flex items-center justify-between p-3 bg-dark-bg rounded-lg border border-slate-700/50">
                                        <div className="flex items-center gap-3">
                                            <div className={`p-2 rounded-full ${isIncome ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400'}`}>
                                                {isIncome ? (
                                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 11l5-5m0 0l5 5m-5-5v12"></path></svg>
                                                ) : (
                                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 13l-5 5m0 0l-5-5m5 5V6"></path></svg>
                                                )}
                                            </div>
                                            <div>
                                                <p className="text-sm font-medium text-light-text">{title}</p>
                                                <p className="text-xs text-medium-text">{getFormattedDate(t.date, 'medium')}</p>
                                            </div>
                                        </div>
                                        <p className={`text-sm font-bold ${isIncome ? 'text-emerald-400' : 'text-light-text'}`}>
                                            {isIncome ? '+' : '-'}{formatCurrency(t.amount)}
                                        </p>
                                    </div>
                                );
                            })
                        ) : (
                            <div className="flex-1 flex flex-col items-center justify-center text-medium-text text-sm py-6">
                                <svg className="w-10 h-10 text-slate-600 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M20 12H4M8 16l-4-4 4-4"></path></svg>
                                Belum ada transaksi
                            </div>
                        )}
                    </div>
                </Card>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card className="border-slate-700/50">
                    <div className="flex items-center justify-between mb-6">
                        <h2 className="font-bold text-lg text-light-text">Proporsi Pengeluaran</h2>
                        <span className="text-xs text-medium-text bg-dark-bg px-2 py-1 rounded">{currentMonthLabel}</span>
                    </div>
                    <div className="w-full h-[250px] md:h-[300px] flex items-center justify-center">
                        {stats.financeCategoryData.filter(d => d.value > 0).length > 0 ? (
                            <ResponsiveContainer>
                                <PieChart>
                                    <Pie 
                                        data={stats.financeCategoryData.filter(d => d.value > 0)} 
                                        dataKey="value" 
                                        cx="50%" 
                                        cy="50%" 
                                        innerRadius={60}
                                        outerRadius={80}
                                        paddingAngle={5}
                                    >
                                        {stats.financeCategoryData.map((_, index) => <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} stroke="rgba(0,0,0,0.2)" />)}
                                    </Pie>
                                    <Tooltip 
                                        formatter={(value: number) => formatCurrency(value)}
                                        contentStyle={{ backgroundColor: '#0f172a', border: `1px solid ${gridColor}`, borderRadius: '8px', color: '#fff' }}
                                    />
                                    <Legend iconType="circle" wrapperStyle={{ fontSize: '12px' }} />
                                </PieChart>
                            </ResponsiveContainer>
                        ) : (
                            <div className="text-medium-text text-sm flex flex-col items-center">
                                <svg className="w-12 h-12 text-slate-600 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M20 12H4M8 16l-4-4 4-4"></path></svg>
                                Belum ada pengeluaran bulan ini
                            </div>
                        )}
                    </div>
                </Card>
                
                <Card className="border-slate-700/50">
                    <div className="flex items-center justify-between mb-6">
                        <h2 className="font-bold text-lg text-light-text">Profit per Bisnis</h2>
                        <span className="text-xs text-medium-text bg-dark-bg px-2 py-1 rounded">{currentMonthLabel}</span>
                    </div>
                     <div className="w-full h-[250px] md:h-[300px]">
                        {stats.businessProfitData.length > 0 ? (
                            <ResponsiveContainer>
                                <BarChart data={stats.businessProfitData} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                                    <XAxis dataKey="name" stroke={axisColor} tick={{fontSize: 10}} axisLine={false} tickLine={false} />
                                    <YAxis stroke={axisColor} tickFormatter={(value) => `${value/1000}k`} axisLine={false} tickLine={false} />
                                    <Tooltip 
                                        contentStyle={{ backgroundColor: '#0f172a', border: `1px solid ${gridColor}`, borderRadius: '8px', color: '#fff' }}
                                        cursor={{fill: '#1e293b', opacity: 0.4}}
                                        formatter={(value: number) => [formatCurrency(value), 'Profit']}
                                    />
                                    <Bar dataKey="profit" radius={[4, 4, 0, 0]} maxBarSize={50}>
                                        {stats.businessProfitData.map((entry, index) => (
                                            <Cell key={`cell-${index}`} fill={entry.profit >= 0 ? '#10b981' : '#f43f5e'} />
                                        ))}
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                        ) : (
                            <div className="h-full flex flex-col items-center justify-center text-medium-text text-sm">
                                <svg className="w-12 h-12 text-slate-600 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"></path></svg>
                                Belum ada data bisnis
                            </div>
                        )}
                    </div>
                </Card>
            </div>

            {/* Floating Action Button */}
            <div className="fixed bottom-24 right-6 z-50 flex flex-col items-end gap-3">
                <AnimatePresence>
                    {isFabOpen && (
                        <motion.div 
                            initial={{ opacity: 0, y: 20, scale: 0.8 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 20, scale: 0.8 }}
                            className="flex flex-col gap-3 items-end mb-2"
                        >
                            <button onClick={() => { setFinanceDialogType('income'); setIsFinanceDialogOpen(true); setIsFabOpen(false); }} className="flex items-center gap-3 px-4 py-2 bg-slate-800 hover:bg-slate-700 rounded-full text-sm font-medium text-light-text border border-slate-700 shadow-lg transition-colors">
                                <span>Pemasukan</span>
                                <div className="w-8 h-8 rounded-full bg-emerald-500/20 flex items-center justify-center text-emerald-400">
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4"></path></svg>
                                </div>
                            </button>
                            <button onClick={() => { setFinanceDialogType('expense'); setIsFinanceDialogOpen(true); setIsFabOpen(false); }} className="flex items-center gap-3 px-4 py-2 bg-slate-800 hover:bg-slate-700 rounded-full text-sm font-medium text-light-text border border-slate-700 shadow-lg transition-colors">
                                <span>Pengeluaran</span>
                                <div className="w-8 h-8 rounded-full bg-red-500/20 flex items-center justify-center text-red-400">
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M20 12H4"></path></svg>
                                </div>
                            </button>
                            <button onClick={() => { setIsTodoDialogOpen(true); setIsFabOpen(false); }} className="flex items-center gap-3 px-4 py-2 bg-slate-800 hover:bg-slate-700 rounded-full text-sm font-medium text-light-text border border-slate-700 shadow-lg transition-colors">
                                <span>Tugas Baru</span>
                                <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-primary-light">
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"></path></svg>
                                </div>
                            </button>
                        </motion.div>
                    )}
                </AnimatePresence>
                <button 
                    onClick={() => setIsFabOpen(!isFabOpen)}
                    className="w-14 h-14 bg-primary hover:bg-primary-dark text-white rounded-full flex items-center justify-center shadow-lg shadow-primary/30 transition-transform hover:scale-105 active:scale-95"
                >
                    <motion.svg 
                        animate={{ rotate: isFabOpen ? 45 : 0 }}
                        className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"
                    >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4"></path>
                    </motion.svg>
                </button>
            </div>

            {/* Finance Dialog */}
            <AnimatePresence>
                {isFinanceDialogOpen && (
                    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                        <motion.div 
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            className="bg-dark-card border border-slate-700 rounded-2xl p-6 w-full max-w-md shadow-2xl relative"
                        >
                            <button onClick={() => setIsFinanceDialogOpen(false)} className="absolute top-4 right-4 text-medium-text hover:text-white">
                                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                            </button>
                            <h2 className="text-xl font-bold text-light-text mb-6">Tambah {financeDialogType === 'income' ? 'Pemasukan' : 'Pengeluaran'}</h2>
                            <form onSubmit={handleFinanceSubmit} className="space-y-4">
                                <select 
                                    value={financeWalletId} 
                                    onChange={e => setFinanceWalletId(e.target.value)} 
                                    className="w-full p-3 rounded-lg bg-dark-accent text-light-text focus:outline-none focus:ring-2 focus:ring-primary border border-slate-700" 
                                    required
                                >
                                    <option value="" disabled>Pilih Rekening</option>
                                    {financeAccounts.map(acc => <option key={acc.id} value={acc.id}>{acc.name} ({formatCurrency(acc.balance)})</option>)}
                                </select>

                                {financeDialogType === 'expense' && (
                                    <select 
                                        value={financeCategory} 
                                        onChange={e => setFinanceCategory(e.target.value)} 
                                        className="w-full p-3 rounded-lg bg-dark-accent text-light-text focus:outline-none focus:ring-2 focus:ring-primary border border-slate-700" 
                                        required
                                    >
                                        <option value="" disabled>Pilih Kategori</option>
                                        {financeCategories.filter(c => c.budget > 0).map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
                                    </select>
                                )}

                                <input 
                                    type="number" 
                                    value={financeAmount} 
                                    onChange={e => setFinanceAmount(e.target.value)} 
                                    placeholder="Jumlah (Rp)" 
                                    className="w-full p-3 rounded-lg bg-dark-accent text-light-text focus:outline-none focus:ring-2 focus:ring-primary border border-slate-700" 
                                    required
                                />
                                <input 
                                    type="text" 
                                    value={financeNotes} 
                                    onChange={e => setFinanceNotes(e.target.value)} 
                                    placeholder="Catatan (Opsional)" 
                                    className="w-full p-3 rounded-lg bg-dark-accent text-light-text focus:outline-none focus:ring-2 focus:ring-primary border border-slate-700" 
                                />
                                <button type="submit" className="w-full p-3 bg-primary hover:bg-primary-dark rounded-lg font-bold text-white transition-colors mt-2">
                                    Simpan Transaksi
                                </button>
                            </form>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* Todo Dialog */}
            <AnimatePresence>
                {isTodoDialogOpen && (
                    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                        <motion.div 
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            className="bg-dark-card border border-slate-700 rounded-2xl p-6 w-full max-w-md shadow-2xl relative"
                        >
                            <button onClick={() => setIsTodoDialogOpen(false)} className="absolute top-4 right-4 text-medium-text hover:text-white">
                                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                            </button>
                            <h2 className="text-xl font-bold text-light-text mb-6">Tambah Tugas Baru</h2>
                            <form onSubmit={handleTodoSubmit} className="space-y-4">
                                <input
                                    type="text"
                                    value={todoText}
                                    onChange={e => setTodoText(e.target.value)}
                                    placeholder="Apa yang perlu kamu lakukan?"
                                    className="w-full p-3 rounded-lg bg-dark-accent text-light-text focus:outline-none focus:ring-2 focus:ring-primary border border-slate-700"
                                    required
                                />
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-1">
                                        <label className="text-xs text-medium-text ml-1">Tenggat Waktu</label>
                                        <input
                                            type="date"
                                            value={todoDueDate}
                                            onChange={e => setTodoDueDate(e.target.value)}
                                            className="w-full p-3 rounded-lg bg-dark-accent text-light-text focus:outline-none focus:ring-2 focus:ring-primary border border-slate-700"
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <label className="text-xs text-medium-text ml-1">Waktu Pengingat</label>
                                        <input
                                            type="time"
                                            value={todoReminder}
                                            onChange={e => setTodoReminder(e.target.value)}
                                            className="w-full p-3 rounded-lg bg-dark-accent text-light-text focus:outline-none focus:ring-2 focus:ring-primary border border-slate-700"
                                        />
                                    </div>
                                </div>
                                <button type="submit" className="w-full p-3 bg-primary hover:bg-primary-dark rounded-lg font-bold text-white transition-colors mt-2">
                                    Simpan Tugas
                                </button>
                            </form>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
};

export default Dashboard;
