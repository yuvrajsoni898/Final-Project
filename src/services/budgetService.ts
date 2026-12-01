import { supabase, isSupabaseConfigured } from '../lib/supabase';
import type {
  CategoryBudget,
  Expense,
  ExpenseCategory,
  MonthlyBudget,
} from '../types';
import { CATEGORIES } from '../types';
import { formatCurrency, parseLocalDate } from '../utils/formatters';

export interface BudgetThresholdAlert {
  id: string;
  scope: 'monthly' | 'category';
  category?: ExpenseCategory;
  threshold: 80 | 90 | 100;
  percent: number;
  spent: number;
  limit: number;
  title: string;
  message: string;
  severity: 'warning' | 'high' | 'critical';
}

export interface CategoryBudgetRecommendation {
  category: ExpenseCategory;
  historicalAvg: number;
  currentLimit: number;
  recommendedLimit: number;
  reason: string;
  delta: number;
}

const DEFAULT_CATEGORY_BUDGETS: Array<{ category: ExpenseCategory; limit_amount: number }> = [
  { category: 'Food', limit_amount: 2500 },
  { category: 'Travel', limit_amount: 800 },
  { category: 'Study', limit_amount: 600 },
  { category: 'Entertainment', limit_amount: 600 },
  { category: 'Shopping', limit_amount: 500 },
  { category: 'Bills', limit_amount: 400 },
  { category: 'Health', limit_amount: 300 },
  { category: 'Other', limit_amount: 300 },
];

export function getCurrentMonthKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getOffsetMonthKey(monthsBack: number): string {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() - monthsBack, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthKeyLabel(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  const d = new Date(Number(match[1]), Number(match[2]) - 1, 1);
  return d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

export function isValidMonthKey(monthKey: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(monthKey);
}

function isLocalUser(userId?: string): boolean {
  if (!userId) return true;
  return !isSupabaseConfigured() || userId === 'demo-student-user' || userId.startsWith('local_');
}

function isMissingRelationOrCol(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === '42P01' ||
    error.code === '42703' ||
    error.code === 'PGRST205' ||
    Boolean(error.message?.includes('does not exist')) ||
    Boolean(error.message?.includes('schema cache'))
  );
}

function getMonthlyBudgetsKey(userId: string): string {
  return userId === 'demo-student-user'
    ? 'pocketpilot_demo_monthly_budgets'
    : `pocketpilot_monthly_budgets_${userId}`;
}

function getCategoryBudgetsKey(userId: string): string {
  return userId === 'demo-student-user'
    ? 'pocketpilot_demo_budgets'
    : `pocketpilot_budgets_${userId}`;
}

function getLocalMonthlyBudgets(userId: string): MonthlyBudget[] {
  const key = getMonthlyBudgetsKey(userId);
  const raw = localStorage.getItem(key);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as MonthlyBudget[];
      return [...parsed].sort((a, b) => b.month_key.localeCompare(a.month_key));
    } catch {
      // ignore
    }
  }
  if (userId === 'demo-student-user') {
    const currKey = getCurrentMonthKey();
    const prevKey = getOffsetMonthKey(1);
    const seeded: MonthlyBudget[] = [
      {
        id: `mb_demo_${currKey}`,
        user_id: userId,
        month_key: currKey,
        total_budget: 6500,
        notes: 'Current semester monthly budget',
        created_at: new Date().toISOString(),
      },
      {
        id: `mb_demo_${prevKey}`,
        user_id: userId,
        month_key: prevKey,
        total_budget: 6000,
        notes: 'Previous month allowance plan',
        created_at: new Date(Date.now() - 30 * 86400000).toISOString(),
      },
    ];
    localStorage.setItem(key, JSON.stringify(seeded));
    return seeded;
  }
  localStorage.setItem(key, JSON.stringify([]));
  return [];
}

function saveLocalMonthlyBudgets(userId: string, list: MonthlyBudget[]) {
  const sorted = [...list].sort((a, b) => b.month_key.localeCompare(a.month_key));
  localStorage.setItem(getMonthlyBudgetsKey(userId), JSON.stringify(sorted));
}

