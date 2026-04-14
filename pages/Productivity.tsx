import React, { useEffect, useState, useMemo } from 'react';
import { DailyTask, DailyTaskTemplate, WeeklyTask, MonthlyTask } from '../types';
import { DEFAULT_WEEKLY_TASKS, DEFAULT_MONTHLY_TASKS } from '../constants';
import Card from '../components/Card';
import ProgressBar from '../components/ProgressBar';
import { PlusIcon } from '../components/icons/Icons';
import { supabase } from '../lib/supabaseClient';
import { motion, AnimatePresence } from 'framer-motion';
import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts';

interface ProductivityProps {
    isWidgetMode?: boolean;
}

type TabType = 'daily' | 'weekly' | 'monthly';

const Productivity: React.FC<ProductivityProps> = ({ isWidgetMode = false }) => {
    const [activeTab, setActiveTab] = useState<TabType>('daily');
    const [loading, setLoading] = useState(true);
    
    // Daily State
    const [dailyTemplates, setDailyTemplates] = useState<DailyTaskTemplate[]>([]);
    const [dailyTasks, setDailyTasks] = useState<DailyTask[]>([]);
    
    // Weekly State
    const [weeklyTemplates, setWeeklyTemplates] = useState<{task_name: string}[]>([]);
    const [weeklyTasks, setWeeklyTasks] = useState<WeeklyTask[]>([]);
    
    // Monthly State
    const [monthlyTemplates, setMonthlyTemplates] = useState<{task_name: string}[]>([]);
    const [monthlyTasks, setMonthlyTasks] = useState<MonthlyTask[]>([]);

    // Modal State
    const [showAddModal, setShowAddModal] = useState(false);
    const [newTaskName, setNewTaskName] = useState('');

    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth(); // 0-11
    
    // Daily Helpers
    const todayStr = new Date(now.getTime() - (now.getTimezoneOffset() * 60000)).toISOString().split('T')[0];
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = new Date(yesterday.getTime() - (yesterday.getTimezoneOffset() * 60000)).toISOString().split('T')[0];
    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    const daysArray = Array.from({ length: daysInMonth }, (_, i) => i + 1);
    const monthName = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(now);

    // Weekly Helpers
    const getWeekNumber = (d: Date) => {
        d = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
        d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
        const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
        return Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
    };
    const currentWeek = getWeekNumber(now);
    
    // Calculate total weeks in current year
    const getTotalWeeksInYear = (year: number) => {
        const d = new Date(year, 11, 31);
        const week = getWeekNumber(d);
        return week === 1 ? 52 : week;
    };
    const totalWeeks = getTotalWeeksInYear(currentYear);
    const weeksArray = Array.from({ length: totalWeeks }, (_, i) => i + 1);

    // Monthly Helpers
    const monthsArray = Array.from({ length: 12 }, (_, i) => i + 1);
    const monthNamesShort = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Ags', 'Sep', 'Okt', 'Nov', 'Des'];

    const fetchData = async () => {
        setLoading(true);
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
            setLoading(false);
            return;
        }

        // Fetch Daily
        const { data: dTemplates } = await supabase.from('daily_task_templates').select('*').eq('user_id', user.id).order('created_at', { ascending: true });
        if (dTemplates) setDailyTemplates(dTemplates);

        const firstDayStr = new Date(currentYear, currentMonth, 1).toISOString().split('T')[0];
        const lastDayStr = new Date(currentYear, currentMonth + 1, 0).toISOString().split('T')[0];
        const { data: dTasks } = await supabase.from('daily_tasks').select('*').eq('user_id', user.id).gte('date', firstDayStr).lte('date', lastDayStr);
        if (dTasks) setDailyTasks(dTasks);

        // Fetch Weekly
        const { data: wTasks } = await supabase.from('weekly_tasks').select('*').eq('user_id', user.id).eq('year', currentYear);
        if (wTasks) {
            setWeeklyTasks(wTasks);
            const uniqueTasks = Array.from(new Set(wTasks.map(t => t.task_name))).map(name => ({ task_name: name }));
            if (uniqueTasks.length === 0) {
                setWeeklyTemplates(DEFAULT_WEEKLY_TASKS);
            } else {
                setWeeklyTemplates(uniqueTasks);
            }
        }

        // Fetch Monthly
        const { data: mTasks } = await supabase.from('monthly_tasks').select('*').eq('user_id', user.id).eq('year', currentYear);
        if (mTasks) {
            setMonthlyTasks(mTasks);
            const uniqueTasks = Array.from(new Set(mTasks.map(t => t.task_name))).map(name => ({ task_name: name }));
            if (uniqueTasks.length === 0) {
                setMonthlyTemplates(DEFAULT_MONTHLY_TASKS);
            } else {
                setMonthlyTemplates(uniqueTasks);
            }
        }

        setLoading(false);
    };

    useEffect(() => {
        fetchData();
    }, []);

    const handleToggleDaily = async (templateName: string, dateStr: string, currentStatus: boolean) => {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        const existingTask = dailyTasks.find(t => t.task_name === templateName && t.date === dateStr);
        const newStatus = !currentStatus;

        if (existingTask) {
            setDailyTasks(dailyTasks.map(t => t.id === existingTask.id ? { ...t, is_checked: newStatus } : t));
            const { error } = await supabase.from('daily_tasks').update({ is_checked: newStatus }).eq('id', existingTask.id);
            if (error) setTasks(dailyTasks.map(t => t.id === existingTask.id ? { ...t, is_checked: currentStatus } : t));
        } else {
            const tempId = 'temp-' + Date.now();
            setDailyTasks([...dailyTasks, { id: tempId, user_id: user.id, task_name: templateName, date: dateStr, is_checked: newStatus }]);
            const { data, error } = await supabase.from('daily_tasks').insert({ user_id: user.id, task_name: templateName, date: dateStr, is_checked: newStatus }).select().single();
            if (error) {
                setDailyTasks(dailyTasks.filter(t => t.id !== tempId));
            } else if (data) {
                setDailyTasks(currentTasks => currentTasks.map(t => t.id === tempId ? data : t));
            }
        }
    };

    const handleToggleWeekly = async (templateName: string, weekNum: number, currentStatus: boolean) => {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        const existingTask = weeklyTasks.find(t => t.task_name === templateName && t.week_number === weekNum);
        const newStatus = !currentStatus;

        if (existingTask) {
            setWeeklyTasks(weeklyTasks.map(t => t.id === existingTask.id ? { ...t, is_checked: newStatus } : t));
            const { error } = await supabase.from('weekly_tasks').update({ is_checked: newStatus }).eq('id', existingTask.id);
            if (error) setWeeklyTasks(weeklyTasks.map(t => t.id === existingTask.id ? { ...t, is_checked: currentStatus } : t));
        } else {
            const tempId = 'temp-' + Date.now();
            setWeeklyTasks([...weeklyTasks, { id: tempId, user_id: user.id, task_name: templateName, week_number: weekNum, year: currentYear, is_checked: newStatus }]);
            const { data, error } = await supabase.from('weekly_tasks').insert({ user_id: user.id, task_name: templateName, week_number: weekNum, year: currentYear, is_checked: newStatus }).select().single();
            if (error) {
                setWeeklyTasks(weeklyTasks.filter(t => t.id !== tempId));
            } else if (data) {
                setWeeklyTasks(currentTasks => currentTasks.map(t => t.id === tempId ? data : t));
            }
        }
    };

    const handleToggleMonthly = async (templateName: string, monthNum: number, currentStatus: boolean) => {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        const existingTask = monthlyTasks.find(t => t.task_name === templateName && t.month === monthNum);
        const newStatus = !currentStatus;

        if (existingTask) {
            setMonthlyTasks(monthlyTasks.map(t => t.id === existingTask.id ? { ...t, is_checked: newStatus } : t));
            const { error } = await supabase.from('monthly_tasks').update({ is_checked: newStatus }).eq('id', existingTask.id);
            if (error) setMonthlyTasks(monthlyTasks.map(t => t.id === existingTask.id ? { ...t, is_checked: currentStatus } : t));
        } else {
            const tempId = 'temp-' + Date.now();
            setMonthlyTasks([...monthlyTasks, { id: tempId, user_id: user.id, task_name: templateName, month: monthNum, year: currentYear, is_checked: newStatus }]);
            const { data, error } = await supabase.from('monthly_tasks').insert({ user_id: user.id, task_name: templateName, month: monthNum, year: currentYear, is_checked: newStatus }).select().single();
            if (error) {
                setMonthlyTasks(monthlyTasks.filter(t => t.id !== tempId));
            } else if (data) {
                setMonthlyTasks(currentTasks => currentTasks.map(t => t.id === tempId ? data : t));
            }
        }
    };

    const handleAddTask = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newTaskName.trim()) return;

        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        if (activeTab === 'daily') {
            const { data, error } = await supabase.from('daily_task_templates').insert({ user_id: user.id, task_name: newTaskName }).select().single();
            if (!error && data) setDailyTemplates([...dailyTemplates, data]);
        } else if (activeTab === 'weekly') {
            setWeeklyTemplates([...weeklyTemplates, { task_name: newTaskName }]);
            // Insert for current week so it exists in db
            await supabase.from('weekly_tasks').insert({ user_id: user.id, task_name: newTaskName, week_number: currentWeek, year: currentYear, is_checked: false });
        } else if (activeTab === 'monthly') {
            setMonthlyTemplates([...monthlyTemplates, { task_name: newTaskName }]);
            // Insert for current month
            await supabase.from('monthly_tasks').insert({ user_id: user.id, task_name: newTaskName, month: currentMonth, year: currentYear, is_checked: false });
        }

        setNewTaskName('');
        setShowAddModal(false);
    };

    // Calculate Progress
    const progress = useMemo(() => {
        if (activeTab === 'daily') {
            const todayTasks = dailyTasks.filter(t => t.date === todayStr);
            if (dailyTemplates.length === 0) return 0;
            return (todayTasks.filter(t => t.is_checked).length / dailyTemplates.length) * 100;
        } else if (activeTab === 'weekly') {
            const thisWeekTasks = weeklyTasks.filter(t => t.week_number === currentWeek);
            if (weeklyTemplates.length === 0) return 0;
            return (thisWeekTasks.filter(t => t.is_checked).length / weeklyTemplates.length) * 100;
        } else {
            const thisMonthTasks = monthlyTasks.filter(t => t.month === currentMonth);
            if (monthlyTemplates.length === 0) return 0;
            return (thisMonthTasks.filter(t => t.is_checked).length / monthlyTemplates.length) * 100;
        }
    }, [activeTab, dailyTasks, dailyTemplates, weeklyTasks, weeklyTemplates, monthlyTasks, monthlyTemplates, todayStr, currentWeek, currentMonth]);

    const DonutChart = ({ percentage }: { percentage: number }) => {
        const data = [
            { name: 'Done', value: percentage },
            { name: 'Pending', value: 100 - percentage }
        ];
        return (
            <div className="w-6 h-6 ml-2">
                <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                        <Pie
                            data={data}
                            cx="50%"
                            cy="50%"
                            innerRadius="60%"
                            outerRadius="100%"
                            startAngle={90}
                            endAngle={-270}
                            dataKey="value"
                            stroke="none"
                        >
                            <Cell fill="#8b5cf6" />
                            <Cell fill="#334155" />
                        </Pie>
                    </PieChart>
                </ResponsiveContainer>
            </div>
        );
    };

    if (loading) return <div className="text-center p-4 text-medium-text">Memuat data produktivitas...</div>;

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                <h1 className="text-3xl font-bold text-light-text tracking-tight">Productivity</h1>
                <button 
                    onClick={() => setShowAddModal(true)}
                    className="p-2 bg-primary rounded-lg hover:bg-primary-dark transition-colors text-white"
                >
                    <PlusIcon />
                </button>
            </div>

            <Card>
                <div className="flex justify-between items-center mb-2">
                    <h2 className="font-bold">Progress {activeTab === 'daily' ? 'Hari Ini' : activeTab === 'weekly' ? 'Minggu Ini' : 'Bulan Ini'}</h2>
                    <span className="font-bold text-primary">{progress.toFixed(0)}%</span>
                </div>
                <ProgressBar progress={progress} />
            </Card>

            <div className="flex space-x-2 border-b border-slate-700 mb-4">
                <button
                    className={`pb-2 px-4 font-medium transition-colors ${activeTab === 'daily' ? 'border-b-2 border-primary text-primary-light' : 'text-medium-text hover:text-light-text'}`}
                    onClick={() => setActiveTab('daily')}
                >
                    Daily Checklist
                </button>
                <button
                    className={`pb-2 px-4 font-medium transition-colors ${activeTab === 'weekly' ? 'border-b-2 border-primary text-primary-light' : 'text-medium-text hover:text-light-text'}`}
                    onClick={() => setActiveTab('weekly')}
                >
                    Weekly
                </button>
                <button
                    className={`pb-2 px-4 font-medium transition-colors ${activeTab === 'monthly' ? 'border-b-2 border-primary text-primary-light' : 'text-medium-text hover:text-light-text'}`}
                    onClick={() => setActiveTab('monthly')}
                >
                    Monthly
                </button>
            </div>

            <Card className="overflow-hidden p-0">
                <div className="overflow-x-auto custom-scrollbar">
                    <table className="w-full text-left border-collapse min-w-max">
                        <thead>
                            <tr>
                                <th className="p-3 border-b border-r border-slate-700 bg-slate-800 text-light-text font-semibold sticky left-0 z-20 min-w-[200px]">
                                    Nama Tugas
                                </th>
                                {activeTab === 'daily' && daysArray.map(day => {
                                    const dateStr = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                                    const isToday = dateStr === todayStr;
                                    return (
                                        <th key={day} className={`p-2 border-b border-slate-700 text-center text-xs font-medium min-w-[40px] ${isToday ? 'bg-primary/20 text-primary-light' : 'bg-slate-800 text-medium-text'}`}>
                                            {day}
                                        </th>
                                    );
                                })}
                                {activeTab === 'weekly' && weeksArray.map(week => {
                                    const isCurrent = week === currentWeek;
                                    return (
                                        <th key={week} className={`p-2 border-b border-slate-700 text-center text-xs font-medium min-w-[40px] ${isCurrent ? 'bg-primary/20 text-primary-light' : 'bg-slate-800 text-medium-text'}`}>
                                            W{week}
                                        </th>
                                    );
                                })}
                                {activeTab === 'monthly' && monthsArray.map(month => {
                                    const isCurrent = month === currentMonth;
                                    return (
                                        <th key={month} className={`p-2 border-b border-slate-700 text-center text-xs font-medium min-w-[50px] ${isCurrent ? 'bg-primary/20 text-primary-light' : 'bg-slate-800 text-medium-text'}`}>
                                            {monthNamesShort[month]}
                                        </th>
                                    );
                                })}
                            </tr>
                        </thead>
                        <tbody>
                            {activeTab === 'daily' && dailyTemplates.map((template, index) => {
                                const taskChecks = dailyTasks.filter(t => t.task_name === template.task_name && t.is_checked).length;
                                const pct = (taskChecks / daysInMonth) * 100;
                                return (
                                <tr key={template.id} className={index % 2 === 0 ? 'bg-slate-800' : 'bg-slate-700'}>
                                    <td className={`p-3 border-r border-slate-700 text-light-text text-sm sticky left-0 z-10 font-medium ${index % 2 === 0 ? 'bg-slate-800' : 'bg-slate-700'}`}>
                                        <div className="flex items-center justify-between">
                                            <div className="flex flex-col">
                                                <span>{template.task_name}</span>
                                                {template.reminder_time && (
                                                    <span className="text-[10px] text-primary mt-0.5 flex items-center gap-1">
                                                        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                                                        {template.reminder_time.substring(0, 5)}
                                                    </span>
                                                )}
                                            </div>
                                            <DonutChart percentage={pct} />
                                        </div>
                                    </td>
                                    {daysArray.map(day => {
                                        const dateStr = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                                        const isEditable = dateStr === todayStr || dateStr === yesterdayStr;
                                        const taskRecord = dailyTasks.find(t => t.task_name === template.task_name && t.date === dateStr);
                                        const isChecked = taskRecord ? taskRecord.is_checked : false;

                                        return (
                                            <td key={day} className={`p-2 border-slate-700 text-center border-t ${dateStr === todayStr ? 'bg-primary/5' : ''}`}>
                                                <input
                                                    type="checkbox"
                                                    checked={isChecked}
                                                    disabled={!isEditable}
                                                    onChange={() => handleToggleDaily(template.task_name, dateStr, isChecked)}
                                                    className={`h-5 w-5 rounded border-2 bg-transparent flex-shrink-0 ${isEditable ? 'border-primary text-primary focus:ring-primary-dark cursor-pointer' : 'border-slate-600 text-slate-500 cursor-not-allowed opacity-50'}`}
                                                />
                                            </td>
                                        );
                                    })}
                                </tr>
                            )})}

                            {activeTab === 'weekly' && weeklyTemplates.map((template, index) => {
                                const taskChecks = weeklyTasks.filter(t => t.task_name === template.task_name && t.is_checked).length;
                                const pct = (taskChecks / totalWeeks) * 100;
                                return (
                                <tr key={template.task_name} className={index % 2 === 0 ? 'bg-slate-800' : 'bg-slate-700'}>
                                    <td className={`p-3 border-r border-slate-700 text-light-text text-sm sticky left-0 z-10 font-medium ${index % 2 === 0 ? 'bg-slate-800' : 'bg-slate-700'}`}>
                                        <div className="flex items-center justify-between">
                                            <span>{template.task_name}</span>
                                            <DonutChart percentage={pct} />
                                        </div>
                                    </td>
                                    {weeksArray.map(week => {
                                        const isEditable = week <= currentWeek;
                                        const taskRecord = weeklyTasks.find(t => t.task_name === template.task_name && t.week_number === week);
                                        const isChecked = taskRecord ? taskRecord.is_checked : false;

                                        return (
                                            <td key={week} className={`p-2 border-slate-700 text-center border-t ${week === currentWeek ? 'bg-primary/5' : ''}`}>
                                                <input
                                                    type="checkbox"
                                                    checked={isChecked}
                                                    disabled={!isEditable}
                                                    onChange={() => handleToggleWeekly(template.task_name, week, isChecked)}
                                                    className={`h-5 w-5 rounded border-2 bg-transparent flex-shrink-0 ${isEditable ? 'border-primary text-primary focus:ring-primary-dark cursor-pointer' : 'border-slate-600 text-slate-500 cursor-not-allowed opacity-50'}`}
                                                />
                                            </td>
                                        );
                                    })}
                                </tr>
                            )})}

                            {activeTab === 'monthly' && monthlyTemplates.map((template, index) => {
                                const taskChecks = monthlyTasks.filter(t => t.task_name === template.task_name && t.is_checked).length;
                                const pct = (taskChecks / 12) * 100;
                                return (
                                <tr key={template.task_name} className={index % 2 === 0 ? 'bg-slate-800' : 'bg-slate-700'}>
                                    <td className={`p-3 border-r border-slate-700 text-light-text text-sm sticky left-0 z-10 font-medium ${index % 2 === 0 ? 'bg-slate-800' : 'bg-slate-700'}`}>
                                        <div className="flex items-center justify-between">
                                            <span>{template.task_name}</span>
                                            <DonutChart percentage={pct} />
                                        </div>
                                    </td>
                                    {monthsArray.map(month => {
                                        const isEditable = month <= currentMonth;
                                        const taskRecord = monthlyTasks.find(t => t.task_name === template.task_name && t.month === month);
                                        const isChecked = taskRecord ? taskRecord.is_checked : false;

                                        return (
                                            <td key={month} className={`p-2 border-slate-700 text-center border-t ${month === currentMonth ? 'bg-primary/5' : ''}`}>
                                                <input
                                                    type="checkbox"
                                                    checked={isChecked}
                                                    disabled={!isEditable}
                                                    onChange={() => handleToggleMonthly(template.task_name, month, isChecked)}
                                                    className={`h-5 w-5 rounded border-2 bg-transparent flex-shrink-0 ${isEditable ? 'border-primary text-primary focus:ring-primary-dark cursor-pointer' : 'border-slate-600 text-slate-500 cursor-not-allowed opacity-50'}`}
                                                />
                                            </td>
                                        );
                                    })}
                                </tr>
                            )})}
                        </tbody>
                    </table>
                </div>
            </Card>

            {showAddModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <Card className="w-full max-w-md">
                        <h2 className="text-lg font-semibold mb-4 text-light-text">Tambah Tugas {activeTab === 'daily' ? 'Harian' : activeTab === 'weekly' ? 'Mingguan' : 'Bulanan'}</h2>
                        <form onSubmit={handleAddTask} className="space-y-4">
                            <input
                                type="text"
                                value={newTaskName}
                                onChange={(e) => setNewTaskName(e.target.value)}
                                placeholder="Nama Tugas"
                                className="w-full p-2 rounded bg-dark-accent focus:outline-none focus:ring-2 focus:ring-primary text-light-text"
                                autoFocus
                            />
                            <div className="flex justify-end gap-2">
                                <button type="button" onClick={() => setShowAddModal(false)} className="p-2 text-medium-text hover:text-light-text">Batal</button>
                                <button type="submit" className="p-2 bg-primary rounded hover:bg-primary-dark transition-colors font-bold text-white">Tambah</button>
                            </div>
                        </form>
                    </Card>
                </div>
            )}
        </div>
    );
};

export default Productivity;
