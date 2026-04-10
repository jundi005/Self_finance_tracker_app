
import React, { useEffect, useState } from 'react';
import { DailyTask, DailyTaskTemplate } from '../types';
import Card from '../components/Card';
import { supabase } from '../lib/supabaseClient';

interface DailyTrackerProps {
    isWidgetMode?: boolean;
}

const DailyTracker: React.FC<DailyTrackerProps> = ({ isWidgetMode = false }) => {
    const [templates, setTemplates] = useState<DailyTaskTemplate[]>([]);
    const [tasks, setTasks] = useState<DailyTask[]>([]);
    const [loading, setLoading] = useState(true);

    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth(); // 0-11
    
    // Get today and yesterday in local YYYY-MM-DD
    const todayStr = new Date(now.getTime() - (now.getTimezoneOffset() * 60000)).toISOString().split('T')[0];
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = new Date(yesterday.getTime() - (yesterday.getTimezoneOffset() * 60000)).toISOString().split('T')[0];

    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    const daysArray = Array.from({ length: daysInMonth }, (_, i) => i + 1);

    const monthName = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(now);

    const fetchData = async () => {
        setLoading(true);
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
            setLoading(false);
            return;
        }

        // Fetch templates
        const { data: templatesData } = await supabase
            .from('daily_task_templates')
            .select('*')
            .eq('user_id', user.id)
            .order('created_at', { ascending: true });

        if (templatesData) {
            setTemplates(templatesData);
        }

        // Fetch tasks for current month
        const firstDay = new Date(currentYear, currentMonth, 1);
        const lastDay = new Date(currentYear, currentMonth + 1, 0);
        
        const firstDayStr = new Date(firstDay.getTime() - (firstDay.getTimezoneOffset() * 60000)).toISOString().split('T')[0];
        const lastDayStr = new Date(lastDay.getTime() - (lastDay.getTimezoneOffset() * 60000)).toISOString().split('T')[0];

        const { data: tasksData } = await supabase
            .from('daily_tasks')
            .select('*')
            .eq('user_id', user.id)
            .gte('date', firstDayStr)
            .lte('date', lastDayStr);

        if (tasksData) {
            setTasks(tasksData);
        }

        setLoading(false);
    };

    useEffect(() => {
        fetchData();
    }, []);

    const handleToggle = async (templateName: string, dateStr: string, currentStatus: boolean) => {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        const existingTask = tasks.find(t => t.task_name === templateName && t.date === dateStr);
        const newStatus = !currentStatus;

        // Optimistic update
        if (existingTask) {
            setTasks(tasks.map(t => t.id === existingTask.id ? { ...t, is_checked: newStatus } : t));
            
            const { error } = await supabase
                .from('daily_tasks')
                .update({ is_checked: newStatus })
                .eq('id', existingTask.id);
                
            if (error) {
                console.error("Error updating task:", error);
                // Revert
                setTasks(tasks.map(t => t.id === existingTask.id ? { ...t, is_checked: currentStatus } : t));
            }
        } else {
            // Insert new
            const tempId = 'temp-' + Date.now();
            const newTask: DailyTask = {
                id: tempId,
                user_id: user.id,
                task_name: templateName,
                date: dateStr,
                is_checked: newStatus
            };
            setTasks([...tasks, newTask]);

            const { data, error } = await supabase
                .from('daily_tasks')
                .insert({
                    user_id: user.id,
                    task_name: templateName,
                    date: dateStr,
                    is_checked: newStatus
                })
                .select()
                .single();

            if (error) {
                console.error("Error inserting task:", error);
                // Revert
                setTasks(tasks.filter(t => t.id !== tempId));
            } else if (data) {
                setTasks(currentTasks => currentTasks.map(t => t.id === tempId ? data : t));
            }
        }
    };

    if (loading) return <div className="text-center p-4 text-medium-text">Memuat checklist harian...</div>;

    if (isWidgetMode) {
        return (
            <div className="space-y-4">
                <div className="flex justify-between items-center">
                    <div>
                        <h1 className="text-2xl font-bold text-light-text tracking-tight">Hari Ini</h1>
                        <div className="text-sm text-primary-light font-medium">
                            {new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'short' }).format(now)}
                        </div>
                    </div>
                    <a href="/?page=dashboard" className="text-xs text-slate-400 hover:text-white underline">
                        Buka Aplikasi
                    </a>
                </div>
                
                <Card className="p-4 space-y-3">
                    {templates.length === 0 ? (
                        <p className="text-center text-medium-text text-sm">Belum ada template tugas.</p>
                    ) : (
                        templates.map(template => {
                            const taskRecord = tasks.find(t => t.task_name === template.task_name && t.date === todayStr);
                            const isChecked = taskRecord ? taskRecord.is_checked : false;
                            
                            return (
                                <div key={template.id} className="flex items-center justify-between p-3 bg-dark-accent rounded-lg border border-slate-700">
                                    <div>
                                        <span className={`text-sm font-medium block ${isChecked ? 'text-slate-500 line-through' : 'text-light-text'}`}>
                                            {template.task_name}
                                        </span>
                                        {template.reminder_time && (
                                            <span className="text-xs text-primary mt-0.5 flex items-center gap-1">
                                                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                                                {template.reminder_time.substring(0, 5)}
                                            </span>
                                        )}
                                    </div>
                                    <input
                                        type="checkbox"
                                        checked={isChecked}
                                        onChange={() => handleToggle(template.task_name, todayStr, isChecked)}
                                        className="h-6 w-6 rounded border-2 border-primary text-primary focus:ring-primary-dark cursor-pointer bg-transparent"
                                    />
                                </div>
                            );
                        })
                    )}
                </Card>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                <h1 className="text-3xl font-bold text-light-text tracking-tight">Daily Checklist</h1>
                <div className="px-4 py-2 bg-dark-accent rounded-lg border border-slate-700 text-light-text font-medium">
                    {monthName}
                </div>
            </div>
            
            <Card className="overflow-hidden p-0">
                {templates.length === 0 ? (
                    <div className="p-8 text-center text-medium-text">
                        <p>Belum ada template tugas harian.</p>
                        <p className="text-sm mt-2">Silakan tambahkan tugas di halaman <strong>Settings &gt; List Settings (Daily)</strong>.</p>
                    </div>
                ) : (
                    <div className="overflow-x-auto custom-scrollbar">
                        <table className="w-full text-left border-collapse min-w-max">
                            <thead>
                                <tr>
                                    <th className="p-3 border-b border-r border-slate-700 bg-slate-800 text-light-text font-semibold sticky left-0 z-10 min-w-[150px]">
                                        Nama Tugas
                                    </th>
                                    {daysArray.map(day => {
                                        const dateStr = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                                        const isToday = dateStr === todayStr;
                                        return (
                                            <th 
                                                key={day} 
                                                className={`p-2 border-b border-slate-700 text-center text-xs font-medium min-w-[40px] ${isToday ? 'bg-primary/20 text-primary-light' : 'bg-slate-800 text-medium-text'}`}
                                            >
                                                {day}
                                            </th>
                                        );
                                    })}
                                </tr>
                            </thead>
                            <tbody>
                                {templates.map((template, index) => (
                                    <tr key={template.id} className={index % 2 === 0 ? 'bg-dark-accent' : 'bg-slate-800/50'}>
                                        <td className="p-3 border-r border-slate-700 text-light-text text-sm sticky left-0 z-10 bg-inherit font-medium">
                                            <div className="flex flex-col">
                                                <span>{template.task_name}</span>
                                                {template.reminder_time && (
                                                    <span className="text-[10px] text-primary mt-0.5 flex items-center gap-1">
                                                        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                                                        {template.reminder_time.substring(0, 5)}
                                                    </span>
                                                )}
                                            </div>
                                        </td>
                                        {daysArray.map(day => {
                                            const dateStr = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                                            const isEditable = dateStr === todayStr || dateStr === yesterdayStr;
                                            const taskRecord = tasks.find(t => t.task_name === template.task_name && t.date === dateStr);
                                            const isChecked = taskRecord ? taskRecord.is_checked : false;

                                            return (
                                                <td key={day} className={`p-2 border-slate-700 text-center border-t ${dateStr === todayStr ? 'bg-primary/5' : ''}`}>
                                                    <input
                                                        type="checkbox"
                                                        checked={isChecked}
                                                        disabled={!isEditable}
                                                        onChange={() => handleToggle(template.task_name, dateStr, isChecked)}
                                                        className={`h-5 w-5 rounded border-2 bg-transparent flex-shrink-0 ${
                                                            isEditable 
                                                            ? 'border-primary text-primary focus:ring-primary-dark cursor-pointer' 
                                                            : 'border-slate-600 text-slate-500 cursor-not-allowed opacity-50'
                                                        }`}
                                                    />
                                                </td>
                                            );
                                        })}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </Card>
        </div>
    );
};

export default DailyTracker;
