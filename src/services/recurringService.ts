import { supabase, isSupabaseConfigured } from '../lib/supabase';
import type {
  ExpenseCategory,
  PaymentMethod,
  RecurringExpense,
  RecurringFrequency,
} from '../types';
import { expenseService } from './expenseService';
import { parseLocalDate, toLocalDateString } from '../utils/formatters';

function isLocalUser(userId?: string): boolean {
  if (!userId) return true;
  return !isSupabaseConfigured() || userId === 'demo-student-user' || userId.startsWith('local_');
}

function getRecurringKey(userId: string): string {
  return userId === 'demo-student-user'
    ? 'pocketpilot_demo_recurring'
    : `pocketpilot_recurring_${userId}`;
}

function getDaysOffsetDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return toLocalDateString(d);
}

const INITIAL_DEMO_RECURRING: RecurringExpense[] = [
  {
    id: 'rec-demo-1',
    user_id: 'demo-student-user',
    description: 'Hostel Wi-Fi Fiber Share',
    amount: 450,
    category: 'Bills',
    payment_method: 'UPI',
    frequency: 'monthly',
    next_due_date: getDaysOffsetDate(3),
    is_active: true,
    notes: 'Shared 4-way with wingmates',
    created_at: new Date().toISOString(),
  },
  {
    id: 'rec-demo-2',
    user_id: 'demo-student-user',
    description: 'Spotify Student Plan',
    amount: 59,
    category: 'Entertainment',
    payment_method: 'UPI',
    frequency: 'monthly',
    next_due_date: getDaysOffsetDate(11),
    is_active: true,
    notes: 'Monthly auto-debit',
    created_at: new Date().toISOString(),
  },
];

function getLocalRecurring(userId: string): RecurringExpense[] {
  const key = getRecurringKey(userId);
  const raw = localStorage.getItem(key);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as RecurringExpense[];
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // ignore
    }
  }
  if (userId === 'demo-student-user') {
    localStorage.setItem(key, JSON.stringify(INITIAL_DEMO_RECURRING));
    return INITIAL_DEMO_RECURRING;
  }
  localStorage.setItem(key, JSON.stringify([]));
  return [];
}

function saveLocalRecurring(userId: string, list: RecurringExpense[]) {
  localStorage.setItem(getRecurringKey(userId), JSON.stringify(list));
}

export function advanceDueDate(dateStr: string, frequency: RecurringFrequency): string {
  const d = parseLocalDate(dateStr);
  if (isNaN(d.getTime())) return toLocalDateString(new Date());
  if (frequency === 'weekly') {
    d.setDate(d.getDate() + 7);
  } else if (frequency === 'monthly') {
    d.setMonth(d.getMonth() + 1);
  } else {
    d.setFullYear(d.getFullYear() + 1);
  }
  return toLocalDateString(d);
}

const RECURRING_COLUMNS =
  'id, user_id, description, amount, category, payment_method, frequency, next_due_date, is_active, notes, created_at, updated_at';

