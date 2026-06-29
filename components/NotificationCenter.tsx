import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { supabase } from '../lib/supabaseClient';

export interface AppNotification {
    id: string;
    title: string;
    message: string;
    type: 'info' | 'success' | 'warning' | 'error';
    is_read: boolean;
    created_at: string;
}

const NotificationCenter: React.FC = () => {
    const [isOpen, setIsOpen] = useState(false);
    const [notifications, setNotifications] = useState<AppNotification[]>([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const dropdownRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        fetchNotifications();
        
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const fetchNotifications = async () => {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        // Try fetching from Supabase
        const { data, error } = await supabase
            .from('notifications')
            .select('*')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false })
            .limit(20);

        if (!error && data) {
            setNotifications(data);
            setUnreadCount(data.filter(n => !n.is_read).length);
        } else {
            // Fallback to localStorage if table doesn't exist
            const localNotifs = JSON.parse(localStorage.getItem('local_notifications') || '[]');
            setNotifications(localNotifs);
            setUnreadCount(localNotifs.filter((n: any) => !n.is_read).length);
        }
    };

    const markAsRead = async (id: string) => {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        // Optimistic update
        setNotifications(prev => prev.map(n => n.id === id ? { ...n, is_read: true } : n));
        setUnreadCount(prev => Math.max(0, prev - 1));

        const { error } = await supabase.from('notifications').update({ is_read: true }).eq('id', id);
        if (error) {
            // Fallback to local
            const localNotifs = JSON.parse(localStorage.getItem('local_notifications') || '[]');
            const updated = localNotifs.map((n: any) => n.id === id ? { ...n, is_read: true } : n);
            localStorage.setItem('local_notifications', JSON.stringify(updated));
        }
    };

    const markAllAsRead = async () => {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
        setUnreadCount(0);

        const { error } = await supabase.from('notifications').update({ is_read: true }).eq('user_id', user.id).eq('is_read', false);
        if (error) {
            const localNotifs = JSON.parse(localStorage.getItem('local_notifications') || '[]');
            const updated = localNotifs.map((n: any) => ({ ...n, is_read: true }));
            localStorage.setItem('local_notifications', JSON.stringify(updated));
        }
    };

    return (
        <div className="relative" ref={dropdownRef}>
            <button 
                onClick={() => { setIsOpen(!isOpen); if (!isOpen) fetchNotifications(); }}
                className="relative p-2 text-slate-300 hover:text-white hover:bg-slate-800 rounded-full transition-colors"
            >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                </svg>
                {unreadCount > 0 && (
                    <span className="absolute top-1 right-1 w-4 h-4 bg-primary text-white text-[10px] font-bold flex items-center justify-center rounded-full border-2 border-dark">
                        {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                )}
            </button>

            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 10, scale: 0.95 }}
                        transition={{ duration: 0.2 }}
                        className="absolute right-0 mt-2 w-80 sm:w-96 bg-slate-800 border border-slate-700 rounded-xl shadow-2xl overflow-hidden z-50"
                    >
                        <div className="p-4 border-b border-slate-700 flex items-center justify-between bg-slate-800/50">
                            <h3 className="font-bold text-white">Notifikasi</h3>
                            {unreadCount > 0 && (
                                <button onClick={markAllAsRead} className="text-xs text-primary hover:text-primary-light transition-colors">
                                    Tandai semua dibaca
                                </button>
                            )}
                        </div>
                        <div className="max-h-96 overflow-y-auto custom-scrollbar">
                            {notifications.length === 0 ? (
                                <div className="p-8 text-center text-slate-400 flex flex-col items-center">
                                    <svg className="w-12 h-12 mb-3 opacity-20" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" /></svg>
                                    <p className="text-sm">Belum ada notifikasi</p>
                                </div>
                            ) : (
                                <div className="divide-y divide-slate-700/50">
                                    {notifications.map(notif => (
                                        <div 
                                            key={notif.id} 
                                            onClick={() => !notif.is_read && markAsRead(notif.id)}
                                            className={`p-4 hover:bg-slate-700/30 transition-colors cursor-pointer flex gap-3 ${!notif.is_read ? 'bg-slate-700/10' : ''}`}
                                        >
                                            <div className={`shrink-0 w-2 h-2 mt-1.5 rounded-full ${!notif.is_read ? 'bg-primary' : 'bg-transparent'}`} />
                                            <div className="flex-1">
                                                <h4 className={`text-sm font-medium ${!notif.is_read ? 'text-white' : 'text-slate-300'}`}>{notif.title}</h4>
                                                <p className="text-xs text-slate-400 mt-1 leading-relaxed">{notif.message}</p>
                                                <span className="text-[10px] text-slate-500 mt-2 block">
                                                    {new Date(notif.created_at).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                                                </span>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

export default NotificationCenter;
