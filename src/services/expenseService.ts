import { supabase, isSupabaseConfigured } from '../lib/supabase';
import type { Expense, CategoryBudget, ExpenseCategory, PaymentMethod } from '../types';
import { toLocalDateString } from '../utils/formatters';
import { budgetService, getCurrentMonthKey } from './budgetService';
import { receiptService } from './receiptService';

function getDaysAgoStr(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return toLocalDateString(d);
}

const INITIAL_DEMO_EXPENSES: Expense[] = [
  {
    id: 'demo-2',
    user_id: 'demo-student-user',
    amount: 45,
    description: 'Canteen Chai & Bun Maska',
    category: 'Food',
    payment_method: 'UPI',
    date: getDaysAgoStr(0),
    created_at: new Date().toISOString(),
  },
  {
    id: 'demo-1',
    user_id: 'demo-student-user',
    amount: 120,
    description: 'Mess Special Thali with sweets',
    category: 'Food',
    payment_method: 'UPI',
    date: getDaysAgoStr(1),
    created_at: new Date(Date.now() - 86400000).toISOString(),
  },
  {
    id: 'demo-3',
    user_id: 'demo-student-user',
    amount: 35,
    description: 'Shared Auto to Metro station',
    category: 'Travel',
    payment_method: 'Cash',
    date: getDaysAgoStr(2),
    created_at: new Date(Date.now() - 2 * 86400000).toISOString(),
  },
  {
    id: 'demo-4',
    user_id: 'demo-student-user',
    amount: 50,
    description: 'Photocopy Engineering Notes',
    category: 'Study',
    payment_method: 'UPI',
    date: getDaysAgoStr(3),
    created_at: new Date(Date.now() - 3 * 86400000).toISOString(),
  },
  {
    id: 'demo-5',
    user_id: 'demo-student-user',
    amount: 299,
    description: 'Mobile 1.5GB Data Recharge',
    category: 'Bills',
    payment_method: 'UPI',
    date: getDaysAgoStr(5),
    created_at: new Date(Date.now() - 5 * 86400000).toISOString(),
  },
  {
    id: 'demo-6',
    user_id: 'demo-student-user',
    amount: 60,
    description: 'Late Night Maggi with wingmates',
    category: 'Food',
    payment_method: 'UPI',
    date: getDaysAgoStr(6),
    created_at: new Date(Date.now() - 6 * 86400000).toISOString(),
  },
];

function isLocalUser(userId?: string): boolean {
  if (!userId) return true;
  return !isSupabaseConfigured() || userId === 'demo-student-user' || userId.startsWith('local_');
}

function getExpensesKey(userId: string): string {
  return userId === 'demo-student-user'
    ? 'pocketpilot_demo_expenses'
    : `pocketpilot_expenses_${userId}`;
}

function sortExpensesDesc(list: Expense[]): Expense[] {
  return [...list].sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return (b.created_at || '').localeCompare(a.created_at || '');
  });
}

function getLocalExpenses(userId: string): Expense[] {
  const key = getExpensesKey(userId);
  const saved = localStorage.getItem(key);
  if (saved) {
    try {
      const parsed = JSON.parse(saved) as Expense[];
      return sortExpensesDesc(parsed);
    } catch (e) {
      console.warn(e);
    }
  }
  if (userId === 'demo-student-user') {
    const sorted = sortExpensesDesc(INITIAL_DEMO_EXPENSES);
    localStorage.setItem(key, JSON.stringify(sorted));
    return sorted;
  }
  localStorage.setItem(key, JSON.stringify([]));
  return [];
}

function saveLocalExpenses(userId: string, list: Expense[]) {
  localStorage.setItem(getExpensesKey(userId), JSON.stringify(sortExpensesDesc(list)));
}

const EXPENSE_COLUMNS =
  'id, user_id, amount, description, category, payment_method, date, notes, created_at';