export const recurringService = {
  async getRecurringExpenses(
    userId: string
  ): Promise<{ data: RecurringExpense[] | null; error: Error | null }> {
    if (isLocalUser(userId)) {
      return { data: getLocalRecurring(userId), error: null };
    }

    try {
      const { data, error } = await supabase
        .from('recurring_expenses')
        .select(RECURRING_COLUMNS)
        .eq('user_id', userId)
        .order('next_due_date', { ascending: true });

      if (error) throw error;
      return { data: (data as RecurringExpense[]) || [], error: null };
    } catch (err) {
      return { data: null, error: err as Error };
    }
  },

  async addRecurringExpense(item: {
    user_id: string;
    description: string;
    amount: number;
    category: ExpenseCategory;
    payment_method: PaymentMethod;
    frequency: RecurringFrequency;
    next_due_date: string;
    notes?: string;
  }): Promise<{ data: RecurringExpense | null; error: Error | null }> {
    if (isLocalUser(item.user_id)) {
      const list = getLocalRecurring(item.user_id);
      const created: RecurringExpense = {
        id: `rec-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        ...item,
        is_active: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      saveLocalRecurring(item.user_id, [...list, created]);
      return { data: created, error: null };
    }

    try {
      const { data, error } = await supabase
        .from('recurring_expenses')
        .insert([
          {
            user_id: item.user_id,
            description: item.description.trim(),
            amount: item.amount,
            category: item.category,
            payment_method: item.payment_method,
            frequency: item.frequency,
            next_due_date: item.next_due_date,
            is_active: true,
            notes: item.notes?.trim() || null,
          },
        ])
        .select(RECURRING_COLUMNS)
        .single();

      if (error) throw error;
      return { data: data as RecurringExpense, error: null };
    } catch (err) {
      return { data: null, error: err as Error };
    }
  },

  async toggleActive(
    item: RecurringExpense,
    userId: string
  ): Promise<{ data: RecurringExpense | null; error: Error | null }> {
    const nextActive = !item.is_active;

    if (isLocalUser(userId)) {
      const list = getLocalRecurring(userId);
      let updated: RecurringExpense | null = null;
      const next = list.map((r) => {
        if (r.id === item.id) {
          updated = { ...r, is_active: nextActive, updated_at: new Date().toISOString() };
          return updated;
        }
        return r;
      });
      saveLocalRecurring(userId, next);
      return { data: updated, error: null };
    }

    try {
      const { data, error } = await supabase
        .from('recurring_expenses')
        .update({ is_active: nextActive, updated_at: new Date().toISOString() })
        .eq('id', item.id)
        .eq('user_id', userId)
        .select(RECURRING_COLUMNS)
        .single();
      if (error) throw error;
      return { data: data as RecurringExpense, error: null };
    } catch (err) {
      return { data: null, error: err as Error };
    }
  },

  async markPaidAndLogExpense(
    item: RecurringExpense,
    userId: string
  ): Promise<{ updatedRecurring: RecurringExpense | null; error: Error | null }> {
    const todayStr = toLocalDateString(new Date());
    const { error: expErr } = await expenseService.addExpense({
      user_id: userId,
      amount: Number(item.amount),
      description: `${item.description} (${item.frequency})`,
      category: item.category,
      payment_method: item.payment_method,
      date: todayStr,
      notes: item.notes ? `Recurring bill: ${item.notes}` : 'Logged from Recurring & Subscriptions',
    });

    if (expErr) {
      return { updatedRecurring: null, error: expErr };
    }

    const nextDue = advanceDueDate(item.next_due_date, item.frequency);

    if (isLocalUser(userId)) {
      const list = getLocalRecurring(userId);
      let updated: RecurringExpense | null = null;
      const next = list.map((r) => {
        if (r.id === item.id) {
          updated = { ...r, next_due_date: nextDue, updated_at: new Date().toISOString() };
          return updated;
        }
        return r;
      });
      saveLocalRecurring(userId, next);
      return { updatedRecurring: updated, error: null };
    }

    try {
      const { data, error } = await supabase
        .from('recurring_expenses')
        .update({ next_due_date: nextDue, updated_at: new Date().toISOString() })
        .eq('id', item.id)
        .eq('user_id', userId)
        .select(RECURRING_COLUMNS)
        .single();
      if (error) throw error;
      return { updatedRecurring: data as RecurringExpense, error: null };
    } catch (err) {
      return { updatedRecurring: null, error: err as Error };
    }
  },

  async deleteRecurringExpense(id: string, userId: string): Promise<{ error: Error | null }> {
    if (isLocalUser(userId)) {
      const next = getLocalRecurring(userId).filter((r) => r.id !== id);
      saveLocalRecurring(userId, next);
      return { error: null };
    }

    try {
      const { error } = await supabase
        .from('recurring_expenses')
        .delete()
        .eq('id', id)
        .eq('user_id', userId);
      if (error) throw error;
      return { error: null };
    } catch (err) {
      return { error: err as Error };
    }
  },
};

export function computeMonthlyRecurringTotal(list: RecurringExpense[]): number {
  return list
    .filter((r) => r.is_active)
    .reduce((sum, r) => {
      const amt = Number(r.amount) || 0;
      if (r.frequency === 'weekly') return sum + amt * 4.33;
      if (r.frequency === 'yearly') return sum + amt / 12;
      return sum + amt;
    }, 0);
}

export function getUpcomingDueReminders(
  list: RecurringExpense[],
  withinDays = 7
): RecurringExpense[] {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() + withinDays);
  const cutoffStr = toLocalDateString(cutoff);
  return list
    .filter((r) => r.is_active && r.next_due_date <= cutoffStr)
    .sort((a, b) => a.next_due_date.localeCompare(b.next_due_date));
}
