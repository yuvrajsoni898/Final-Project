import React, { useEffect, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  TrendingDown,
  TrendingUp,
  Wallet,
  PiggyBank,
  Plus,
  Receipt,
  Lightbulb,
  Trash2,
  ChevronRight,
  Bell,
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
  RefreshCw,
  AlertCircle,
  SlidersHorizontal,
  Target,
  Repeat,
  Clock,
  GraduationCap,
  Paperclip,
  CalendarClock,
} from 'lucide-react';
import { DashboardOverviewCharts } from '../components/dashboard/DashboardOverviewCharts';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { expenseService } from '../services/expenseService';
import { incomeService } from '../services/incomeService';
import { receiptService } from '../services/receiptService';
import { goalsService, estimateGoalCompletion } from '../services/goalsService';
import {
  recurringService,
  computeMonthlyRecurringTotal,
  getUpcomingDueReminders,
} from '../services/recurringService';
import {
  computeBudgetThresholdAlerts,
  getCurrentMonthKey,
} from '../services/budgetService';
import { generateStudentAIAdvice, AIAdvice } from '../services/aiAdvisor';
import type {
  Expense,
  Income,
  CategoryBudget,
  ExpenseCategory,
  ExpenseReceipt,
  SavingsGoal,
  RecurringExpense,
  DashboardWidgetPrefs,
} from '../types';
import { CATEGORY_DETAILS } from '../types';
import {
  formatCurrency,
  getCurrencySymbol,
  getDaysLeftInMonth,
  getDaysInCurrentMonth,
  getCurrentDayOfMonth,
  formatDate,
  getMonthName,
  parseLocalDate,
  toLocalDateString,
} from '../utils/formatters';
import { SmartAddCard } from '../components/dashboard/SmartAddCard';
import { WeeklyInsightsCard } from '../components/dashboard/WeeklyInsightsCard';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { ReceiptViewerModal } from '../components/common/ReceiptViewerModal';

interface ExtendedWidgetPrefs extends DashboardWidgetPrefs {
  recentTransactions: boolean;
}

const DEFAULT_WIDGET_PREFS: ExtendedWidgetPrefs = {
  charts: true,
  budgetProgress: true,
  studentSummary: true,
  goals: true,
  recurring: true,
  timeline: true,
  recentTransactions: true,
  smartAddInsights: true,
};

interface DashboardPageProps {
  onOpenAddExpense: () => void;
  onOpenAddIncome: () => void;
}

type ChartRange = '7d' | '30d' | '6m';

interface DashboardNotification {
  id: string;
  level: 'danger' | 'warning' | 'info' | 'success';
  title: string;
  description: string;
  actionLabel?: string;
  actionTo?: string;
}

type UnifiedTransaction =
  | { kind: 'expense'; id: string; date: string; created_at?: string; amount: number; description: string; tag: string; method: string; color: string; raw: Expense }
  | { kind: 'income'; id: string; date: string; created_at?: string; amount: number; description: string; tag: string; method: string; color: string; raw: Income };

