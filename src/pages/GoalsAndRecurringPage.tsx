import React, { useState, useEffect, useMemo } from 'react';
import {
  Target,
  Repeat,
  Plus,
  Trash2,
  CheckCircle2,
  CalendarClock,
  PauseCircle,
  PlayCircle,
  TrendingUp,
  BellRing,
  Sparkles,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { expenseService } from '../services/expenseService';
import { incomeService } from '../services/incomeService';
import { goalsService, estimateGoalCompletion } from '../services/goalsService';
import {
  recurringService,
  computeMonthlyRecurringTotal,
  getUpcomingDueReminders,
} from '../services/recurringService';
import type {
  Expense,
  ExpenseCategory,
  Income,
  PaymentMethod,
  RecurringExpense,
  RecurringFrequency,
  SavingsGoal,
} from '../types';
import { CATEGORIES, PAYMENT_METHODS } from '../types';
import { formatCurrency, formatDate, isValidDateString, parseLocalDate, toLocalDateString } from '../utils/formatters';
import { ConfirmDialog } from '../components/common/ConfirmDialog';

const GOAL_CATEGORIES = [
  'Study & Books',
  'Emergency Fund',
  'Hostel / PG Setup',
  'Laptop & Tech',
  'College Travel',
  'General Savings',
];

export const GoalsAndRecurringPage: React.FC = () => {
  const { user, profile } = useAuth();
  const { showToast } = useToast();

  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [recurring, setRecurring] = useState<RecurringExpense[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [incomes, setIncomes] = useState<Income[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Add Savings Goal form
  const [goalTitle, setGoalTitle] = useState('');
  const [goalCategory, setGoalCategory] = useState(GOAL_CATEGORIES[0]);
  const [goalTarget, setGoalTarget] = useState('');
  const [goalSaved, setGoalSaved] = useState('0');
  const [goalDate, setGoalDate] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 3);
    return toLocalDateString(d);
  });
  const [goalNotes, setGoalNotes] = useState('');
  const [savingGoal, setSavingGoal] = useState(false);

  // Contribution modal/inline input map
  const [contribAmountMap, setContribAmountMap] = useState<Record<string, string>>({});

  // Add Recurring form
  const [recDesc, setRecDesc] = useState('');
  const [recAmount, setRecAmount] = useState('');
  const [recCategory, setRecCategory] = useState<ExpenseCategory>('Bills');
  const [recMethod, setRecMethod] = useState<PaymentMethod>('UPI');
  const [recFreq, setRecFreq] = useState<RecurringFrequency>('monthly');
  const [recNextDue, setRecNextDue] = useState(() => toLocalDateString(new Date()));
  const [recNotes, setRecNotes] = useState('');
  const [savingRec, setSavingRec] = useState(false);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: 'goal' | 'recurring';
    id: string;
    label: string;
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const currency = profile?.currency || 'INR';

  const loadData = async () => {
    if (!user) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [gRes, rRes, eRes, iRes] = await Promise.all([
        goalsService.getGoals(user.id),
        recurringService.getRecurringExpenses(user.id),
        expenseService.getExpenses(user.id),
        incomeService.getIncomes(user.id),
      ]);
      if (gRes.error) throw gRes.error;
      if (rRes.error) throw rRes.error;
      setGoals(gRes.data || []);
      setRecurring(rRes.data || []);
      setExpenses(eRes.data || []);
      setIncomes(iRes.data || []);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load goals & recurring bills';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [user]);

  // Compute user's real monthly net savings pace from verified DB records
  const actualMonthlyNetSavings = useMemo(() => {
    const now = new Date();
    const m = now.getMonth();
    const y = now.getFullYear();

    const mIncome = incomes
      .filter((i) => {
        const d = parseLocalDate(i.date);
        return d.getMonth() === m && d.getFullYear() === y;
      })
      .reduce((s, i) => s + Number(i.amount), 0);

    const mExpense = expenses
      .filter((e) => {
        const d = parseLocalDate(e.date);
        return d.getMonth() === m && d.getFullYear() === y;
      })
      .reduce((s, e) => s + Number(e.amount), 0);

    return mIncome - mExpense;
  }, [expenses, incomes]);

  const monthlyRecurringTotal = useMemo(
    () => computeMonthlyRecurringTotal(recurring),
    [recurring]
  );
  const upcomingReminders = useMemo(
    () => getUpcomingDueReminders(recurring, 7),
    [recurring]
  );

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const targetNum = parseFloat(goalTarget);
    const savedNum = parseFloat(goalSaved || '0');
    if (!goalTitle.trim() || goalTitle.trim().length > 100) {
      showToast('Goal title must be 1–100 characters', 'error');
      return;
    }
    if (!Number.isFinite(targetNum) || targetNum <= 0 || targetNum > 100000000) {
      showToast('Enter a valid target amount greater than 0', 'error');
      return;
    }
    if (!Number.isFinite(savedNum) || savedNum < 0 || savedNum > 100000000) {
      showToast('Initial saved amount must be 0 or greater', 'error');
      return;
    }
    if (!isValidDateString(goalDate)) {
      showToast('Please select a valid target date', 'error');
      return;
    }

    setSavingGoal(true);
    try {
      const { data, error } = await goalsService.addGoal({
        user_id: user.id,
        title: goalTitle.trim(),
        category: goalCategory,
        target_amount: targetNum,
        current_amount: savedNum,
        target_date: goalDate,
        notes: goalNotes.trim() || undefined,
      });
      if (error || !data) throw error || new Error('Could not create goal');
      setGoals((prev) => [...prev, data]);
      setGoalTitle('');
      setGoalTarget('');
      setGoalSaved('0');
      setGoalNotes('');
      showToast('Savings goal added!', 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to create goal', 'error');
    } finally {
      setSavingGoal(false);
    }
  };

  const handleAddContribution = async (goal: SavingsGoal, amountOverride?: number) => {
    if (!user) return;
    const raw = amountOverride ?? parseFloat(contribAmountMap[goal.id] || '0');
    if (!Number.isFinite(raw) || raw <= 0 || raw > 10000000) {
      showToast('Enter a valid positive contribution amount', 'error');
      return;
    }
    const { data, error } = await goalsService.addContribution(goal, raw, user.id);
    if (error || !data) {
      showToast(error?.message || 'Failed to record contribution', 'error');
      return;
    }
    setGoals((prev) => prev.map((g) => (g.id === data.id ? data : g)));
    setContribAmountMap((prev) => ({ ...prev, [goal.id]: '' }));
    showToast(`Added ${formatCurrency(raw, currency)} toward "${goal.title}"!`, 'success');
  };

  const handleCreateRecurring = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const amt = parseFloat(recAmount);
    if (!recDesc.trim() || recDesc.trim().length > 200) {
      showToast('Enter a valid bill or subscription name', 'error');
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0 || amt > 10000000) {
      showToast('Enter a valid recurring amount greater than 0', 'error');
      return;
    }
    if (!isValidDateString(recNextDue)) {
      showToast('Enter a valid next due date', 'error');
      return;
    }

    setSavingRec(true);
    try {
      const { data, error } = await recurringService.addRecurringExpense({
        user_id: user.id,
        description: recDesc.trim(),
        amount: amt,
        category: recCategory,
        payment_method: recMethod,
        frequency: recFreq,
        next_due_date: recNextDue,
        notes: recNotes.trim() || undefined,
      });
      if (error || !data) throw error || new Error('Failed to add recurring item');
      setRecurring((prev) => [...prev, data]);
      setRecDesc('');
      setRecAmount('');
      setRecNotes('');
      showToast('Recurring bill / subscription scheduled!', 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to save recurring bill', 'error');
    } finally {
      setSavingRec(false);
    }
  };

  const handleMarkPaid = async (item: RecurringExpense) => {
    if (!user) return;
    const { updatedRecurring, error } = await recurringService.markPaidAndLogExpense(
      item,
      user.id
    );
    if (error) {
      showToast(error.message, 'error');
      return;
    }
    if (updatedRecurring) {
      setRecurring((prev) => prev.map((r) => (r.id === updatedRecurring.id ? updatedRecurring : r)));
    }
    showToast(
      `Logged ${formatCurrency(Number(item.amount), currency)} for "${item.description}" & scheduled next due date!`,
      'success'
    );
  };

  const handleToggleRecurring = async (item: RecurringExpense) => {
    if (!user) return;
    const { data, error } = await recurringService.toggleActive(item, user.id);
    if (error || !data) {
      showToast(error?.message || 'Unable to update subscription', 'error');
      return;
    }
    setRecurring((prev) => prev.map((r) => (r.id === data.id ? data : r)));
  };

  const handleConfirmDelete = async () => {
    if (!user || !deleteTarget) return;
    setIsDeleting(true);
    try {
      if (deleteTarget.kind === 'goal') {
        const { error } = await goalsService.deleteGoal(deleteTarget.id, user.id);
        if (error) throw error;
        setGoals((prev) => prev.filter((g) => g.id !== deleteTarget.id));
        showToast('Savings goal deleted', 'info');
      } else {
        const { error } = await recurringService.deleteRecurringExpense(deleteTarget.id, user.id);
        if (error) throw error;
        setRecurring((prev) => prev.filter((r) => r.id !== deleteTarget.id));
        showToast('Recurring bill deleted', 'info');
      }
      setDeleteTarget(null);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Deletion failed', 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse pb-12 max-w-6xl mx-auto">
        <div className="h-16 rounded-2xl bg-slate-200/70 dark:bg-slate-800/50" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-96 rounded-2xl bg-slate-200/70 dark:bg-slate-800/50" />
          <div className="h-96 rounded-2xl bg-slate-200/70 dark:bg-slate-800/50" />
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
            Unable to load Savings Goals &amp; Recurring Bills
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{errorMsg}</p>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-600 text-white text-xs font-semibold hover:bg-brand-500"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-12 animate-fade-in max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Savings Goals &amp; Recurring Bills
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Plan student milestones with real savings-rate completion forecasts and manage recurring hostel/subscription dues.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="px-3.5 py-2 rounded-xl glass-panel flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-500" />
            <span className="text-slate-500 dark:text-slate-400">Net Monthly Savings:</span>
            <strong className="text-slate-900 dark:text-white tabular-nums">
              {formatCurrency(actualMonthlyNetSavings, currency)}
            </strong>
          </div>
          <div className="px-3.5 py-2 rounded-xl glass-panel flex items-center gap-2">
            <Repeat className="w-4 h-4 text-brand-500" />
            <span className="text-slate-500 dark:text-slate-400">Monthly Recurring:</span>
            <strong className="text-slate-900 dark:text-white tabular-nums">
              {formatCurrency(monthlyRecurringTotal, currency)}
            </strong>
          </div>
        </div>
      </div>

      {/* Upcoming Due Reminders Banner */}
      {upcomingReminders.length > 0 && (
        <div className="glass-panel rounded-2xl p-4 sm:p-5 border-amber-500/40 bg-amber-500/5 space-y-2.5">
          <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 font-bold text-sm">
            <BellRing className="w-4 h-4" />
            <span>Upcoming Bill &amp; Subscription Reminders ({upcomingReminders.length} due within 7 days)</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {upcomingReminders.map((rem) => (
              <div
                key={rem.id}
                className="p-3 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-amber-500/30 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {rem.description}
                  </p>
                  <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                    Due {formatDate(rem.next_due_date)} • {formatCurrency(Number(rem.amount), currency)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleMarkPaid(rem)}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold shrink-0 transition-colors"
                >
                  Mark Paid
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main Split Columns */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* SECTION 1: STUDENT SAVINGS GOALS */}
        <section className="space-y-4">
          <div className="glass-panel rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center border border-emerald-500/20">
                <Target className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-bold text-base text-slate-900 dark:text-white">
                  Create Savings Goal
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Track student milestones &amp; estimate completion from your real cashflow
                </p>
              </div>
            </div>

            <form onSubmit={handleCreateGoal} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={goalTitle}
                  onChange={(e) => setGoalTitle(e.target.value)}
                  placeholder="Goal title (e.g. Exam Books Fund)"
                  className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
                <select
                  value={goalCategory}
                  onChange={(e) => setGoalCategory(e.target.value)}
                  aria-label="Savings goal category"
                  className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                >
                  {GOAL_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="number"
                  min="1"
                  step="any"
                  required
                  value={goalTarget}
                  onChange={(e) => setGoalTarget(e.target.value)}
                  placeholder="Target amount"
                  className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={goalSaved}
                  onChange={(e) => setGoalSaved(e.target.value)}
                  placeholder="Already saved"
                  className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
                <input
                  type="date"
                  required
                  value={goalDate}
                  onChange={(e) => setGoalDate(e.target.value)}
                  aria-label="Target completion date"
                  className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>

              <button
                type="submit"
                disabled={savingGoal}
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold flex items-center justify-center gap-2 transition-all disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                <span>{savingGoal ? 'Saving Goal...' : 'Add Savings Goal'}</span>
              </button>
            </form>
          </div>

          {/* Savings Goals Cards */}
          <div className="space-y-3">
            {goals.length > 0 ? (
              goals.map((g) => {
                const est = estimateGoalCompletion(g, actualMonthlyNetSavings);
                return (
                  <div key={g.id} className="glass-panel rounded-2xl p-5 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">
                            {g.title}
                          </h3>
                          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-brand-500/10 text-brand-600 dark:text-brand-300 border border-brand-500/20">
                            {g.category}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Target by {formatDate(g.target_date)} • {est.estimatedDateText}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({ kind: 'goal', id: g.id, label: g.title })
                        }
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10"
                        title="Delete goal"
                        aria-label={`Delete ${g.title}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="text-slate-700 dark:text-slate-300 tabular-nums">
                          {formatCurrency(Number(g.current_amount), currency)} /{' '}
                          {formatCurrency(Number(g.target_amount), currency)}
                        </span>
                        <span
                          className={
                            est.isCompleted
                              ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                              : 'text-brand-600 dark:text-brand-400 font-bold'
                          }
                        >
                          {est.percent}%
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            est.isCompleted
                              ? 'bg-emerald-500'
                              : 'bg-gradient-to-r from-brand-500 to-accent-500'
                          }`}
                          style={{ width: `${est.percent}%` }}
                        />
                      </div>
                    </div>

                    {!est.isCompleted && (
                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleAddContribution(g, 200)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-[11px] font-bold border border-emerald-500/25"
                        >
                          +₹200
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAddContribution(g, 500)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-[11px] font-bold border border-emerald-500/25"
                        >
                          +₹500
                        </button>
                        <div className="flex items-center gap-1.5 ml-auto">
                          <input
                            type="number"
                            min="1"
                            step="any"
                            placeholder="Custom"
                            value={contribAmountMap[g.id] || ''}
                            onChange={(e) =>
                              setContribAmountMap((prev) => ({ ...prev, [g.id]: e.target.value }))
                            }
                            className="w-24 px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                          />
                          <button
                            type="button"
                            onClick={() => handleAddContribution(g)}
                            className="px-2.5 py-1 rounded-lg bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold"
                          >
                            Add
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            ) : (
              <div className="glass-panel rounded-2xl p-8 text-center text-xs text-slate-400 space-y-2">
                <Sparkles className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-700" />
                <p className="font-semibold text-slate-600 dark:text-slate-300">
                  No savings goals created yet
                </p>
                <p>Add a goal above to track progress and estimated completion dates.</p>
              </div>
            )}
          </div>
        </section>

        {/* SECTION 2: RECURRING EXPENSES & SUBSCRIPTIONS */}
        <section className="space-y-4">
          <div className="glass-panel rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-brand-500/15 text-brand-500 flex items-center justify-center border border-brand-500/20">
                <CalendarClock className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-bold text-base text-slate-900 dark:text-white">
                  Add Recurring Bill / Subscription
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Track hostel mess fees, Wi-Fi, mobile plans, and OTT renewals
                </p>
              </div>
            </div>

            <form onSubmit={handleCreateRecurring} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  maxLength={200}
                  value={recDesc}
                  onChange={(e) => setRecDesc(e.target.value)}
                  placeholder="Bill name (e.g. Hostel Mess Fee)"
                  className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
                <input
                  type="number"
                  min="1"
                  step="any"
                  required
                  value={recAmount}
                  onChange={(e) => setRecAmount(e.target.value)}
                  placeholder="Amount"
                  className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <select
                  value={recCategory}
                  onChange={(e) => setRecCategory(e.target.value as ExpenseCategory)}
                  aria-label="Recurring bill category"
                  className="px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <select
                  value={recMethod}
                  onChange={(e) => setRecMethod(e.target.value as PaymentMethod)}
                  aria-label="Recurring payment method"
                  className="px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                >
                  {PAYMENT_METHODS.map((pm) => (
                    <option key={pm} value={pm}>
                      {pm}
                    </option>
                  ))}
                </select>
                <select
                  value={recFreq}
                  onChange={(e) => setRecFreq(e.target.value as RecurringFrequency)}
                  aria-label="Billing frequency"
                  className="px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                >
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                </select>
                <input
                  type="date"
                  required
                  value={recNextDue}
                  onChange={(e) => setRecNextDue(e.target.value)}
                  aria-label="Next due date"
                  className="px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <button
                type="submit"
                disabled={savingRec}
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-brand-600 to-accent-600 hover:from-brand-500 hover:to-accent-500 text-white text-xs font-bold flex items-center justify-center gap-2 transition-all disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                <span>{savingRec ? 'Scheduling...' : 'Add Recurring Expense'}</span>
              </button>
            </form>
          </div>

          {/* Recurring Cards */}
          <div className="space-y-3">
            {recurring.length > 0 ? (
              recurring.map((r) => (
                <div
                  key={r.id}
                  className={`glass-panel rounded-2xl p-4 sm:p-5 space-y-3 transition-opacity ${
                    !r.is_active ? 'opacity-65' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">
                          {r.description}
                        </h3>
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                          {r.frequency}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {r.category} • {r.payment_method} • Next due {formatDate(r.next_due_date)}
                      </p>
                    </div>
                    <span className="text-sm font-extrabold text-slate-900 dark:text-white tabular-nums shrink-0">
                      {formatCurrency(Number(r.amount), currency)}
                    </span>
                  </div>

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleRecurring(r)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-brand-500"
                    >
                      {r.is_active ? (
                        <>
                          <PauseCircle className="w-4 h-4" />
                          <span>Pause</span>
                        </>
                      ) : (
                        <>
                          <PlayCircle className="w-4 h-4 text-emerald-500" />
                          <span>Resume</span>
                        </>
                      )}
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleMarkPaid(r)}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Mark Paid &amp; Log</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({ kind: 'recurring', id: r.id, label: r.description })
                        }
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10"
                        title="Delete recurring item"
                        aria-label={`Delete ${r.description}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="glass-panel rounded-2xl p-8 text-center text-xs text-slate-400 space-y-2">
                <Repeat className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-700" />
                <p className="font-semibold text-slate-600 dark:text-slate-300">
                  No recurring bills or subscriptions yet
                </p>
                <p>Track hostel rent, mess fees, Wi-Fi shares, or OTT subscriptions above.</p>
              </div>
            )}
          </div>
        </section>
      </div>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.kind === 'goal' ? 'Savings Goal' : 'Recurring Bill'}?`}
        message={`Are you sure you want to permanently remove "${deleteTarget?.label || ''}"?`}
        confirmLabel="Delete"
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
