
import React, { useEffect, useState, useRef } from 'react';
import { MonthlyTask } from '../types';
import { DEFAULT_MONTHLY_TASKS } from '../constants';
import Card from '../components/Card';
import ProgressBar from '../components/ProgressBar';
import { motion, AnimatePresence } from 'framer-motion';
import { PlusIcon, EditIcon, TrashIcon } from '../components/icons/Icons';
import { supabase } from '../lib/supabaseClient';
import { getCurrentMonthName } from '../lib/dateUtils';

const MonthlyTracker: React.FC = () => {
    const today = new Date();
    const currentMonth = today.getMonth();
    const currentYear = today.getFullYear();
    const monthNameDisplay = getCurrentMonthName();

    const [tasks, setTasks] = useState<MonthlyTask[]>([]);
    const [loading, setLoading] = useState(true);
    const [newTaskName, setNewTaskName] = useState('');
    const [editingTask, setEditingTask] = useState<{ id: string; name: string } | null>(null);

    const initializationRef = useRef(false);

    const fetchTasks = async () => {
        try {
            setLoading(true);
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) {
                setLoading(false);
                return;
            }

            const storageKey = `monthly_init_${user.id}_${currentYear}_${currentMonth}`;

            // 1. Cek data bulan ini
            const { data: existingTasks, error: fetchError } = await supabase
                .from('monthly_tasks')
                .select('*')
                .eq('month', currentMonth)
                .eq('year', currentYear)
                .eq('user_id', user.id)
                .order('id', { ascending: true });

            if (fetchError) throw fetchError;

            if (existingTasks && existingTasks.length > 0) {
                setTasks(existingTasks);
                localStorage.setItem(storageKey, 'true');
            } else {
                const isInitializedLocally = localStorage.getItem(storageKey) === 'true';

                if (isInitializedLocally) {
                    setTasks([]);
                } else if (!initializationRef.current) {
                    initializationRef.current = true;
                    
                    // 3. Copy dari bulan sebelumnya atau default
                    const { data: lastTask } = await supabase
                        .from('monthly_tasks')
                        .select('month, year')
                        .eq('user_id', user.id)
                        .order('year', { ascending: false })
                        .order('month', { ascending: false })
                        .limit(1)
                        .maybeSingle();

                    let newTasksToInsert: any[] = [];

                    if (lastTask) {
                        const { data: previousTasks } = await supabase
                           .from('monthly_tasks')
                           .select('task_name')
                           .eq('user_id', user.id)
                           .eq('month', lastTask.month)
                           .eq('year', lastTask.year);
                       
                       if (previousTasks && previousTasks.length > 0) {
                           newTasksToInsert = previousTasks.map(t => ({
                               task_name: t.task_name,
                               is_checked: false,
                               month: currentMonth,
                               year: currentYear,
                               user_id: user.id,
                           }));
                       }
                   }

                    if (newTasksToInsert.length === 0) {
                        newTasksToInsert = DEFAULT_MONTHLY_TASKS.map(task => ({
                            task_name: task.task_name,
                            is_checked: false,
                            month: currentMonth,
                            year: currentYear,
                            user_id: user.id,
                        }));
                    }

                    if (newTasksToInsert.length > 0) {
                        const { data: insertedTasks, error: insertError } = await supabase
                            .from('monthly_tasks')
                            .insert(newTasksToInsert)
                            .select();

                        if (insertError) {
                            console.warn("Insert error:", insertError);
                        } else {
                            setTasks(insertedTasks || []);
                        }
                    }
                    localStorage.setItem(storageKey, 'true');
                    initializationRef.current = false;
                }
            }
        } catch (error) {
            console.error("Error in monthly tracker flow:", error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchTasks();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentMonth, currentYear]);

    const handleAddTask = async (e: React.FormEvent) => {
        e.preventDefault();
        if (newTaskName.trim() === '') return;

        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            const taskToInsert = {
                task_name: newTaskName,
                is_checked: false,
                month: currentMonth,
                year: currentYear,
                user_id: user.id,
            };

            const { data, error } = await supabase.from('monthly_tasks').insert(taskToInsert).select().single();
            if (error) throw error;
            if (data) {
                setTasks(currentTasks => [...currentTasks, data]);
                setNewTaskName('');
                localStorage.setItem(`monthly_init_${user.id}_${currentYear}_${currentMonth}`, 'true');
            }
        } catch (error) {
             console.error("Error adding task:", error);
             alert("Gagal menambahkan tugas.");
        }
    };

    const handleDeleteTask = async (id: string) => {
        try {
            const { error } = await supabase.from('monthly_tasks').delete().eq('id', id);
            if (error) throw error;
            setTasks(currentTasks => currentTasks.filter(task => task.id !== id));
            
            const { data: { user } } = await supabase.auth.getUser();
            if(user) {
                localStorage.setItem(`monthly_init_${user.id}_${currentYear}_${currentMonth}`, 'true');
            }
        } catch (error) {
            console.error("Error deleting task:", error);
        }
    };

    const handleSaveEdit = async () => {
        if (!editingTask) return;
        try {
            const { error } = await supabase.from('monthly_tasks').update({ task_name: editingTask.name }).eq('id', editingTask.id);
            if (error) throw error;
            setTasks(currentTasks => currentTasks.map(task => task.id === editingTask.id ? { ...task, task_name: editingTask.name } : task));
            setEditingTask(null);
        } catch (error) {
            console.error("Error updating task:", error);
        }
    };

    const handleToggle = async (id: string, currentStatus: boolean) => {
        const originalTasks = [...tasks];
        setTasks(currentTasks =>
            currentTasks.map(task =>
                task.id === id ? { ...task, is_checked: !currentStatus } : task
            )
        );

        try {
            const { error } = await supabase
                .from('monthly_tasks')
                .update({ is_checked: !currentStatus })
                .eq('id', id);

            if (error) throw error;
        } catch (error) {
            console.error("Error toggling task:", error);
            setTasks(originalTasks);
        }
    };

    const completedCount = tasks.filter(t => t.is_checked).length;
    const progress = tasks.length > 0 ? (completedCount / tasks.length) * 100 : 0;
    
    if (loading) return <div className="text-center p-4 text-medium-text">Memuat checklist bulanan...</div>;

    return (
        <div className="space-y-6">
            <h1 className="text-3xl font-bold text-light-text tracking-tight">Monthly Checklist</h1>
            
            <Card>
                <div className="flex justify-between items-center mb-2">
                    <h2 className="font-bold">Progress Bulan Ini ({monthNameDisplay})</h2>
                    <span className="font-bold text-primary">{progress.toFixed(0)}%</span>
                </div>
                <ProgressBar progress={progress} />
            </Card>

            <Card>
                 <form onSubmit={handleAddTask} className="flex gap-2 mb-4">
                    <input
                        type="text"
                        value={newTaskName}
                        onChange={(e) => setNewTaskName(e.target.value)}
                        placeholder="Tambah tugas bulanan..."
                        className="flex-grow p-2 rounded bg-dark-accent text-light-text focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                    <button type="submit" className="p-2 bg-primary rounded hover:bg-primary-dark transition-colors text-white"><PlusIcon /></button>
                </form>
                <ul className="space-y-3">
                    <AnimatePresence>
                        {tasks.map((task) => (
                             <motion.li
                                key={task.id}
                                layout
                                initial={{ opacity: 0, y: 20 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, x: -20 }}
                                className="flex items-center p-2 rounded-lg bg-slate-700/50"
                            >
                                <input
                                    type="checkbox"
                                    checked={task.is_checked}
                                    onChange={() => handleToggle(task.id, task.is_checked)}
                                    className="h-6 w-6 rounded border-2 bg-transparent border-primary text-primary focus:ring-primary-dark flex-shrink-0 cursor-pointer"
                                />
                                {editingTask?.id === task.id ? (
                                    <input 
                                        type="text"
                                        value={editingTask.name}
                                        onChange={(e) => setEditingTask({...editingTask, name: e.target.value})}
                                        className="mx-3 flex-1 bg-slate-600 p-1 rounded text-light-text focus:outline-none focus:ring-1 focus:ring-primary"
                                        autoFocus
                                        onBlur={handleSaveEdit}
                                        onKeyDown={e => e.key === 'Enter' && handleSaveEdit()}
                                    />
                                ) : (
                                    <span 
                                        className={`mx-3 flex-1 cursor-pointer ${task.is_checked ? 'line-through text-medium-text' : 'text-light-text'}`}
                                        onClick={() => handleToggle(task.id, task.is_checked)}
                                    >
                                        {task.task_name}
                                    </span>
                                )}
                                 <div className="flex items-center gap-2">
                                    {editingTask?.id === task.id ? (
                                        <button onClick={() => setEditingTask(null)} className="text-red-400 text-sm">Batal</button>
                                    ) : (
                                        <>
                                            <button onClick={() => setEditingTask({id: task.id, name: task.task_name})} className="text-medium-text hover:text-primary-light"><EditIcon /></button>
                                            <button onClick={() => handleDeleteTask(task.id)} className="text-medium-text hover:text-red-500"><TrashIcon /></button>
                                        </>
                                    )}
                                </div>
                            </motion.li>
                        ))}
                    </AnimatePresence>
                    {tasks.length === 0 && <p className="text-center text-medium-text">Tidak ada tugas bulan ini.</p>}
                </ul>
            </Card>
        </div>
    );
};

export default MonthlyTracker;