function getLocalAllCategoryBudgets(userId: string): CategoryBudget[] {
  const key = getCategoryBudgetsKey(userId);
  const raw = localStorage.getItem(key);
  const currKey = getCurrentMonthKey();

  if (raw) {
    try {
      const parsed = JSON.parse(raw) as CategoryBudget[];
      // Migrate legacy entries missing month_key to current month
      let mutated = false;
      const normalized = parsed.map((cb) => {
        if (!cb.month_key) {
          mutated = true;
          return { ...cb, month_key: currKey };
        }
        return cb;
      });
      if (mutated) {
        localStorage.setItem(key, JSON.stringify(normalized));
      }
      return normalized;
    } catch {
      // ignore
    }
  }

  if (userId === 'demo-student-user') {
    const prevKey = getOffsetMonthKey(1);
    const seeded: CategoryBudget[] = [
      ...DEFAULT_CATEGORY_BUDGETS.map((b) => ({
        id: `cb_demo_${currKey}_${b.category}`,
        user_id: userId,
        category: b.category,
        month_key: currKey,
        limit_amount: b.limit_amount,
        created_at: new Date().toISOString(),
      })),
      ...DEFAULT_CATEGORY_BUDGETS.map((b) => ({
        id: `cb_demo_${prevKey}_${b.category}`,
        user_id: userId,
        category: b.category,
        month_key: prevKey,
        limit_amount: b.limit_amount,
        created_at: new Date(Date.now() - 30 * 86400000).toISOString(),
      })),
    ];
    localStorage.setItem(key, JSON.stringify(seeded));
    return seeded;
  }

  localStorage.setItem(key, JSON.stringify([]));
  return [];
}

function saveLocalAllCategoryBudgets(userId: string, list: CategoryBudget[]) {
  localStorage.setItem(getCategoryBudgetsKey(userId), JSON.stringify(list));
}

