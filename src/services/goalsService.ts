import { supabase, isSupabaseConfigured } from '../lib/supabase';
import type { SavingsGoal } from '../types';
import { toLocalDateString } from '../utils/formatters';

function isLocalUser(userId?: string): boolean {
  if (!userId) return true;
  return !isSupabaseConfigured() || userId === 'demo-student-user' || userId.startsWith('local_');
}

function getGoalsKey(userId: string): string {
  return userId === 'demo-student-user'
    ? 'pocketpilot_demo_goals'
    : `pocketpilot_goals_${userId}`;
}

function getDemoFutureDate(monthsAhead: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() + monthsAhead);
  return toLocalDateString(d);
}

const INITIAL_DEMO_GOALS: SavingsGoal[] = [
  {
    id: 'goal-demo-1',
    user_id: 'demo-student-user',
    title: 'Semester Textbook & Gate Prep Fund',
    category: 'Study',
    target_amount: 4500,
    current_amount: 2100,
    target_date: getDemoFutureDate(3),
    notes: 'Set aside ₹800/month from monthly allowance surplus',
    created_at: new Date().toISOString(),
  },
  {
    id: 'goal-demo-2',
    user_id: 'demo-student-user',
    title: 'Hostel Emergency Reserve',
    category: 'Emergency Fund',
    target_amount: 10000,
    current_amount: 4000,
    target_date: getDemoFutureDate(6),
    notes: 'Medical / travel safety cushion',
    created_at: new Date().toISOString(),
  },
];

function getLocalGoals(userId: string): SavingsGoal[] {
  const key = getGoalsKey(userId);
  const raw = localStorage.getItem(key);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as SavingsGoal[];
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // ignore
    }
  }
  if (userId === 'demo-student-user') {
    localStorage.setItem(key, JSON.stringify(INITIAL_DEMO_GOALS));
    return INITIAL_DEMO_GOALS;
  }
  localStorage.setItem(key, JSON.stringify([]));
  return [];
}

function saveLocalGoals(userId: string, list: SavingsGoal[]) {
  localStorage.setItem(getGoalsKey(userId), JSON.stringify(list));
}

const GOAL_COLUMNS =
  'id, user_id, title, category, target_amount, current_amount, target_date, notes, created_at, updated_at';

export const goalsService = {
  async getGoals(userId: string): Promise<{ data: SavingsGoal[] | null; error: Error | null }> {
    if (isLocalUser(userId)) {
      return { data: getLocalGoals(userId), error: null };
    }

    try {
      const { data, error } = await supabase
        .from('savings_goals')
        .select(GOAL_COLUMNS)
        .eq('user_id', userId)
        .order('target_date', { ascending: true });

      if (error) throw error;
      return { data: (data as SavingsGoal[]) || [], error: null };
    } catch (err) {
      return { data: null, error: err as Error };
    }
  },

  async addGoal(goal: {
    user_id: string;
    title: string;
    category: string;
    target_amount: number;
    current_amount: number;
    target_date: string;
    notes?: string;
  }): Promise<{ data: SavingsGoal | null; error: Error | null }> {
    if (isLocalUser(goal.user_id)) {
      const list = getLocalGoals(goal.user_id);
      const created: SavingsGoal = {
        id: `goal-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        ...goal,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      saveLocalGoals(goal.user_id, [...list, created]);
      return { data: created, error: null };
    }

    try {
      const { data, error } = await supabase
        .from('savings_goals')
        .insert([
          {
            user_id: goal.user_id,
            title: goal.title.trim(),
            category: goal.category,
            target_amount: goal.target_amount,
            current_amount: goal.current_amount,
            target_date: goal.target_date,
            notes: goal.notes?.trim() || null,
          },
        ])
        .select(GOAL_COLUMNS)
        .single();

      if (error) throw error;
      return { data: data as SavingsGoal, error: null };
    } catch (err) {
      return { data: null, error: err as Error };
    }
  },

  async addContribution(
    goal: SavingsGoal,
    contributionAmount: number,
    userId: string
  ): Promise<{ data: SavingsGoal | null; error: Error | null }> {
    const nextAmount = Math.round((Number(goal.current_amount) + contributionAmount) * 100) / 100;

    if (isLocalUser(userId)) {
      const list = getLocalGoals(userId);
      let updatedGoal: SavingsGoal | null = null;
      const next = list.map((g) => {
        if (g.id === goal.id) {
          updatedGoal = { ...g, current_amount: nextAmount, updated_at: new Date().toISOString() };
          return updatedGoal;
        }
        return g;
      });
      saveLocalGoals(userId, next);
      return { data: updatedGoal, error: updatedGoal ? null : new Error('Goal not found') };
    }

    try {
      const { data, error } = await supabase
        .from('savings_goals')
        .update({
          current_amount: nextAmount,
          updated_at: new Date().toISOString(),
        })
        .eq('id', goal.id)
        .eq('user_id', userId)
        .select(GOAL_COLUMNS)
        .single();

      if (error) throw error;
      return { data: data as SavingsGoal, error: null };
    } catch (err) {
      return { data: null, error: err as Error };
    }
  },

  async deleteGoal(goalId: string, userId: string): Promise<{ error: Error | null }> {
    if (isLocalUser(userId)) {
      const next = getLocalGoals(userId).filter((g) => g.id !== goalId);
      saveLocalGoals(userId, next);
      return { error: null };
    }

    try {
      const { error } = await supabase
        .from('savings_goals')
        .delete()
        .eq('id', goalId)
        .eq('user_id', userId);
      if (error) throw error;
      return { error: null };
    } catch (err) {
      return { error: err as Error };
    }
  },
};

/**
 * Estimates completion date using actual average monthly net savings (Income - Expenses).
 */
export function estimateGoalCompletion(
  goal: SavingsGoal,
  actualMonthlyNetSavings: number
): {
  remaining: number;
  percent: number;
  estimatedDateText: string;
  isCompleted: boolean;
} {
  const target = Number(goal.target_amount) || 1;
  const current = Number(goal.current_amount) || 0;
  const remaining = Math.max(0, target - current);
  const percent = Math.min(100, Math.round((current / target) * 100));

  if (remaining === 0) {
    return {
      remaining: 0,
      percent: 100,
      estimatedDateText: 'Goal Achieved!',
      isCompleted: true,
    };
  }

  if (actualMonthlyNetSavings <= 0) {
    return {
      remaining,
      percent,
      estimatedDateText: 'Add positive monthly savings to estimate timeline',
      isCompleted: false,
    };
  }

  const monthsNeeded = Math.ceil(remaining / actualMonthlyNetSavings);
  if (monthsNeeded > 120) {
    return {
      remaining,
      percent,
      estimatedDateText: `~${monthsNeeded} months at current savings pace`,
      isCompleted: false,
    };
  }

  const estDate = new Date();
  estDate.setMonth(estDate.getMonth() + monthsNeeded);
  const label = estDate.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
  return {
    remaining,
    percent,
    estimatedDateText: `Est. ${label} (${monthsNeeded} mo at current pace)`,
    isCompleted: false,
  };
}
