import { supabase } from './supabaseClient';

export const saveNotification = async (title: string, message: string, type: 'info' | 'success' | 'warning' | 'error' = 'info') => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const notif = {
        user_id: user.id,
        title,
        message,
        type,
        is_read: false,
        created_at: new Date().toISOString()
    };

    const { error } = await supabase.from('notifications').insert(notif);
    
    if (error) {
        // Fallback to localStorage if table doesn't exist
        const localNotifs = JSON.parse(localStorage.getItem('local_notifications') || '[]');
        localNotifs.unshift({ ...notif, id: Math.random().toString(36).substring(2, 9) });
        // Keep only last 50
        if (localNotifs.length > 50) localNotifs.length = 50;
        localStorage.setItem('local_notifications', JSON.stringify(localNotifs));
    }
};
