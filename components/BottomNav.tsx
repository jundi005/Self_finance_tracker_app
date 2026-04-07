
import React, { useEffect, useState } from 'react';
import { Page } from '../types';
import { XIcon, LogoIcon } from './icons/Icons';
import { motion, AnimatePresence } from 'framer-motion';
import { supabase } from '../lib/supabaseClient';
import { ADMIN_EMAIL } from '../constants';

interface SidebarProps {
  activePage: Page;
  setActivePage: (page: Page) => void;
  isOpen: boolean;
  setIsOpen: (isOpen: boolean) => void;
}

interface UserProfile {
    name: string;
    email: string;
    avatarUrl?: string;
}

const NavItem: React.FC<{
  label: string;
  isActive: boolean;
  onClick: () => void;
}> = ({ label, isActive, onClick }) => (
  <button
    onClick={onClick}
    className={`flex items-center w-full p-2.5 md:p-3 my-1 rounded-lg transition-all duration-200 ${
      isActive 
        ? 'bg-primary/20 text-primary font-bold' 
        : 'text-medium-text hover:bg-slate-700/50 hover:text-primary-light'
    }`}
  >
    <span className="text-sm md:text-base">{label}</span>
  </button>
);

const Sidebar: React.FC<SidebarProps> = ({ activePage, setActivePage, isOpen, setIsOpen }) => {
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isProductivityOpen, setIsProductivityOpen] = useState(
      ['daily', 'weekly', 'monthly'].includes(activePage)
  );

  useEffect(() => {
    const getUserProfile = async () => {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
            setUserProfile({
                name: user.user_metadata?.full_name || 'User',
                email: user.email || '',
                avatarUrl: user.user_metadata?.avatar_url
            });
        }
    };
    getUserProfile();
    
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
       if (event === 'USER_UPDATED' && session?.user) {
           setUserProfile({
                name: session.user.user_metadata?.full_name || 'User',
                email: session.user.email || '',
                avatarUrl: session.user.user_metadata?.avatar_url
           });
       }
    });

    return () => subscription.unsubscribe();
  }, []);

  const navItems = [
    { page: 'dashboard', label: 'Dashboard' },
    { 
        isGroup: true, 
        label: 'Produktifitas',
        items: [
            { page: 'daily', label: 'Daily Checklist' },
            { page: 'weekly', label: 'Weekly Tracker' },
            { page: 'monthly', label: 'Monthly Tracker' },
        ]
    },
    { page: 'todolist', label: 'To-Do List' },
    { page: 'finance', label: 'Finance' },
    { page: 'debt', label: 'Hutang Piutang' },
    { page: 'business', label: 'Business' },
    { page: 'wallet', label: 'Wallet' },
    { page: 'reports', label: 'Reports' },
    { page: 'settings', label: 'Settings' },
  ];

  const handleNavClick = (page: Page) => {
    setActivePage(page);
    if(window.innerWidth < 768) {
        setIsOpen(false);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
  }

  const sidebarVariants = {
    open: { x: 0 },
    closed: { x: "-100%" },
  };

  const backdropVariants = {
    open: { opacity: 1, pointerEvents: 'auto' as const },
    closed: { opacity: 0, pointerEvents: 'none' as const },
  };

  const SidebarContent = () => (
    <div className="p-3 md:p-4 flex flex-col h-full">
        <div className="relative mb-4 md:mb-6 border-b border-slate-700 pb-4 md:pb-6">
          <div className="flex flex-col items-center pt-2">
            <div className="w-16 h-16 md:w-20 md:h-20 rounded-full overflow-hidden mb-2 md:mb-3 bg-slate-800 flex items-center justify-center relative">
                {userProfile?.avatarUrl ? (
                    <img src={userProfile.avatarUrl} alt="Profile" className="w-full h-full object-cover" />
                ) : (
                    <div className="text-2xl md:text-3xl font-bold text-primary-light">
                        {userProfile?.name ? userProfile.name.charAt(0).toUpperCase() : <LogoIcon />}
                    </div>
                )}
            </div>
            <h1 className="text-base md:text-lg font-bold text-light-text text-center leading-tight px-2 truncate w-full">
                {userProfile?.name || 'Self Finance Tracker'}
            </h1>
             <p className="text-[10px] md:text-xs text-medium-text mt-1 text-center max-w-full truncate px-2">
                {userProfile?.email}
            </p>
          </div>
          <button className="md:hidden absolute top-0 right-0 p-1 text-medium-text hover:text-white" onClick={() => setIsOpen(false)}>
            <XIcon />
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto custom-scrollbar">
          {navItems.map((item, index) => {
              if (item.isGroup) {
                  const isAnyChildActive = item.items?.some(child => child.page === activePage);
                  return (
                      <div key={index} className="my-1">
                          <button
                              onClick={() => setIsProductivityOpen(!isProductivityOpen)}
                              className={`flex items-center justify-between w-full p-2.5 md:p-3 rounded-lg transition-all duration-200 ${
                                  isAnyChildActive || isProductivityOpen
                                  ? 'bg-slate-800 text-light-text font-bold' 
                                  : 'text-medium-text hover:bg-slate-700/50 hover:text-primary-light'
                              }`}
                          >
                              <span className="text-sm md:text-base">{item.label}</span>
                              <svg 
                                  className={`w-4 h-4 transition-transform duration-200 ${isProductivityOpen ? 'rotate-180' : ''}`} 
                                  fill="none" stroke="currentColor" viewBox="0 0 24 24"
                              >
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                              </svg>
                          </button>
                          <AnimatePresence>
                              {isProductivityOpen && (
                                  <motion.div
                                      initial={{ height: 0, opacity: 0 }}
                                      animate={{ height: 'auto', opacity: 1 }}
                                      exit={{ height: 0, opacity: 0 }}
                                      className="overflow-hidden ml-4 mt-1 border-l border-slate-700 pl-2"
                                  >
                                      {item.items?.map(child => (
                                          <NavItem
                                              key={child.page}
                                              label={child.label}
                                              isActive={activePage === child.page}
                                              onClick={() => handleNavClick(child.page as Page)}
                                          />
                                      ))}
                                  </motion.div>
                              )}
                          </AnimatePresence>
                      </div>
                  );
              }

              return (
                  <NavItem
                    key={item.page}
                    label={item.label as string}
                    isActive={activePage === item.page}
                    onClick={() => handleNavClick(item.page as Page)}
                  />
              );
          })}
          
          {userProfile?.email === ADMIN_EMAIL && (
               <div className="border-t border-slate-700 my-2 pt-2">
                    <NavItem 
                        label="Add User"
                        isActive={activePage === 'create_user'}
                        onClick={() => handleNavClick('create_user' as Page)}
                    />
               </div>
          )}
        </nav>
        <div className="pt-3 md:pt-4 border-t border-slate-700 mt-2">
            <button
                onClick={handleLogout}
                className="flex items-center w-full p-2.5 md:p-3 rounded-lg transition-all duration-200 text-medium-text hover:bg-red-500/20 hover:text-red-400"
            >
                <span className="text-sm md:text-base">Logout</span>
            </button>
        </div>
    </div>
  );

  return (
    <>
      <AnimatePresence>
        {isOpen && (
            <>
                <motion.div
                    variants={backdropVariants}
                    initial="closed"
                    animate="open"
                    exit="closed"
                    onClick={() => setIsOpen(false)}
                    className="fixed inset-0 bg-black/60 z-40 md:hidden backdrop-blur-sm"
                />
                <motion.aside
                    variants={sidebarVariants}
                    initial="closed"
                    animate="open"
                    exit="closed"
                    transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                    className="fixed top-0 left-0 h-full w-60 bg-dark-accent shadow-2xl z-50 md:hidden border-r border-slate-700"
                >
                    <SidebarContent />
                </motion.aside>
            </>
        )}
      </AnimatePresence>
      
      <aside className="hidden md:block w-64 bg-dark-accent h-screen sticky top-0 overflow-hidden border-r border-slate-800">
        <SidebarContent />
      </aside>
    </>
  );
};

export default Sidebar;