export const DashboardPage: React.FC<DashboardPageProps> = ({
  onOpenAddExpense,
  onOpenAddIncome,
}) => {
  const { user, profile } = useAuth();
  const { showToast } = useToast();

  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [incomes, setIncomes] = useState<Income[]>([]);
  const [categoryBudgets, setCategoryBudgets] = useState<CategoryBudget[]>([]);
  const [receipts, setReceipts] = useState<ExpenseReceipt[]>([]);
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [recurring, setRecurring] = useState<RecurringExpense[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [chartRange, setChartRange] = useState<ChartRange>('7d');
  const [dismissedNotifs, setDismissedNotifs] = useState<string[]>([]);

  // Customizable dashboard widgets
  const [widgetPrefs, setWidgetPrefs] = useState<ExtendedWidgetPrefs>(DEFAULT_WIDGET_PREFS);
  const [showWidgetCustomizer, setShowWidgetCustomizer] = useState(false);

  // Receipt viewer state
  const [viewingReceiptTarget, setViewingReceiptTarget] = useState<{
    receipt: ExpenseReceipt;
    expense: Expense;
  } | null>(null);

  // Delete confirmation dialog state
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    kind: 'expense' | 'income';
    label: string;
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const currency = profile?.currency || 'INR';
  const currencySymbol = getCurrencySymbol(currency);
  const monthlyBudget = Number(profile?.monthly_budget) || 6000;
  const daysLeft = getDaysLeftInMonth();
  const currentDay = getCurrentDayOfMonth();
  const daysInMonth = getDaysInCurrentMonth();

  // Load saved widget preferences per user
  useEffect(() => {
    if (!user) return;
    try {
      const saved = localStorage.getItem(`pocketpilot_dashboard_widgets_${user.id}`);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<ExtendedWidgetPrefs>;
        setWidgetPrefs({ ...DEFAULT_WIDGET_PREFS, ...parsed });
      } else {
        setWidgetPrefs(DEFAULT_WIDGET_PREFS);
      }
    } catch {
      setWidgetPrefs(DEFAULT_WIDGET_PREFS);
    }
  }, [user]);

  const toggleWidgetPref = (key: keyof ExtendedWidgetPrefs) => {
    setWidgetPrefs((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (user) {
        try {
          localStorage.setItem(`pocketpilot_dashboard_widgets_${user.id}`, JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
      }
      return next;
    });
  };

  const loadData = async () => {
    if (!user) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [expRes, incRes, catRes, rcptRes, goalRes, recRes] = await Promise.all([
        expenseService.getExpenses(user.id),
        incomeService.getIncomes(user.id),
        expenseService.getCategoryBudgets(user.id),
        receiptService.getReceiptsByUser(user.id),
        goalsService.getGoals(user.id),
        recurringService.getRecurringExpenses(user.id),
      ]);

      if (expRes.error) throw expRes.error;
      if (incRes.error) throw incRes.error;

      setExpenses(expRes.data || []);
      setIncomes(incRes.data || []);
      if (catRes.data) setCategoryBudgets(catRes.data);
      setReceipts(rcptRes.data || []);
      setGoals(goalRes.data || []);
      setRecurring(recRes.data || []);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load financial dashboard';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [user]);

  // All-time totals
  const totalIncome = useMemo(
    () => incomes.reduce((sum, i) => sum + Number(i.amount), 0),
    [incomes]
  );
  const totalExpensesAllTime = useMemo(
    () => expenses.reduce((sum, e) => sum + Number(e.amount), 0),
    [expenses]
  );
  const totalBalance = totalIncome - totalExpensesAllTime;

  // Current month filter
  const currentMonthExpenses = useMemo(() => {
    const now = new Date();
    const currM = now.getMonth();
    const currY = now.getFullYear();
    return expenses.filter((e) => {
      const d = parseLocalDate(e.date);
      return d.getMonth() === currM && d.getFullYear() === currY;
    });
  }, [expenses]);

  const currentMonthIncomes = useMemo(() => {
    const now = new Date();
    const currM = now.getMonth();
    const currY = now.getFullYear();
    return incomes.filter((i) => {
      const d = parseLocalDate(i.date);
      return d.getMonth() === currM && d.getFullYear() === currY;
    });
  }, [incomes]);

  const monthlySpent = useMemo(
    () => currentMonthExpenses.reduce((sum, e) => sum + Number(e.amount), 0),
    [currentMonthExpenses]
  );

  const monthlyIncome = useMemo(
    () => currentMonthIncomes.reduce((sum, i) => sum + Number(i.amount), 0),
    [currentMonthIncomes]
  );

  const monthlySavings = monthlyIncome - monthlySpent;
  const savingsRate =
    monthlyIncome > 0 ? Math.round((monthlySavings / monthlyIncome) * 100) : 0;

  const remainingBudget = Math.max(0, monthlyBudget - monthlySpent);
  const isOverBudget = monthlySpent > monthlyBudget && monthlyBudget > 0;
  const overBudgetBy = Math.max(0, monthlySpent - monthlyBudget);
  const safeDailySpend = Math.max(0, Math.floor(remainingBudget / daysLeft));
  const budgetSpentPercent =
    monthlyBudget > 0 ? Math.min(100, Math.round((monthlySpent / monthlyBudget) * 100)) : 0;

  // Category breakdown (current month)
  const categorySpending = useMemo(() => {
    const map: Record<string, number> = {};
    currentMonthExpenses.forEach((e) => {
      map[e.category] = (map[e.category] || 0) + Number(e.amount);
    });

    return Object.entries(map)
      .map(([name, value]) => ({
        name,
        value,
        color: CATEGORY_DETAILS[name as ExpenseCategory]?.color || '#7c3aed',
      }))
      .sort((a, b) => b.value - a.value);
  }, [currentMonthExpenses]);

  // Interactive Expense & Cashflow Overview Chart Data
  const overviewChartData = useMemo(() => {
    const today = new Date();

    if (chartRange === '7d' || chartRange === '30d') {
      const numDays = chartRange === '7d' ? 7 : 30;
      const points: { label: string; expenses: number; income: number }[] = [];

      for (let i = numDays - 1; i >= 0; i--) {
        const target = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
        const dateStr = toLocalDateString(target);
        const label =
          chartRange === '7d'
            ? target.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' })
            : target.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

        const dayExpenses = expenses
          .filter((e) => e.date === dateStr)
          .reduce((sum, e) => sum + Number(e.amount), 0);

        const dayIncome = incomes
          .filter((inc) => inc.date === dateStr)
          .reduce((sum, inc) => sum + Number(inc.amount), 0);

        points.push({ label, expenses: dayExpenses, income: dayIncome });
      }
      return points;
    }

    // 6-Month overview
    const points: { label: string; expenses: number; income: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const target = new Date(today.getFullYear(), today.getMonth() - i, 1);
      const m = target.getMonth();
      const y = target.getFullYear();
      const label = target.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });

      const mExp = expenses
        .filter((e) => {
          const d = parseLocalDate(e.date);
          return d.getMonth() === m && d.getFullYear() === y;
        })
        .reduce((s, e) => s + Number(e.amount), 0);

      const mInc = incomes
        .filter((inc) => {
          const d = parseLocalDate(inc.date);
          return d.getMonth() === m && d.getFullYear() === y;
        })
        .reduce((s, inc) => s + Number(inc.amount), 0);

      points.push({ label, expenses: mExp, income: mInc });
    }
    return points;
  }, [expenses, incomes, chartRange]);

  // Unified Recent Transactions (latest 6 across expenses and income)
  const recentTransactions = useMemo<UnifiedTransaction[]>(() => {
    const expItems: UnifiedTransaction[] = expenses.map((e) => ({
      kind: 'expense',
      id: e.id,
      date: e.date,
      created_at: e.created_at,
      amount: Number(e.amount),
      description: e.description,
      tag: e.category,
      method: e.payment_method,
      color: CATEGORY_DETAILS[e.category]?.color || '#7c3aed',
      raw: e,
    }));

    const incItems: UnifiedTransaction[] = incomes.map((i) => ({
      kind: 'income',
      id: i.id,
      date: i.date,
      created_at: i.created_at,
      amount: Number(i.amount),
      description: i.description,
      tag: i.source,
      method: i.payment_method,
      color: '#10b981',
      raw: i,
    }));

    return [...expItems, ...incItems]
      .sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return (b.created_at || '').localeCompare(a.created_at || '');
      })
      .slice(0, 6);
  }, [expenses, incomes]);

  // Real, Data-Driven Notifications (80%, 90%, 100% Budget Thresholds + Savings)
  const notifications = useMemo<DashboardNotification[]>(() => {
    const list: DashboardNotification[] = [];

    const thresholdAlerts = computeBudgetThresholdAlerts({
      monthKey: getCurrentMonthKey(),
      monthlyBudget,
      categoryBudgets: categoryBudgets.map((cb) => ({
        category: cb.category,
        limit_amount: Number(cb.limit_amount),
      })),
      expenses,
      currency,
    });

    thresholdAlerts.forEach((alert) => {
      list.push({
        id: alert.id,
        level: alert.severity === 'critical' ? 'danger' : 'warning',
        title: alert.title,
        description: alert.message,
        actionLabel: 'Budget Planner',
        actionTo: '/budget',
      });
    });

    if (monthlyIncome === 0) {
      list.push({
        id: 'no-monthly-income',
        level: 'info',
        title: 'No monthly income recorded yet',
        description: 'Log your allowance or stipend so your balance and monthly savings stay accurate.',
      });
    } else if (monthlySavings > 0) {
      list.push({
        id: 'positive-savings',
        level: 'success',
        title: `Positive cashflow: ${formatCurrency(monthlySavings, currency)} saved`,
        description: `Your savings rate is ${savingsRate}% so far in ${getMonthName()}.`,
        actionLabel: 'View Report',
        actionTo: '/reports',
      });
    }

    return list.filter((n) => !dismissedNotifs.includes(n.id));
  }, [
    monthlyBudget,
    categoryBudgets,
    expenses,
    monthlyIncome,
    monthlySavings,
    savingsRate,
    currency,
    dismissedNotifs,
  ]);

  const aiAdvice = useMemo<AIAdvice>(
    () => generateStudentAIAdvice(monthlyBudget, expenses, categoryBudgets, currency),
    [monthlyBudget, expenses, categoryBudgets, currency]
  );

  // Map receipts by expense_id for instant lookup
  const receiptByExpenseId = useMemo(() => {
    const map = new Map<string, ExpenseReceipt>();
    receipts.forEach((r) => {
      if (!map.has(r.expense_id)) {
        map.set(r.expense_id, r);
      }
    });
    return map;
  }, [receipts]);

  // Student Essentials breakdown (current month)
  const studentBreakdown = useMemo(() => {
    const cats: ExpenseCategory[] = ['Bills', 'Food', 'Travel', 'Study'];
    return cats.map((cat) => {
      const spent = currentMonthExpenses
        .filter((e) => e.category === cat)
        .reduce((s, e) => s + Number(e.amount), 0);
      return {
        category: cat,
        label:
          cat === 'Bills'
            ? 'Hostel & Bills'
            : cat === 'Food'
            ? 'Mess & Food'
            : cat === 'Study'
            ? 'Books & Study'
            : 'Campus Travel',
        spent,
        color: CATEGORY_DETAILS[cat].color,
      };
    });
  }, [currentMonthExpenses]);

  const studentEssentialsTotal = useMemo(
    () => studentBreakdown.reduce((s, item) => s + item.spent, 0),
    [studentBreakdown]
  );

  // Recurring & Goals summaries
  const monthlyRecurringCommitment = useMemo(
    () => computeMonthlyRecurringTotal(recurring),
    [recurring]
  );
  const upcomingReminders = useMemo(
    () => getUpcomingDueReminders(recurring, 14),
    [recurring]
  );

  // Recent Activity Timeline across transactions, receipts & goals
  const activityTimeline = useMemo(() => {
    const events: {
      id: string;
      icon: 'expense' | 'income' | 'receipt' | 'goal';
      title: string;
      meta: string;
      sortKey: string;
      amountLabel?: string;
      toneClass: string;
    }[] = [];

    expenses.slice(0, 5).forEach((e) => {
      events.push({
        id: `act-exp-${e.id}`,
        icon: 'expense',
        title: `Spent on ${e.description}`,
        meta: `${e.category} • ${formatDate(e.date)}`,
        sortKey: `${e.date}T${(e.created_at || '').slice(11, 19) || '12:00:00'}`,
        amountLabel: `-${formatCurrency(e.amount, currency)}`,
        toneClass: 'text-rose-500 bg-rose-500/10 border-rose-500/20',
      });
    });

    incomes.slice(0, 4).forEach((inc) => {
      events.push({
        id: `act-inc-${inc.id}`,
        icon: 'income',
        title: `Received ${inc.description}`,
        meta: `${inc.source} • ${formatDate(inc.date)}`,
        sortKey: `${inc.date}T${(inc.created_at || '').slice(11, 19) || '12:00:00'}`,
        amountLabel: `+${formatCurrency(inc.amount, currency)}`,
        toneClass: 'text-emerald-500 bg-emerald-500/10 border-emerald-500/20',
      });
    });

    receipts.slice(0, 3).forEach((r) => {
      events.push({
        id: `act-rcpt-${r.id}`,
        icon: 'receipt',
        title: `Uploaded receipt: ${r.original_filename}`,
        meta: r.description ? `${r.description} • ${formatDate(r.uploaded_at.slice(0, 10))}` : formatDate(r.uploaded_at.slice(0, 10)),
        sortKey: r.uploaded_at,
        toneClass: 'text-brand-500 bg-brand-500/10 border-brand-500/20',
      });
    });

    goals.slice(0, 2).forEach((g) => {
      const pct = g.target_amount > 0 ? Math.min(100, Math.round((g.current_amount / g.target_amount) * 100)) : 0;
      events.push({
        id: `act-goal-${g.id}`,
        icon: 'goal',
        title: `Goal: ${g.title} (${pct}%)`,
        meta: `${formatCurrency(g.current_amount, currency)} of ${formatCurrency(g.target_amount, currency)}`,
        sortKey: g.updated_at || g.created_at || '',
        toneClass: 'text-amber-500 bg-amber-500/10 border-amber-500/20',
      });
    });

    return events.sort((a, b) => b.sortKey.localeCompare(a.sortKey)).slice(0, 6);
  }, [expenses, incomes, receipts, goals, currency]);

  const handleConfirmDelete = async () => {
    if (!user || !deleteTarget) return;
    setIsDeleting(true);
    try {
      if (deleteTarget.kind === 'expense') {
        const { error } = await expenseService.deleteExpense(deleteTarget.id, user.id);
        if (error) throw error;
        setExpenses((prev) => prev.filter((e) => e.id !== deleteTarget.id));
        setReceipts((prev) => prev.filter((r) => r.expense_id !== deleteTarget.id));
        showToast('Expense deleted', 'info');
      } else {
        const { error } = await incomeService.deleteIncome(deleteTarget.id, user.id);
        if (error) throw error;
        setIncomes((prev) => prev.filter((i) => i.id !== deleteTarget.id));
        showToast('Income record deleted', 'info');
      }
      setDeleteTarget(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete record';
      showToast(msg, 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse pb-12">
        <div className="h-16 rounded-2xl bg-slate-200/70 dark:bg-slate-800/50" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-32 rounded-2xl bg-slate-200/70 dark:bg-slate-800/50" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-80 rounded-2xl bg-slate-200/70 dark:bg-slate-800/50" />
          <div className="h-80 rounded-2xl bg-slate-200/70 dark:bg-slate-800/50" />
        </div>
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="glass-panel rounded-2xl p-8 text-center space-y-4 max-w-lg mx-auto my-12">
        <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Unable to load financial dashboard
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{errorMsg}</p>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12 animate-fade-in">
      {/* 1. Welcome Section with User's Name & Quick Actions (10 & 11) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center flex-wrap gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Welcome back, {profile?.name || 'Pilot'}
            </h1>
            <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-brand-50 dark:bg-brand-950/70 text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-800 font-semibold">
              {getMonthName()}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Day {currentDay} of {daysInMonth} • {daysLeft} days left in cycle • Safe daily limit{' '}
            <strong className="text-slate-800 dark:text-slate-200">
              {formatCurrency(safeDailySpend, currency)}/day
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowWidgetCustomizer((v) => !v)}
            className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl font-semibold border transition-all text-xs sm:text-sm ${
              showWidgetCustomizer
                ? 'bg-brand-500/15 text-brand-600 dark:text-brand-300 border-brand-500/40'
                : 'text-slate-700 dark:text-slate-300 bg-white/80 dark:bg-slate-900/70 border-slate-200 dark:border-slate-800 hover:border-brand-500/40'
            }`}
            aria-expanded={showWidgetCustomizer}
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>Customize</span>
          </button>

          <button
            type="button"
            onClick={onOpenAddIncome}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 active:scale-95 transition-all text-xs sm:text-sm"
          >
            <TrendingUp className="w-4 h-4" />
            <span>Quick Add Income</span>
          </button>

          <button
            type="button"
            onClick={onOpenAddExpense}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-white bg-gradient-to-r from-brand-600 to-accent-600 hover:from-brand-500 hover:to-accent-500 shadow-md shadow-brand-500/25 active:scale-95 transition-all text-xs sm:text-sm"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Quick Add Expense</span>
          </button>
        </div>
      </div>

      {/* Customizable Dashboard Widgets Drawer */}
      {showWidgetCustomizer && (
        <div className="glass-panel rounded-2xl p-4 sm:p-5 border border-brand-500/25 space-y-3 animate-fade-in">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400">
                Customize Dashboard Widgets
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Show or hide sections to personalize your workspace. Preferences save automatically.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowWidgetCustomizer(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
              aria-label="Close widget customizer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              [
                { key: 'charts', label: 'Charts & Category Donut' },
                { key: 'budgetProgress', label: 'Monthly Budget & Alerts' },
                { key: 'studentSummary', label: 'Student Essentials Breakdown' },
                { key: 'goals', label: 'Savings Goals' },
                { key: 'recurring', label: 'Upcoming Bills' },
                { key: 'timeline', label: 'Activity Timeline' },
                { key: 'recentTransactions', label: 'Recent Transactions' },
                { key: 'smartAddInsights', label: 'AI Smart Add & Weekly Insights' },
              ] as const
            ).map(({ key, label }) => {
              const active = widgetPrefs[key];
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => toggleWidgetPref(key)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                    active
                      ? 'bg-brand-600 text-white border-brand-500 shadow-sm'
                      : 'bg-slate-100 dark:bg-slate-900 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <span>{active ? '✓' : '+'}</span>
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 2, 3, 4, 5. Core Fintech KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* 2. Total Balance Card */}
        <div className="glass-panel rounded-2xl p-5 hover:border-brand-500/40 hover:-translate-y-0.5 transition-all">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-3">
            <span className="text-xs font-bold uppercase tracking-wider">Total Balance</span>
            <div className="w-9 h-9 rounded-xl bg-brand-500/15 text-brand-500 flex items-center justify-center border border-brand-500/20">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div
            className={`text-2xl sm:text-3xl font-extrabold tabular-nums ${
              totalBalance >= 0
                ? 'text-slate-900 dark:text-white'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {formatCurrency(totalBalance, currency)}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            Net balance (all income minus expenses)
          </p>
        </div>

        {/* 3. Total Income Card */}
        <div className="glass-panel rounded-2xl p-5 hover:border-emerald-500/40 hover:-translate-y-0.5 transition-all">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-3">
            <span className="text-xs font-bold uppercase tracking-wider">Total Income</span>
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center border border-emerald-500/20">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {formatCurrency(totalIncome, currency)}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            {formatCurrency(monthlyIncome, currency)} logged this month ({incomes.length} total)
          </p>
        </div>

        {/* 4. Total Expenses Card */}
        <div className="glass-panel rounded-2xl p-5 hover:border-rose-500/40 hover:-translate-y-0.5 transition-all">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-3">
            <span className="text-xs font-bold uppercase tracking-wider">Total Expenses</span>
            <div className="w-9 h-9 rounded-xl bg-rose-500/15 text-rose-500 flex items-center justify-center border border-rose-500/20">
              <TrendingDown className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {formatCurrency(totalExpensesAllTime, currency)}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            {formatCurrency(monthlySpent, currency)} this month ({expenses.length} total)
          </p>
        </div>

        {/* 5. Monthly Savings Card */}
        <div className="glass-panel rounded-2xl p-5 hover:border-accent-500/40 hover:-translate-y-0.5 transition-all">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-3">
            <span className="text-xs font-bold uppercase tracking-wider">Monthly Savings</span>
            <div className="w-9 h-9 rounded-xl bg-accent-500/15 text-accent-500 flex items-center justify-center border border-accent-500/20">
              <PiggyBank className="w-4 h-4" />
            </div>
          </div>
          <div
            className={`text-2xl sm:text-3xl font-extrabold tabular-nums ${
              monthlySavings >= 0
                ? 'text-slate-900 dark:text-white'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {formatCurrency(monthlySavings, currency)}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            {monthlyIncome > 0
              ? `${savingsRate}% savings rate this month`
              : 'Add monthly income to track savings rate'}
          </p>
        </div>
      </div>

      {/* 6. Interactive Expense Overview Chart & 7. Category Spending Donut Chart */}
      {widgetPrefs.charts && (
        <DashboardOverviewCharts
          overviewChartData={overviewChartData}
          categorySpending={categorySpending}
          chartRange={chartRange}
          onChangeChartRange={setChartRange}
          currency={currency}
          currencySymbol={currencySymbol}
          onOpenAddExpense={onOpenAddExpense}
        />
      )}

      {/* 9. Monthly Budget Progress & 12. Notifications Section */}
      {widgetPrefs.budgetProgress && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 9. Monthly Budget Progress */}
        <div className="lg:col-span-2 glass-panel rounded-2xl p-6 flex flex-col justify-between space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400">
                Monthly Budget Progress
              </span>
              <div className="flex items-baseline gap-2.5 mt-1">
                <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                  {formatCurrency(monthlySpent, currency)}
                </span>
                <span className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  spent of {formatCurrency(monthlyBudget, currency)} allowance
                </span>
              </div>
            </div>

            <Link
              to="/budget"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 hover:border-brand-500/40 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-all self-start sm:self-auto"
            >
              <span>Manage Budget</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-slate-600 dark:text-slate-300">
                {budgetSpentPercent}% of Monthly Allowance Used
              </span>
              <span
                className={
                  isOverBudget || budgetSpentPercent > 90
                    ? 'text-rose-600 dark:text-rose-400 font-bold'
                    : budgetSpentPercent > 70
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }
              >
                {isOverBudget
                  ? `Over budget by ${formatCurrency(overBudgetBy, currency)}`
                  : `${formatCurrency(remainingBudget, currency)} Remaining`}
              </span>
            </div>

            <div className="w-full h-3.5 bg-slate-100 dark:bg-slate-800/90 rounded-full overflow-hidden p-0.5 border border-slate-200/60 dark:border-slate-700/60">
              <div
                className={`h-full rounded-full transition-all duration-700 ${
                  isOverBudget || budgetSpentPercent > 90
                    ? 'bg-rose-500'
                    : budgetSpentPercent > 70
                    ? 'bg-amber-500'
                    : 'bg-gradient-to-r from-brand-500 to-accent-500'
                }`}
                style={{
                  width: `${
                    budgetSpentPercent === 0
                      ? 0
                      : Math.min(100, Math.max(2, budgetSpentPercent))
                  }%`,
                }}
              />
            </div>
          </div>

          {/* Compact AI Advisor Summary */}
          <div className="p-4 rounded-xl bg-slate-50/80 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800/80 flex items-start gap-3">
            <Lightbulb className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <p className="font-bold text-slate-900 dark:text-white">{aiAdvice.headline}</p>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                {aiAdvice.summary}
              </p>
            </div>
          </div>
        </div>

        {/* 12. Notifications Section */}
        <div id="notifications-panel" className="glass-panel rounded-2xl p-6 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Bell className="w-5 h-5 text-brand-500" />
              <h3 className="font-bold text-slate-900 dark:text-white text-base">
                Notifications
              </h3>
              {notifications.length > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-brand-500/15 text-brand-600 dark:text-brand-300 border border-brand-500/30">
                  {notifications.length}
                </span>
              )}
            </div>
            {dismissedNotifs.length > 0 && (
              <button
                type="button"
                onClick={() => setDismissedNotifs([])}
                className="text-[11px] font-semibold text-brand-600 dark:text-brand-400 hover:underline"
              >
                Reset
              </button>
            )}
          </div>

          {notifications.length > 0 ? (
            <div className="space-y-2.5 flex-1 overflow-y-auto max-h-64 pr-1">
              {notifications.map((notif) => {
                const Icon =
                  notif.level === 'danger' || notif.level === 'warning'
                    ? AlertTriangle
                    : notif.level === 'success'
                    ? CheckCircle2
                    : Info;

                const toneClass =
                  notif.level === 'danger'
                    ? 'border-rose-500/30 bg-rose-500/10 text-rose-500'
                    : notif.level === 'warning'
                    ? 'border-amber-500/30 bg-amber-500/10 text-amber-500'
                    : notif.level === 'success'
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500'
                    : 'border-brand-500/30 bg-brand-500/10 text-brand-500';

                return (
                  <div
                    key={notif.id}
                    className="p-3 rounded-xl border border-slate-200/70 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 flex items-start gap-2.5"
                  >
                    <div className={`p-1.5 rounded-lg border shrink-0 ${toneClass}`}>
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                        {notif.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                        {notif.description}
                      </p>
                      {notif.actionTo && notif.actionLabel && (
                        <Link
                          to={notif.actionTo}
                          className="inline-block mt-1.5 text-[11px] font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                        >
                          {notif.actionLabel} →
                        </Link>
                      )}
                      {notif.id === 'no-monthly-income' && (
                        <button
                          type="button"
                          onClick={onOpenAddIncome}
                          className="mt-1.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                        >
                          + Log Monthly Income
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setDismissedNotifs((prev) => [...prev, notif.id])}
                      aria-label="Dismiss notification"
                      className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8 text-xs text-slate-400">
              <CheckCircle2 className="w-8 h-8 text-emerald-500/70 mb-2" />
              <p className="font-semibold text-slate-600 dark:text-slate-300">All caught up</p>
              <p className="text-[11px] mt-0.5">No active budget or balance alerts right now.</p>
            </div>
          )}
        </div>
      </div>
      )}

      {/* Student Financial Mode Allowance Analysis */}
      {widgetPrefs.studentSummary && (
        <div className="glass-panel rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-brand-500/15 text-brand-500 flex items-center justify-center border border-brand-500/20">
                <GraduationCap className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  Student Allowance Mode
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Essential campus costs ({formatCurrency(studentEssentialsTotal, currency)} this month across Hostel, Mess, Travel &amp; Study)
                </p>
              </div>
            </div>
            <Link
              to="/expenses"
              className="text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline inline-flex items-center gap-1"
            >
              <span>Inspect Breakdown</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {studentBreakdown.map((item) => {
              const pctOfAllowance =
                monthlyBudget > 0 ? Math.min(100, Math.round((item.spent / monthlyBudget) * 100)) : 0;
              return (
                <div
                  key={item.category}
                  className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 truncate">
                      {item.label}
                    </span>
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                      {pctOfAllowance}%
                    </span>
                  </div>
                  <div className="text-base font-extrabold text-slate-900 dark:text-white tabular-nums">
                    {formatCurrency(item.spent, currency)}
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${item.spent > 0 ? Math.max(4, pctOfAllowance) : 0}%`,
                        backgroundColor: item.color,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Savings Goals & Upcoming Recurring Bills Snapshot */}
      {(widgetPrefs.goals || widgetPrefs.recurring) && (
        <div className={`grid grid-cols-1 ${widgetPrefs.goals && widgetPrefs.recurring ? 'lg:grid-cols-2' : ''} gap-6`}>
          {/* Goals Snapshot */}
          {widgetPrefs.goals && (
          <div className="glass-panel rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Target className="w-5 h-5 text-brand-500" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Savings Goals
                </h3>
              </div>
              <Link
                to="/goals"
                className="text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline inline-flex items-center gap-1"
              >
                <span>Manage Goals</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {goals.length > 0 ? (
              <div className="space-y-3">
                {goals.slice(0, 3).map((goal) => {
                  const pct =
                    goal.target_amount > 0
                      ? Math.min(100, Math.round((goal.current_amount / goal.target_amount) * 100))
                      : 0;
                  const forecast = estimateGoalCompletion(goal, Math.max(0, monthlySavings));
                  return (
                    <div
                      key={goal.id}
                      className="p-3.5 rounded-xl bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {goal.title}
                        </span>
                        <span className="text-xs font-extrabold text-brand-600 dark:text-brand-400 tabular-nums">
                          {pct}%
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-brand-500 to-accent-500 transition-all"
                          style={{ width: `${Math.max(goal.current_amount > 0 ? 3 : 0, pct)}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="tabular-nums">
                          {formatCurrency(goal.current_amount, currency)} /{' '}
                          {formatCurrency(goal.target_amount, currency)}
                        </span>
                        <span className="truncate max-w-[180px]">{forecast.estimatedDateText}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-6 text-center text-xs text-slate-400 space-y-2">
                <Target className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-700" />
                <p className="font-semibold text-slate-600 dark:text-slate-300">
                  No savings goals created yet
                </p>
                <Link
                  to="/goals"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand-600 text-white text-xs font-semibold hover:bg-brand-500 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create First Goal</span>
                </Link>
              </div>
            )}
          </div>
          )}

          {/* Upcoming Recurring Bills Snapshot */}
          {widgetPrefs.recurring && (
          <div className="glass-panel rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Repeat className="w-5 h-5 text-accent-500" />
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Upcoming Recurring Bills
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Monthly normalized total:{' '}
                    <strong className="text-slate-800 dark:text-slate-200">
                      {formatCurrency(monthlyRecurringCommitment, currency)}/mo
                    </strong>
                  </p>
                </div>
              </div>
              <Link
                to="/goals"
                className="text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline inline-flex items-center gap-1"
              >
                <span>Open Bills</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {upcomingReminders.length > 0 ? (
              <div className="space-y-2.5">
                {upcomingReminders.slice(0, 4).map((item) => {
                  const todayMs = parseLocalDate(toLocalDateString()).getTime();
                  const dueMs = parseLocalDate(item.next_due_date).getTime();
                  const daysUntil = Math.max(0, Math.ceil((dueMs - todayMs) / (1000 * 60 * 60 * 24)));
                  return (
                    <div
                      key={item.id}
                      className="p-3 rounded-xl bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CalendarClock className="w-4 h-4 text-amber-500 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {item.description}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {item.category} • {formatDate(item.next_due_date)}
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-extrabold text-slate-900 dark:text-white tabular-nums">
                          {formatCurrency(item.amount, currency)}
                        </div>
                        <span
                          className={`text-[10px] font-bold ${
                            daysUntil <= 2 ? 'text-rose-500' : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {daysUntil === 0 ? 'Due today' : `In ${daysUntil}d`}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-6 text-center text-xs text-slate-400 space-y-2">
                <Repeat className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-700" />
                <p className="font-semibold text-slate-600 dark:text-slate-300">
                  No recurring bills due in the next 14 days
                </p>
                <Link
                  to="/goals"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 dark:bg-slate-700 text-white text-xs font-semibold hover:opacity-90 transition-opacity"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Subscription / Bill</span>
                </Link>
              </div>
            )}
          </div>
          )}
        </div>
      )}

      {/* Recent Activity Timeline */}
      {widgetPrefs.timeline && (
        <div className="glass-panel rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="w-5 h-5 text-brand-500" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Recent Activity Timeline
              </h3>
            </div>
            <span className="text-[11px] text-slate-400">Latest expenses, income, bills &amp; goals</span>
          </div>

          {activityTimeline.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {activityTimeline.map((item) => (
                <div
                  key={item.id}
                  className="p-3.5 rounded-xl border border-slate-200/70 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 flex items-start gap-3"
                >
                  <div className={`p-2 rounded-lg border shrink-0 ${item.toneClass}`}>
                    {item.icon === 'income' ? (
                      <TrendingUp className="w-3.5 h-3.5" />
                    ) : item.icon === 'receipt' ? (
                      <Paperclip className="w-3.5 h-3.5" />
                    ) : item.icon === 'goal' ? (
                      <Target className="w-3.5 h-3.5" />
                    ) : (
                      <TrendingDown className="w-3.5 h-3.5" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {item.title}
                      </p>
                      {item.amountLabel && (
                        <span className="text-[11px] font-bold tabular-nums text-slate-700 dark:text-slate-200 shrink-0">
                          {item.amountLabel}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {item.meta}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 text-center py-4">
              No recent activity recorded yet.
            </p>
          )}
        </div>
      )}

      {/* 8. Recent Transactions Table */}
      {widgetPrefs.recentTransactions && (
      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-slate-900 dark:text-white text-base">
              Recent Transactions
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Latest income &amp; expense activity across your accounts
            </p>
          </div>
          <Link
            to="/expenses"
            className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline shrink-0"
          >
            <span>View All</span>
            <ChevronRight className="w-4 h-4" />
          </Link>
        </div>

        {recentTransactions.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 text-xs uppercase text-slate-400 font-semibold">
                  <th className="py-3 px-6">Transaction</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Category / Source</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-6 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {recentTransactions.map((tx) => {
                  const attachedReceipt =
                    tx.kind === 'expense' ? receiptByExpenseId.get(tx.id) : undefined;
                  return (
                  <tr
                    key={`${tx.kind}-${tx.id}`}
                    className="hover:bg-slate-50/60 dark:hover:bg-slate-800/35 transition-colors"
                  >
                    <td className="py-3.5 px-6 font-semibold text-slate-900 dark:text-white">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: tx.color }}
                        />
                        <span className="truncate max-w-[200px] sm:max-w-xs">
                          {tx.description}
                        </span>
                        {attachedReceipt && (
                          <button
                            type="button"
                            onClick={() =>
                              setViewingReceiptTarget({
                                receipt: attachedReceipt,
                                expense: tx.raw as Expense,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-brand-500/10 text-brand-600 dark:text-brand-300 border border-brand-500/25 hover:bg-brand-500/20 transition-colors shrink-0"
                            title="View attached digital receipt"
                          >
                            <Paperclip className="w-3 h-3" />
                            <span>Receipt</span>
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                          tx.kind === 'income'
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {tx.kind === 'income' ? 'Income' : 'Expense'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300">
                      {tx.tag} • {tx.method}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatDate(tx.date)}
                    </td>
                    <td
                      className={`py-3.5 px-4 text-right font-bold tabular-nums whitespace-nowrap ${
                        tx.kind === 'income'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {tx.kind === 'income' ? '+' : '-'}
                      {formatCurrency(tx.amount, currency)}
                    </td>
                    <td className="py-3.5 px-6 text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        {attachedReceipt && (
                          <button
                            type="button"
                            onClick={() =>
                              setViewingReceiptTarget({
                                receipt: attachedReceipt,
                                expense: tx.raw as Expense,
                              })
                            }
                            className="px-2 py-1 rounded-lg text-[11px] font-semibold text-brand-600 dark:text-brand-300 hover:bg-brand-500/10 transition-colors"
                          >
                            View Receipt
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteTarget({
                              id: tx.id,
                              kind: tx.kind,
                              label: tx.description,
                            })
                          }
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                          title="Delete transaction"
                          aria-label={`Delete ${tx.description}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="py-12 text-center text-slate-400 text-xs space-y-2">
            <Receipt className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-700 stroke-1" />
            <p className="font-semibold text-slate-600 dark:text-slate-300">
              No transactions recorded yet
            </p>
            <p>Use Quick Add Expense or Quick Add Income above to start tracking.</p>
          </div>
        )}
      </div>
      )}

      {/* AI Smart Add & Weekly AI Insights */}
      {widgetPrefs.smartAddInsights && (
        <>
          <SmartAddCard onExpenseAdded={loadData} />
          <WeeklyInsightsCard expenses={expenses} monthlyBudget={monthlyBudget} />
        </>
      )}

      {/* Digital Receipt Viewer Modal */}
      <ReceiptViewerModal
        isOpen={Boolean(viewingReceiptTarget)}
        receipt={viewingReceiptTarget?.receipt || null}
        expense={viewingReceiptTarget?.expense || null}
        onClose={() => setViewingReceiptTarget(null)}
        onReceiptDeleted={(receiptId) => {
          setReceipts((prev) => prev.filter((r) => r.id !== receiptId));
        }}
        onReceiptUpdated={(updatedReceipt) => {
          setReceipts((prev) => [
            updatedReceipt,
            ...prev.filter((r) => r.expense_id !== updatedReceipt.expense_id),
          ]);
          if (viewingReceiptTarget) {
            setViewingReceiptTarget({
              ...viewingReceiptTarget,
              receipt: updatedReceipt,
            });
          }
        }}
      />

      {/* Confirmation Dialog for Deleting Transactions */}
      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.kind === 'income' ? 'Income' : 'Expense'}?`}
        message={`Are you sure you want to permanently delete "${deleteTarget?.label || ''}"? This action cannot be undone.`}
        confirmLabel="Delete"
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