export const expenseService = {
  // Fetch all expenses for a user
  async getExpenses(userId: string): Promise<{ data: Expense[] | null; error: Error | null }> {
    if (isLocalUser(userId)) {
      return { data: getLocalExpenses(userId), error: null };
    }

    try {
      const { data, error } = await supabase
        .from('expenses')
        .select(EXPENSE_COLUMNS)
        .eq('user_id', userId)
        .order('date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(2000);

      if (error) throw error;
      return { data: (data as Expense[]) || [], error: null };
    } catch (err) {
      return { data: null, error: err as Error };
    }
  },

  // Add new expense
  async addExpense(expense: {
    user_id: string;
    amount: number;
    description: string;
    title?: string;
    category: ExpenseCategory;
    payment_method: PaymentMethod;
    date: string;
    notes?: string;
  }): Promise<{ data: Expense | null; error: Error | null }> {
    if (isLocalUser(expense.user_id)) {
      const list = getLocalExpenses(expense.user_id);
      const newExp: Expense = {
        id: 'exp-' + Math.random().toString(36).substring(2, 10),
        ...expense,
        created_at: new Date().toISOString(),
      };
      saveLocalExpenses(expense.user_id, [newExp, ...list]);
      return { data: newExp, error: null };
    }

    try {
      const rowData = {
        user_id: expense.user_id,
        amount: expense.amount,
        description: (expense.title || expense.description).trim(),
        category: expense.category,
        payment_method: expense.payment_method,
        date: expense.date,
        ...(expense.notes ? { notes: expense.notes.trim() } : {}),
      };

      const { data, error } = await supabase
        .from('expenses')
        .insert([rowData])
        .select()
        .single();

      if (error) throw error;
      return { data: data as Expense, error: null };
    } catch (err) {
      return { data: null, error: err as Error };
    }
  },

  // Update existing expense
  async updateExpense(
    id: string,
    updates: Partial<Omit<Expense, 'id' | 'user_id' | 'created_at'>>,
    userId?: string
  ): Promise<{ data: Expense | null; error: Error | null }> {
    if (
      !isSupabaseConfigured() ||
      isLocalUser(userId) ||
      id.startsWith('demo-') ||
      id.startsWith('exp-')
    ) {
      const targetUserId = userId || 'demo-student-user';
      const list = getLocalExpenses(targetUserId);
      const idx = list.findIndex((e) => e.id === id);
      if (idx !== -1) {
        list[idx] = { ...list[idx], ...updates };
        saveLocalExpenses(targetUserId, list);
        return { data: list[idx], error: null };
      }
      return { data: null, error: new Error('Expense record not found') };
    }

    try {
      let query = supabase.from('expenses').update(updates).eq('id', id);
      if (userId) {
        query = query.eq('user_id', userId);
      }
      const { data, error } = await query.select().single();

      if (error) throw error;
      return { data: data as Expense, error: null };
    } catch (err) {
      return { data: null, error: err as Error };
    }
  },

  // Delete expense (also cleans up any attached receipt files in private Storage)
  async deleteExpense(id: string, userId?: string): Promise<{ error: Error | null }> {
    await receiptService.deleteReceiptsForExpense(id, userId);

    if (
      !isSupabaseConfigured() ||
      isLocalUser(userId) ||
      id.startsWith('demo-') ||
      id.startsWith('exp-')
    ) {
      const targetUserId = userId || 'demo-student-user';
      const list = getLocalExpenses(targetUserId).filter((e) => e.id !== id);
      saveLocalExpenses(targetUserId, list);
      return { error: null };
    }

    try {
      let query = supabase.from('expenses').delete().eq('id', id);
      if (userId) {
        query = query.eq('user_id', userId);
      }
      const { error } = await query;
      if (error) throw error;
      return { error: null };
    } catch (err) {
      return { error: err as Error };
    }
  },

  // Fetch category budgets (current month)
  async getCategoryBudgets(
    userId: string
  ): Promise<{ data: CategoryBudget[] | null; error: Error | null }> {
    return budgetService.getCategoryBudgetsForMonth(userId, getCurrentMonthKey());
  },

  // Upsert category budget limit (current month)
  async setCategoryBudget(
    userId: string,
    category: ExpenseCategory,
    limitAmount: number
  ): Promise<{ data: CategoryBudget | null; error: Error | null }> {
    const monthKey = getCurrentMonthKey();
    if (isLocalUser(userId)) {
      const existing = await budgetService.getCategoryBudgetsForMonth(userId, monthKey);
      const list = (existing.data || []).map((b) => ({
        category: b.category,
        limit_amount: b.category === category ? limitAmount : Number(b.limit_amount),
      }));
      if (!list.some((b) => b.category === category)) {
        list.push({ category, limit_amount: limitAmount });
      }
      const res = await budgetService.setAllCategoryBudgetsForMonth(userId, monthKey, list);
      if (res.error) return { data: null, error: res.error };
      return {
        data: {
          user_id: userId,
          category,
          month_key: monthKey,
          limit_amount: limitAmount,
        },
        error: null,
      };
    }

    try {
      const { data, error } = await supabase
        .from('category_budgets')
        .upsert(
          {
            user_id: userId,
            category,
            month_key: monthKey,
            limit_amount: limitAmount,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id, category, month_key' }
        )
        .select()
        .single();

      if (error) throw error;
      return { data: data as CategoryBudget, error: null };
    } catch (err) {
      return { data: null, error: err as Error };
    }
  },

  // Batch update category budgets (current month)
  async setAllCategoryBudgets(
    userId: string,
    budgets: { category: ExpenseCategory; limit_amount: number }[]
  ): Promise<{ error: Error | null }> {
    return budgetService.setAllCategoryBudgetsForMonth(userId, getCurrentMonthKey(), budgets);
  },
};
