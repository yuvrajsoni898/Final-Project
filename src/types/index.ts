export type ExpenseCategory =
  | 'Food'
  | 'Travel'
  | 'Study'
  | 'Entertainment'
  | 'Shopping'
  | 'Bills'
  | 'Health'
  | 'Other';

export type PaymentMethod = 'UPI' | 'Cash' | 'Card';

export interface Profile {
  id: string;
  name: string | null;
  monthly_budget: number;
  currency: string;
  college?: string | null;
  hostel_or_pg?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface Expense {
  id: string;
  user_id: string;
  amount: number;
  description: string;
  title?: string;
  category: ExpenseCategory;
  payment_method: PaymentMethod;
  date: string; // YYYY-MM-DD
  notes?: string;
  created_at?: string;
}

export type IncomeSource =
  | 'Allowance'
  | 'Stipend'
  | 'Freelance'
  | 'Part-Time'
  | 'Scholarship'
  | 'Gift'
  | 'Refund'
  | 'Other';

export const INCOME_SOURCES: IncomeSource[] = [
  'Allowance',
  'Stipend',
  'Freelance',
  'Part-Time',
  'Scholarship',
  'Gift',
  'Refund',
  'Other',
];

export interface Income {
  id: string;
  user_id: string;
  amount: number;
  description: string;
  source: IncomeSource;
  payment_method: PaymentMethod;
  date: string; // YYYY-MM-DD
  notes?: string;
  created_at?: string;
}

export interface CategoryBudget {
  id?: string;
  user_id: string;
  category: ExpenseCategory;
  month_key?: string; // YYYY-MM
  limit_amount: number;
  created_at?: string;
  updated_at?: string;
}

export interface MonthlyBudget {
  id?: string;
  user_id: string;
  month_key: string; // YYYY-MM
  total_budget: number;
  notes?: string;
  created_at?: string;
  updated_at?: string;
}

export interface CategoryMeta {
  name: ExpenseCategory;
  icon: string;
  color: string; // Tailwind color string
  bgColor: string;
  badgeColor: string;
  studentHint: string;
}

export const CATEGORIES: ExpenseCategory[] = [
  'Food',
  'Travel',
  'Study',
  'Entertainment',
  'Shopping',
  'Bills',
  'Health',
  'Other',
];

export const PAYMENT_METHODS: PaymentMethod[] = ['UPI', 'Cash', 'Card'];

export const CATEGORY_DETAILS: Record<ExpenseCategory, CategoryMeta> = {
  Food: {
    name: 'Food',
    icon: 'Utensils',
    color: '#f97316', // Orange
    bgColor: 'bg-orange-500/10 text-orange-600 dark:text-orange-400',
    badgeColor: 'border-orange-500/30 bg-orange-50 dark:bg-orange-950/30 text-orange-700 dark:text-orange-300',
    studentHint: 'Mess extra, canteen chai, Maggi, Swiggy/Zomato treats',
  },
  Travel: {
    name: 'Travel',
    icon: 'Bus',
    color: '#06b6d4', // Cyan
    bgColor: 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400',
    badgeColor: 'border-cyan-500/30 bg-cyan-50 dark:bg-cyan-950/30 text-cyan-700 dark:text-cyan-300',
    studentHint: 'Shared auto, metro card recharge, bus pass, weekend trips',
  },
  Study: {
    name: 'Study',
    icon: 'BookOpen',
    color: '#6366f1', // Indigo
    bgColor: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400',
    badgeColor: 'border-indigo-500/30 bg-indigo-50 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300',
    studentHint: 'Photocopies, printouts, notebooks, exam stationery, course kits',
  },
  Entertainment: {
    name: 'Entertainment',
    icon: 'Gamepad2',
    color: '#ec4899', // Pink
    bgColor: 'bg-pink-500/10 text-pink-600 dark:text-pink-400',
    badgeColor: 'border-pink-500/30 bg-pink-50 dark:bg-pink-950/30 text-pink-700 dark:text-pink-300',
    studentHint: 'OTT group subs, movie tickets, college fest, gaming cafe',
  },
  Shopping: {
    name: 'Shopping',
    icon: 'ShoppingBag',
    color: '#8b5cf6', // Violet
    bgColor: 'bg-violet-500/10 text-violet-600 dark:text-violet-400',
    badgeColor: 'border-violet-500/30 bg-violet-50 dark:bg-violet-950/30 text-violet-700 dark:text-violet-300',
    studentHint: 'Hostel toiletries, clothes, room decor, electronics/chargers',
  },
  Bills: {
    name: 'Bills',
    icon: 'Receipt',
    color: '#14b8a6', // Teal
    bgColor: 'bg-teal-500/10 text-teal-600 dark:text-teal-400',
    badgeColor: 'border-teal-500/30 bg-teal-50 dark:bg-teal-950/30 text-teal-700 dark:text-teal-300',
    studentHint: 'Mobile data recharge, PG Wi-Fi share, room electricity split',
  },
  Health: {
    name: 'Health',
    icon: 'HeartPulse',
    color: '#ef4444', // Red
    bgColor: 'bg-red-500/10 text-red-600 dark:text-red-400',
    badgeColor: 'border-red-500/30 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300',
    studentHint: 'Pharmacy meds, protein supplements, doctor consultation',
  },
  Other: {
    name: 'Other',
    icon: 'HelpCircle',
    color: '#64748b', // Slate
    bgColor: 'bg-slate-500/10 text-slate-600 dark:text-slate-400',
    badgeColor: 'border-slate-500/30 bg-slate-50 dark:bg-slate-950/30 text-slate-700 dark:text-slate-300',
    studentHint: 'Laundry, security deposits, miscellaneous PG contributions',
  },
};

export interface Friend {
  id: string;
  user_id: string;
  name: string;
  upi_id?: string;
  room_or_pg?: string;
  avatar_color?: string;
  phone?: string;
  created_at?: string;
}

export interface SplitMember {
  friend_id: string; // 'you' or friend.id
  friend_name: string;
  share_amount: number;
  is_settled: boolean;
}

export interface SplitExpense {
  id: string;
  user_id: string;
  title: string;
  total_amount: number;
  category: ExpenseCategory;
  paid_by: string; // 'you' or friend.id
  paid_by_name: string;
  date: string; // YYYY-MM-DD
  receipt_url?: string; // base64 or image url
  notes?: string;
  members: SplitMember[];
  created_at?: string;
}

export type ReceiptFileType = 'image/jpeg' | 'image/png' | 'application/pdf';

export interface ExpenseReceipt {
  id: string;
  expense_id: string;
  user_id: string;
  storage_path: string;
  original_filename: string;
  file_type: ReceiptFileType;
  file_size: number;
  description?: string;
  uploaded_at: string;
  // Used strictly in local/demo sandbox mode when Supabase Storage is inactive
  local_data_url?: string;
}

export interface SavingsGoal {
  id: string;
  user_id: string;
  title: string;
  category: string;
  target_amount: number;
  current_amount: number;
  target_date: string; // YYYY-MM-DD
  notes?: string;
  created_at?: string;
  updated_at?: string;
}

export type RecurringFrequency = 'weekly' | 'monthly' | 'yearly';

export interface RecurringExpense {
  id: string;
  user_id: string;
  description: string;
  amount: number;
  category: ExpenseCategory;
  payment_method: PaymentMethod;
  frequency: RecurringFrequency;
  next_due_date: string; // YYYY-MM-DD
  is_active: boolean;
  notes?: string;
  created_at?: string;
  updated_at?: string;
}

export interface DashboardWidgetPrefs {
  charts: boolean;
  budgetProgress: boolean;
  goals: boolean;
  recurring: boolean;
  timeline: boolean;
  studentSummary: boolean;
  smartAddInsights: boolean;
}
