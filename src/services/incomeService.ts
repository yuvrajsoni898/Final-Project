import { supabase, isSupabaseConfigured } from '../lib/supabase';
import type { Income, IncomeSource, PaymentMethod } from '../types';
import { toLocalDateString } from '../utils/formatters';

function getMonthStartDateStr(): string {
  const now = new Date();
  return toLocalDateString(new Date(now.getFullYear(), now.getMonth(), 1));
}

const INITIAL_DEMO_INCOMES: Income[] = [
  {
    id: 'inc-demo-1',
    user_id: 'demo-student-user',
    amount: 6500,
    description: 'Monthly Family Allowance',
    source: 'Allowance',
    payment_method: 'UPI',
    date: getMonthStartDateStr(),
    notes: 'Monthly hostel & living budget transfer',
    created_at: new Date().toISOString(),
  },
  {
    id: 'inc-demo-2',
    user_id: 'demo-student-user',
    amount: 1200,
    description: 'Campus Design Freelance Task',
    source: 'Freelance',
    payment_method: 'UPI',
    date: toLocalDateString(new Date(Date.now() - 4 * 86400000)),
    notes: 'Poster design for tech fest',
    created_at: new Date(Date.now() - 4 * 86400000).toISOString(),
  },
];

function isLocalUser(userId?: string): boolean {
  if (!userId) return true;
  return !isSupabaseConfigured() || userId === 'demo-student-user' || userId.startsWith('local_');
}

function getIncomesKey(userId: string): string {
  return userId === 'demo-student-user'
    ? 'pocketpilot_demo_incomes'
    : `pocketpilot_incomes_${userId}`;
}

function sortIncomesDesc(list: Income[]): Income[] {
  return [...list].sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return (b.created_at || '').localeCompare(a.created_at || '');
  });
}

function getLocalIncomes(userId: string): Income[] {
  const key = getIncomesKey(userId);
  const saved = localStorage.getItem(key);
  if (saved) {
    try {
      return sortIncomesDesc(JSON.parse(saved) as Income[]);
    } catch (e) {
      console.warn(e);
    }
  }
  if (userId === 'demo-student-user') {
    const sorted = sortIncomesDesc(INITIAL_DEMO_INCOMES);
    localStorage.setItem(key, JSON.stringify(sorted));
    return sorted;
  }
  localStorage.setItem(key, JSON.stringify([]));
  return [];
}

function saveLocalIncomes(userId: string, list: Income[]) {
  localStorage.setItem(getIncomesKey(userId), JSON.stringify(sortIncomesDesc(list)));
}

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    Boolean(error.message?.includes('does not exist')) ||
    Boolean(error.message?.includes('schema cache'))
  );
}

const INCOME_COLUMNS =
  'id, user_id, amount, description, source, payment_method, date, notes, created_at';

export const incomeService = {
  async getIncomes(userId: string): Promise<{ data: Income[] | null; error: Error | null }> {
    if (isLocalUser(userId)) {
      return { data: getLocalIncomes(userId), error: null };
    }

    try {
      const { data, error } = await supabase
        .from('incomes')
        .select(INCOME_COLUMNS)
        .eq('user_id', userId)
        .order('date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(2000);

      if (error) {
        if (isMissingTableError(error)) {
          return { data: getLocalIncomes(userId), error: null };
        }
        throw error;
      }
      return { data: (data as Income[]) || [], error: null };
    } catch (err) {
      return { data: null, error: err as Error };
    }
  },

  async addIncome(income: {
    user_id: string;
    amount: number;
    description: string;
    source: IncomeSource;
    payment_method: PaymentMethod;
    date: string;
    notes?: string;
  }): Promise<{ data: Income | null; error: Error | null }> {
    if (isLocalUser(income.user_id)) {
      const list = getLocalIncomes(income.user_id);
      const newInc: Income = {
        id: 'inc-' + Math.random().toString(36).substring(2, 10),
        ...income,
        created_at: new Date().toISOString(),
      };
      saveLocalIncomes(income.user_id, [newInc, ...list]);
      return { data: newInc, error: null };
    }

    try {
      const rowData = {
        user_id: income.user_id,
        amount: income.amount,
        description: income.description.trim(),
        source: income.source,
        payment_method: income.payment_method,
        date: income.date,
        ...(income.notes ? { notes: income.notes.trim() } : {}),
      };

      const { data, error } = await supabase
        .from('incomes')
        .insert([rowData])
        .select()
        .single();

      if (error) {
        if (isMissingTableError(error)) {
          const list = getLocalIncomes(income.user_id);
          const newInc: Income = {
            id: 'inc-' + Math.random().toString(36).substring(2, 10),
            ...income,
            created_at: new Date().toISOString(),
          };
          saveLocalIncomes(income.user_id, [newInc, ...list]);
          return { data: newInc, error: null };
        }
        throw error;
      }

      return { data: data as Income, error: null };
    } catch (err) {
      return { data: null, error: err as Error };
    }
  },

  async updateIncome(
    id: string,
    updates: Partial<Omit<Income, 'id' | 'user_id' | 'created_at'>>,
    userId?: string
  ): Promise<{ data: Income | null; error: Error | null }> {
    if (
      !isSupabaseConfigured() ||
      isLocalUser(userId) ||
      id.startsWith('inc-')
    ) {
      const targetUserId = userId || 'demo-student-user';
      const list = getLocalIncomes(targetUserId);
      const idx = list.findIndex((i) => i.id === id);
      if (idx !== -1) {
        list[idx] = { ...list[idx], ...updates };
        saveLocalIncomes(targetUserId, list);
        return { data: list[idx], error: null };
      }
      return { data: null, error: new Error('Income record not found') };
    }

    try {
      let query = supabase.from('incomes').update(updates).eq('id', id);
      if (userId) query = query.eq('user_id', userId);
      const { data, error } = await query.select().single();
      if (error) throw error;
      return { data: data as Income, error: null };
    } catch (err) {
      return { data: null, error: err as Error };
    }
  },

  async deleteIncome(id: string, userId?: string): Promise<{ error: Error | null }> {
    if (
      !isSupabaseConfigured() ||
      isLocalUser(userId) ||
      id.startsWith('inc-')
    ) {
      const targetUserId = userId || 'demo-student-user';
      const list = getLocalIncomes(targetUserId).filter((i) => i.id !== id);
      saveLocalIncomes(targetUserId, list);
      return { error: null };
    }

    try {
      let query = supabase.from('incomes').delete().eq('id', id);
      if (userId) query = query.eq('user_id', userId);
      const { error } = await query;
      if (error) throw error;
      return { error: null };
    } catch (err) {
      return { error: err as Error };
    }
  },
};
