
export type Page = 'dashboard' | 'productivity' | 'finance' | 'business' | 'wallet' | 'reports' | 'create_user' | 'settings' | 'debt';

export interface Task {
  id: string;
  user_id: string;
  task_name: string;
  is_checked: boolean;
}

export interface DailyTask extends Task {
  date: string; 
}

export interface DailyTaskTemplate {
  id: string;
  user_id: string;
  task_name: string;
  reminder_time?: string;
  created_at: string;
}

export interface WeeklyTask extends Task {
  week_number: number;
  year: number;
}

export interface MonthlyTask extends Task {
  month: number;
  year: number;
}

export interface WalletAccount {
  id: string;
  user_id: string;
  name: string;
  balance: number;
  is_archived?: boolean;
  created_at: string;
}

export interface WalletHistory {
    user_id: string;
    date: string; // YYYY-MM-DD
    total_balance: number;
}

export type FinanceType = 'income' | 'expense';
export type FinanceCategory = string;

export interface FinanceCategoryWithBudget {
    id: string;
    user_id: string;
    name: FinanceCategory;
    budget: number; // Legacy budget (default)
}

export interface MonthlyBudget {
    id: string;
    user_id: string;
    category_id: string;
    month: number;
    year: number;
    amount: number;
    calendar_type: 'gregorian' | 'hijri';
    created_at?: string;
}

export interface FinanceRecord {
  id: string;
  user_id: string;
  date: string;
  type: FinanceType;
  category: FinanceCategory;
  amount: number;
  notes: string;
  wallet_account_id: string;
  is_unbudgeted?: boolean;
  created_at: string;
}

export type BusinessType = 'income' | 'expense';
export type BusinessName = string;

export interface Business {
  id: string;
  user_id: string;
  name: BusinessName;
}

export interface BusinessRecord {
  id: string;
  user_id: string;
  date: string;
  business_name: BusinessName;
  type: BusinessType;
  amount: number;
  notes: string;
  wallet_account_id: string;
  created_at: string;
}

export interface Todo {
    id: string;
    user_id: string;
    text: string;
    is_completed: boolean;
    due_date?: string;
    reminder_time?: string;
    agenda?: string;
    created_at: string;
}

export interface Idea {
    id: string;
    user_id: string;
    title: string;
    description: string;
    is_checked: boolean;
    created_at: string;
}

export interface Agenda {
    id: string;
    user_id: string;
    name: string;
    created_at: string;
}

export interface UnifiedTransaction {
    id: string;
    date: string;
    type: 'income' | 'expense';
    category: string;
    amount: number;
    notes: string;
    source: 'personal' | 'business';
    wallet_account_id: string;
    wallet_name: string;
    created_at: string;
}

export type DebtType = 'payable' | 'receivable';

export interface Debt {
    id: string;
    user_id: string;
    person_name: string;
    type: DebtType;
    amount: number;
    remaining_amount: number;
    due_date: string | null;
    notes: string;
    status: 'active' | 'paid';
    created_at: string;
}

export interface DebtPayment {
    id: string;
    debt_id: string;
    amount: number;
    date: string;
    wallet_account_id: string | null;
    created_at: string;
}

export interface WalletTransfer {
    id: string;
    user_id: string;
    from_account_id: string;
    to_account_id: string;
    amount: number;
    created_at: string;
}

export interface ScheduleTimeBlock {
  id: string;
  user_id: string;
  block_name: string;
  order_index: number;
  notification_time?: string;
  created_at: string;
}

export interface WeeklySchedule {
  id: string;
  user_id: string;
  time_block_id: string;
  day_of_week: number;
  activity_name: string;
  category_color?: string;
  created_at: string;
}

export interface DailyScheduleLog {
  id: string;
  user_id: string;
  schedule_id: string;
  date: string;
  is_completed: boolean;
  created_at: string;
}