export const budgetService = {
  async getMonthlyBudgets(
    userId: string
  ): Promise<{ data: MonthlyBudget[] | null; error: Error | null }> {
    if (isLocalUser(userId)) {
      return { data: getLocalMonthlyBudgets(userId), error: null };
    }

    try {
      const { data, error } = await supabase
        .from('monthly_budgets')
        .select('*')
        .eq('user_id', userId)
        .order('month_key', { ascending: false });

      if (error) {
        if (isMissingRelationOrCol(error)) {
          return { data: getLocalMonthlyBudgets(userId), error: null };
        }
        throw error;
      }
      return { data: (data as MonthlyBudget[]) || [], error: null };
    } catch (err) {
      return { data: null, error: err as Error };
    }
  },

  async upsertMonthlyBudget(
    userId: string,
    monthKey: string,
    totalBudget: number,
    notes?: string
  ): Promise<{ data: MonthlyBudget | null; error: Error | null }> {
    if (!isValidMonthKey(monthKey)) {
      return { data: null, error: new Error('Invalid month format (expected YYYY-MM)') };
    }

    if (isLocalUser(userId)) {
      const list = getLocalMonthlyBudgets(userId);
      const now = new Date().toISOString();
      const idx = list.findIndex((b) => b.month_key === monthKey);
      const record: MonthlyBudget = {
        id: idx !== -1 ? list[idx].id : `mb_${userId}_${monthKey}`,
        user_id: userId,
        month_key: monthKey,
        total_budget: totalBudget,
        notes: notes?.trim() || undefined,
        created_at: idx !== -1 ? list[idx].created_at : now,
        updated_at: now,
      };
      if (idx !== -1) list[idx] = record;
      else list.push(record);
      saveLocalMonthlyBudgets(userId, list);
      return { data: record, error: null };
    }

    try {
      const { data, error } = await supabase
        .from('monthly_budgets')
        .upsert(
          {
            user_id: userId,
            month_key: monthKey,
            total_budget: totalBudget,
            notes: notes?.trim() || null,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id, month_key' }
        )
        .select()
        .single();

      if (error) {
        if (isMissingRelationOrCol(error)) {
          const list = getLocalMonthlyBudgets(userId);
          const now = new Date().toISOString();
          const idx = list.findIndex((b) => b.month_key === monthKey);
          const record: MonthlyBudget = {
            id: idx !== -1 ? list[idx].id : `mb_${userId}_${monthKey}`,
            user_id: userId,
            month_key: monthKey,
            total_budget: totalBudget,
            notes: notes?.trim() || undefined,
            updated_at: now,
          };
          if (idx !== -1) list[idx] = record;
          else list.push(record);
          saveLocalMonthlyBudgets(userId, list);
          return { data: record, error: null };
        }
        throw error;
      }

      return { data: data as MonthlyBudget, error: null };
    } catch (err) {
      return { data: null, error: err as Error };
    }
  },

  async deleteMonthlyBudget(userId: string, monthKey: string): Promise<{ error: Error | null }> {
    if (isLocalUser(userId)) {
      const mList = getLocalMonthlyBudgets(userId).filter((b) => b.month_key !== monthKey);
      saveLocalMonthlyBudgets(userId, mList);

      const cList = getLocalAllCategoryBudgets(userId).filter((c) => c.month_key !== monthKey);
      saveLocalAllCategoryBudgets(userId, cList);
      return { error: null };
    }

    try {
      const [mRes, cRes] = await Promise.all([
        supabase
          .from('monthly_budgets')
          .delete()
          .eq('user_id', userId)
          .eq('month_key', monthKey),
        supabase
          .from('category_budgets')
          .delete()
          .eq('user_id', userId)
          .eq('month_key', monthKey),
      ]);

      if (mRes.error) {
        if (isMissingRelationOrCol(mRes.error)) {
          const mList = getLocalMonthlyBudgets(userId).filter((b) => b.month_key !== monthKey);
          saveLocalMonthlyBudgets(userId, mList);
          const cList = getLocalAllCategoryBudgets(userId).filter((c) => c.month_key !== monthKey);
          saveLocalAllCategoryBudgets(userId, cList);
          return { error: null };
        }
        throw mRes.error;
      }
      if (cRes.error && !isMissingRelationOrCol(cRes.error)) {
        throw cRes.error;
      }
      return { error: null };
    } catch (err) {
      return { error: err as Error };
    }
  },

  async getCategoryBudgetsForMonth(
    userId: string,
    monthKey: string
  ): Promise<{ data: CategoryBudget[] | null; error: Error | null }> {
    if (isLocalUser(userId)) {
      const all = getLocalAllCategoryBudgets(userId);
      return { data: all.filter((c) => c.month_key === monthKey), error: null };
    }

    try {
      const { data, error } = await supabase
        .from('category_budgets')
        .select('*')
        .eq('user_id', userId)
        .eq('month_key', monthKey);

      if (error) {
        if (isMissingRelationOrCol(error)) {
          // Legacy fallback without month_key column
          const { data: legacyData, error: legacyErr } = await supabase
            .from('category_budgets')
            .select('*')
            .eq('user_id', userId);
          if (legacyErr) throw legacyErr;
          return { data: (legacyData as CategoryBudget[]) || [], error: null };
        }
        throw error;
      }
      return { data: (data as CategoryBudget[]) || [], error: null };
    } catch (err) {
      return { data: null, error: err as Error };
    }
  },

  async setAllCategoryBudgetsForMonth(
    userId: string,
    monthKey: string,
    budgets: { category: ExpenseCategory; limit_amount: number }[]
  ): Promise<{ error: Error | null }> {
    if (!isValidMonthKey(monthKey)) {
      return { error: new Error('Invalid month format') };
    }

    if (isLocalUser(userId)) {
      const now = new Date().toISOString();
      const others = getLocalAllCategoryBudgets(userId).filter(
        (c) => c.month_key !== monthKey
      );
      const updatedForMonth: CategoryBudget[] = budgets.map((b) => ({
        id: `cb_${userId}_${monthKey}_${b.category}`,
        user_id: userId,
        category: b.category,
        month_key: monthKey,
        limit_amount: b.limit_amount,
        updated_at: now,
      }));
      saveLocalAllCategoryBudgets(userId, [...others, ...updatedForMonth]);
      return { error: null };
    }

    try {
      const rows = budgets.map((b) => ({
        user_id: userId,
        category: b.category,
        month_key: monthKey,
        limit_amount: b.limit_amount,
        updated_at: new Date().toISOString(),
      }));

      const { error } = await supabase
        .from('category_budgets')
        .upsert(rows, { onConflict: 'user_id, category, month_key' });

      if (error) {
        if (isMissingRelationOrCol(error)) {
          const legacyRows = budgets.map((b) => ({
            user_id: userId,
            category: b.category,
            limit_amount: b.limit_amount,
            updated_at: new Date().toISOString(),
          }));
          const { error: legacyErr } = await supabase
            .from('category_budgets')
            .upsert(legacyRows, { onConflict: 'user_id, category' });
          if (legacyErr) throw legacyErr;
          return { error: null };
        }
        throw error;
      }

      return { error: null };
    } catch (err) {
      return { error: err as Error };
    }
  },

  async deleteCategoryBudgetForMonth(
    userId: string,
    monthKey: string,
    category: ExpenseCategory
  ): Promise<{ error: Error | null }> {
    if (isLocalUser(userId)) {
      const next = getLocalAllCategoryBudgets(userId).filter(
        (c) => !(c.month_key === monthKey && c.category === category)
      );
      saveLocalAllCategoryBudgets(userId, next);
      return { error: null };
    }

    try {
      const { error } = await supabase
        .from('category_budgets')
        .delete()
        .eq('user_id', userId)
        .eq('month_key', monthKey)
        .eq('category', category);

      if (error) {
        if (isMissingRelationOrCol(error)) {
          const { error: legacyErr } = await supabase
            .from('category_budgets')
            .delete()
            .eq('user_id', userId)
            .eq('category', category);
          if (legacyErr) throw legacyErr;
          return { error: null };
        }
        throw error;
      }
      return { error: null };
    } catch (err) {
      return { error: err as Error };
    }
  },
};

/**
 * Triggers 80%, 90%, and 100% budget utilization notifications for monthly & category budgets.
 */
export function computeBudgetThresholdAlerts(params: {
  monthKey: string;
  monthlyBudget: number;
  categoryBudgets: Array<{ category: ExpenseCategory; limit_amount: number }>;
  expenses: Expense[];
  currency?: string;
}): BudgetThresholdAlert[] {
  const { monthKey, monthlyBudget, categoryBudgets, expenses, currency = 'INR' } = params;
  const alerts: BudgetThresholdAlert[] = [];

  const monthExpenses = expenses.filter((e) => e.date.startsWith(monthKey));
  const totalSpent = monthExpenses.reduce((s, e) => s + Number(e.amount), 0);

  if (monthlyBudget > 0) {
    const pct = Math.round((totalSpent / monthlyBudget) * 100);
    if (pct >= 100) {
      alerts.push({
        id: `monthly-100-${monthKey}`,
        scope: 'monthly',
        threshold: 100,
        percent: pct,
        spent: totalSpent,
        limit: monthlyBudget,
        severity: 'critical',
        title: `100% Monthly Budget Reached (${pct}%)`,
        message: `You spent ${formatCurrency(totalSpent, currency)} against your ${formatCurrency(monthlyBudget, currency)} budget for ${formatMonthKeyLabel(monthKey)}.`,
      });
    } else if (pct >= 90) {
      alerts.push({
        id: `monthly-90-${monthKey}`,
        scope: 'monthly',
        threshold: 90,
        percent: pct,
        spent: totalSpent,
        limit: monthlyBudget,
        severity: 'high',
        title: `90% Monthly Budget Alert (${pct}%)`,
        message: `Only ${formatCurrency(Math.max(0, monthlyBudget - totalSpent), currency)} remains in your ${formatMonthKeyLabel(monthKey)} budget.`,
      });
    } else if (pct >= 80) {
      alerts.push({
        id: `monthly-80-${monthKey}`,
        scope: 'monthly',
        threshold: 80,
        percent: pct,
        spent: totalSpent,
        limit: monthlyBudget,
        severity: 'warning',
        title: `80% Monthly Budget Warning (${pct}%)`,
        message: `You have utilized ${pct}% (${formatCurrency(totalSpent, currency)}) of your ${formatMonthKeyLabel(monthKey)} budget.`,
      });
    }
  }

  categoryBudgets.forEach((cb) => {
    const limit = Number(cb.limit_amount);
    if (limit <= 0) return;

    const spent = monthExpenses
      .filter((e) => e.category === cb.category)
      .reduce((s, e) => s + Number(e.amount), 0);

    const pct = Math.round((spent / limit) * 100);
    if (pct >= 100) {
      alerts.push({
        id: `cat-100-${monthKey}-${cb.category}`,
        scope: 'category',
        category: cb.category,
        threshold: 100,
        percent: pct,
        spent,
        limit,
        severity: 'critical',
        title: `${cb.category} reached 100% of budget (${pct}%)`,
        message: `Spent ${formatCurrency(spent, currency)} of ${formatCurrency(limit, currency)} limit.`,
      });
    } else if (pct >= 90) {
      alerts.push({
        id: `cat-90-${monthKey}-${cb.category}`,
        scope: 'category',
        category: cb.category,
        threshold: 90,
        percent: pct,
        spent,
        limit,
        severity: 'high',
        title: `${cb.category} reached 90% of budget (${pct}%)`,
        message: `Spent ${formatCurrency(spent, currency)} of ${formatCurrency(limit, currency)} limit.`,
      });
    } else if (pct >= 80) {
      alerts.push({
        id: `cat-80-${monthKey}-${cb.category}`,
        scope: 'category',
        category: cb.category,
        threshold: 80,
        percent: pct,
        spent,
        limit,
        severity: 'warning',
        title: `${cb.category} reached 80% of budget (${pct}%)`,
        message: `Spent ${formatCurrency(spent, currency)} of ${formatCurrency(limit, currency)} limit.`,
      });
    }
  });

  return alerts.sort((a, b) => b.threshold - a.threshold || b.percent - a.percent);
}

/**
 * Generates data-driven category budget recommendations from historical monthly expenses.
 */
export function computeHistoricalBudgetRecommendations(params: {
  targetMonthKey: string;
  expenses: Expense[];
  currentCategoryLimits: Record<ExpenseCategory, number>;
  currency?: string;
}): {
  recommendations: CategoryBudgetRecommendation[];
  suggestedTotalBudget: number;
  basedOnMonths: number;
} {
  const { targetMonthKey, expenses, currentCategoryLimits, currency = 'INR' } = params;

  // Prefer historical months strictly prior to targetMonthKey; fallback to all months if none prior
  const priorExpenses = expenses.filter((e) => e.date.slice(0, 7) < targetMonthKey);
  const sourceExpenses = priorExpenses.length > 0 ? priorExpenses : expenses;

  const distinctMonths = new Set<string>();
  sourceExpenses.forEach((e) => {
    const d = parseLocalDate(e.date);
    if (!isNaN(d.getTime())) {
      distinctMonths.add(e.date.slice(0, 7));
    }
  });

  const monthCount = Math.max(1, distinctMonths.size);
  const categoryTotals: Record<string, number> = {};
  sourceExpenses.forEach((e) => {
    categoryTotals[e.category] = (categoryTotals[e.category] || 0) + Number(e.amount);
  });

  const recommendations: CategoryBudgetRecommendation[] = [];
  let suggestedTotalBudget = 0;

  CATEGORIES.forEach((cat) => {
    const historicalTotal = categoryTotals[cat] || 0;
    const historicalAvg = Math.round(historicalTotal / monthCount);
    const currentLimit = currentCategoryLimits[cat] || 0;

    // Recommend historical avg + 10% safety buffer rounded to nearest 50 (or keep sensible floor if 0)
    const rawRec =
      historicalAvg > 0
        ? Math.ceil((historicalAvg * 1.1) / 50) * 50
        : currentLimit;
    const recommendedLimit = Math.max(0, rawRec);
    suggestedTotalBudget += recommendedLimit;

    if (historicalAvg > 0 && Math.abs(recommendedLimit - currentLimit) >= 50) {
      const delta = recommendedLimit - currentLimit;
      const reason =
        delta > 0
          ? `Historical average is ${formatCurrency(historicalAvg, currency)}/mo across ${monthCount} month(s)—increase by ${formatCurrency(delta, currency)} to avoid mid-month overruns.`
          : `Historical average is only ${formatCurrency(historicalAvg, currency)}/mo—trimming by ${formatCurrency(Math.abs(delta), currency)} frees allowance for higher-need categories.`;

      recommendations.push({
        category: cat,
        historicalAvg,
        currentLimit,
        recommendedLimit,
        reason,
        delta,
      });
    }
  });

  return {
    recommendations: recommendations.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)),
    suggestedTotalBudget,
    basedOnMonths: distinctMonths.size,
  };
}
