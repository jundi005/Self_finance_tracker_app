
import React, { useState, useEffect } from 'react';
import { Todo } from '../types';
import Card from '../components/Card';
import { motion, AnimatePresence } from 'framer-motion';
import { PlusIcon, EditIcon, TrashIcon } from '../components/icons/Icons';
import { supabase } from '../lib/supabaseClient';
import { getFormattedDate } from '../lib/dateUtils';

const TodoList: React.FC = () => {
    const [todos, setTodos] = useState<Todo[]>([]);
    const [loading, setLoading] = useState(true);
    const [newTodoText, setNewTodoText] = useState('');
    const [dueDate, setDueDate] = useState('');
    const [reminderTime, setReminderTime] = useState('');
    const [editingTodo, setEditingTodo] = useState<Todo | null>(null);
    const [notificationPermission, setNotificationPermission] = useState(Notification.permission);

    useEffect(() => {
        if (Notification.permission === 'default') {
            Notification.requestPermission().then(setNotificationPermission);
        }
        
        const fetchTodos = async () => {
            setLoading(true);
            const { data, error } = await supabase.from('todos').select('*').order('created_at', { ascending: false });
            if (error) console.error(error);
            else setTodos(data || []);
            setLoading(false);
        };
        fetchTodos();
    }, []);

    const handleAddTodo = async (e: React.FormEvent) => {
        e.preventDefault();
        if (newTodoText.trim() === '') return;

        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
            alert("Sesi Anda telah berakhir. Silakan login kembali.");
            return;
        }

        const todoToInsert = {
            text: newTodoText.trim(),
            is_completed: false,
            due_date: dueDate || null,
            reminder_time: reminderTime || null,
            user_id: user.id,
        };

        const { data: newTodo, error } = await supabase.from('todos').insert(todoToInsert).select().single();
        if (error) {
            console.error(error);
            return;
        }

        setTodos(prev => [newTodo, ...prev]);

        if (newTodo.due_date && newTodo.reminder_time && notificationPermission === 'granted') {
            const reminderDateTime = new Date(`${newTodo.due_date}T${newTodo.reminder_time}`);
            const delay = reminderDateTime.getTime() - Date.now();
            if (delay > 0) {
                setTimeout(() => {
                    new Notification('Pengingat Tugas', {
                        body: newTodo.text,
                    });
                }, delay);
            }
        }

        setNewTodoText('');
        setDueDate('');
        setReminderTime('');
    };

    const handleToggleComplete = async (id: string, is_completed: boolean) => {
        const { error } = await supabase.from('todos').update({ is_completed: !is_completed }).eq('id', id);
        if (error) console.error(error);
        else setTodos(prev => prev.map(todo => todo.id === id ? { ...todo, is_completed: !is_completed } : todo));
    };

    const handleDeleteTodo = async (id: string) => {
        const { error } = await supabase.from('todos').delete().eq('id', id);
        if (error) console.error(error);
        else setTodos(prev => prev.filter(todo => todo.id !== id));
    };

    const handleUpdateTodo = async () => {
        if (!editingTodo || !editingTodo.text.trim()) return;
        const { text, due_date, reminder_time } = editingTodo;
        const { error } = await supabase.from('todos').update({ text, due_date, reminder_time }).eq('id', editingTodo.id);
        if (error) console.error(error);
        else setTodos(prev => prev.map(todo => todo.id === editingTodo.id ? editingTodo : todo));
        setEditingTodo(null);
    };

    if (loading) return <p>Loading todos...</p>;

    return (
        <div className="space-y-6">
            <h1 className="text-3xl font-bold">To-Do List</h1>

            {notificationPermission !== 'granted' && (
                <Card className="bg-yellow-900/50 border-yellow-700">
                    <p className="text-yellow-300">
                        Izinkan notifikasi untuk mendapatkan pengingat tugas. 
                        <button onClick={() => Notification.requestPermission().then(setNotificationPermission)} className="font-bold underline ml-2">Izinkan</button>
                    </p>
                </Card>
            )}

            <Card>
                <form onSubmit={handleAddTodo} className="space-y-4">
                    <h2 className="text-lg font-semibold">Tambah Tugas Baru</h2>
                    <input
                        type="text"
                        value={newTodoText}
                        onChange={e => setNewTodoText(e.target.value)}
                        placeholder="Apa yang perlu kamu lakukan?"
                        className="w-full p-2 rounded bg-dark-accent focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <input
                            type="date"
                            value={dueDate}
                            onChange={e => setDueDate(e.target.value)}
                            className="w-full p-2 rounded bg-dark-accent focus:outline-none focus:ring-2 focus:ring-primary"
                        />
                        <input
                            type="time"
                            value={reminderTime}
                            onChange={e => setReminderTime(e.target.value)}
                            className="w-full p-2 rounded bg-dark-accent focus:outline-none focus:ring-2 focus:ring-primary"
                        />
                    </div>
                    <button type="submit" className="w-full p-3 bg-primary hover:bg-primary-dark rounded-lg font-bold transition-colors flex items-center justify-center gap-2">
                        <PlusIcon /> Tambah Tugas
                    </button>
                </form>
            </Card>

            <Card>
                <h2 className="text-lg font-semibold mb-4">Daftar Tugas</h2>
                <ul className="space-y-3">
                    <AnimatePresence>
                        {todos.map(todo => (
                            <motion.li
                                key={todo.id}
                                layout
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, x: -20 }}
                                className="flex items-center p-3 rounded-lg bg-slate-700/50"
                            >
                                <input
                                    type="checkbox"
                                    checked={todo.is_completed}
                                    onChange={() => handleToggleComplete(todo.id, todo.is_completed)}
                                    className="h-6 w-6 rounded border-2 bg-transparent border-primary text-primary focus:ring-primary-dark flex-shrink-0"
                                />
                                {editingTodo?.id === todo.id ? (
                                    <input 
                                        type="text"
                                        value={editingTodo.text}
                                        onChange={(e) => setEditingTodo({...editingTodo, text: e.target.value})}
                                        className="mx-3 flex-1 bg-slate-600 p-1 rounded"
                                        onBlur={handleUpdateTodo}
                                        onKeyDown={(e) => e.key === 'Enter' && handleUpdateTodo()}
                                        autoFocus
                                    />
                                ) : (
                                    <div className="mx-3 flex-1">
                                        <span className={`${todo.is_completed ? 'line-through text-medium-text' : 'text-light-text'}`}>
                                            {todo.text}
                                        </span>
                                        {todo.due_date && (
                                            <p className="text-xs text-primary-light mt-1">
                                                Tenggat: {getFormattedDate(todo.due_date, 'medium')} {todo.reminder_time}
                                            </p>
                                        )}
                                    </div>
                                )}
                                <div className="flex items-center gap-2">
                                    <button onClick={() => setEditingTodo(todo)} className="text-medium-text hover:text-primary-light"><EditIcon /></button>
                                    <button onClick={() => handleDeleteTodo(todo.id)} className="text-medium-text hover:text-red-500"><TrashIcon /></button>
                                </div>
                            </motion.li>
                        ))}
                    </AnimatePresence>
                    {todos.length === 0 && !loading && <p className="text-center text-medium-text">Belum ada tugas. Saatnya produktif!</p>}
                </ul>
            </Card>
        </div>
    );
};

export default TodoList;
