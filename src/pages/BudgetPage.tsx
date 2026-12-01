import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  PiggyBank,
  Save,
  Plus,
  Trash2,
  Bell,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  History,
  BarChart3,
  Wallet,
  TrendingDown,
  Percent,
  X,
  Edit2,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { expenseService } from '../services/expenseService';
import {
  budgetService,
  computeBudgetThresholdAlerts,
  computeHistoricalBudgetRecommendations,
  formatMonthKeyLabel,
  getCurrentMonthKey,
  isValidMonthKey,
} from '../services/budgetService';
import type { ExpenseCategory, Expense, MonthlyBudget } from '../types';
import { CATEGORIES, CATEGORY_DETAILS } from '../types';
import { formatCurrency, getCurrencySymbol } from '../utils/formatters';
import { CategoryIcon } from '../components/common/CategoryIcon';
import { ConfirmDialog } from '../components/common/ConfirmDialog';

const EMPTY_LIMITS: Record<ExpenseCategory, string> = {
  Food: '2500',
  Travel: '800',
  Study: '600',
  Entertainment: '600',
  Shopping: '500',
  Bills: '400',
  Health: '300',
  Other: '300',
};

interface PlannedChartRow {
  category: string;
  planned: number;
  actual: number;
}

const PlannedVsActualChart: React.FC<{
  monthLabel: string;
  data: PlannedChartRow[];
  currency: string;
  currencySymbol: string;
}> = React.memo(({ monthLabel, data, currency, currencySymbol }) => (
  <div className="glass-panel rounded-2xl p-6 space-y-4">
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <BarChart3 className="w-5 h-5 text-brand-500" />
        <div>
          <h3 className="font-bold text-slate-900 dark:text-white text-base">
            Planned Budget vs Actual Expenses ({monthLabel})
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Direct category-by-category comparison of planned caps against database expenses
          </p>
        </div>
      </div>
    </div>

    <div className="w-full h-72">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#334155" opacity={0.2} />
          <XAxis
            dataKey="category"
            stroke="#94a3b8"
            fontSize={11}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            stroke="#94a3b8"
            fontSize={11}
            tickLine={false}
            axisLine={false}
            tickFormatter={(val) => `${currencySymbol}${val}`}
          />
          <Tooltip
            formatter={(val: number, name: string) => [
              formatCurrency(val, currency),
              name === 'planned' ? 'Planned Limit' : 'Actual Spent',
            ]}
            contentStyle={{
              backgroundColor: '#0b1120',
              borderColor: '#1e293b',
              borderRadius: '10px',
              color: '#fff',
              fontSize: '12px',
            }}
          />
          <Legend />
          <Bar dataKey="planned" name="Planned Budget" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
          <Bar dataKey="actual" name="Actual Expenses" fill="#10b981" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  </div>
));

PlannedVsActualChart.displayName = 'PlannedVsActualChart';

export const BudgetPage: React.FC = () => {
  const { user, profile, updateProfile } = useAuth();
  const { showToast } = useToast();

  const currentMonthKey = getCurrentMonthKey();
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(currentMonthKey);

  const [monthlyBudgets, setMonthlyBudgets] = useState<MonthlyBudget[]>([]);
  const [monthlyBudgetInput, setMonthlyBudgetInput] = useState<string>(
    profile?.monthly_budget ? String(profile.monthly_budget) : '6000'
  );
  const [budgetNotesInput, setBudgetNotesInput] = useState<string>('');
  const [categoryLimits, setCategoryLimits] = useState<Record<ExpenseCategory, string>>({
    ...EMPTY_LIMITS,
  });

  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Create Monthly Budget Modal state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newMonthKey, setNewMonthKey] = useState(currentMonthKey);
  const [newMonthAmount, setNewMonthAmount] = useState('6500');
  const [newMonthNotes, setNewMonthNotes] = useState('');

  // Delete confirmation dialog state
  const [deleteConfirm, setDeleteConfirm] = useState<
    | { kind: 'month'; monthKey: string; label: string }
    | { kind: 'category'; monthKey: string; category: ExpenseCategory }
    | null
  >(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Track which threshold alerts have already popped a toast this session
  const toastedThresholdsRef = useRef<Set<string>>(new Set());
  const loadedUserRef = useRef<string | null>(null);

  const currency = profile?.currency || 'INR';
  const currencySymbol = getCurrencySymbol(currency);

  const loadMonthCategoryLimits = async (
    uid: string,
    mKey: string,
    fallbackMonthlyBudget?: number
  ) => {
    const catRes = await budgetService.getCategoryBudgetsForMonth(uid, mKey);
    if (catRes.data && catRes.data.length > 0) {
      const next: Record<ExpenseCategory, string> = {
        Food: '0',
        Travel: '0',
        Study: '0',
        Entertainment: '0',
        Shopping: '0',
        Bills: '0',
        Health: '0',
        Other: '0',
      };
      catRes.data.forEach((cb) => {
        if (cb.category) {
          next[cb.category] = String(cb.limit_amount);
        }
      });
      setCategoryLimits(next);
    } else if (mKey === currentMonthKey && (!fallbackMonthlyBudget || fallbackMonthlyBudget === 6000)) {
      setCategoryLimits({ ...EMPTY_LIMITS });
    } else {
      setCategoryLimits({
        Food: '0',
        Travel: '0',
        Study: '0',
        Entertainment: '0',
        Shopping: '0',
        Bills: '0',
        Health: '0',
        Other: '0',
      });
    }
  };

  const syncMonthSelection = async (
    uid: string,
    targetMonth: string,
    budgetList: MonthlyBudget[]
  ) => {
    const activeMonthRow = budgetList.find((m) => m.month_key === targetMonth);
    if (activeMonthRow) {
      setMonthlyBudgetInput(String(activeMonthRow.total_budget));
      setBudgetNotesInput(activeMonthRow.notes || '');
      await loadMonthCategoryLimits(uid, targetMonth, Number(activeMonthRow.total_budget));
    } else {
      const fallback =
        targetMonth === currentMonthKey && profile?.monthly_budget
          ? Number(profile.monthly_budget)
          : 6000;
      setMonthlyBudgetInput(String(fallback));
      setBudgetNotesInput('');
      await loadMonthCategoryLimits(uid, targetMonth, fallback);
    }
  };

  const loadAllBudgetData = async (targetMonth = selectedMonthKey) => {
    if (!user) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [mRes, expRes] = await Promise.all([
        budgetService.getMonthlyBudgets(user.id),
        expenseService.getExpenses(user.id),
      ]);

      if (mRes.error) throw mRes.error;
      if (expRes.error) throw expRes.error;

      const list = mRes.data || [];
      setMonthlyBudgets(list);
      setExpenses(expRes.data || []);

      await syncMonthSelection(user.id, targetMonth, list);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load budget planner';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user) {
      loadedUserRef.current = null;
      return;
    }
    if (loadedUserRef.current !== user.id) {
      loadedUserRef.current = user.id;
      loadAllBudgetData(selectedMonthKey);
    } else {
      // Only fetch category limits for the newly selected month; skip redundant full-history fetches
      syncMonthSelection(user.id, selectedMonthKey, monthlyBudgets);
    }
  }, [user, selectedMonthKey]);

  // Expenses filtered to selected month (YYYY-MM)
  const monthExpenses = useMemo(
    () => expenses.filter((e) => e.date.startsWith(selectedMonthKey)),
    [expenses, selectedMonthKey]
  );

  // Category spending map for selected month
  const monthCategorySpends = useMemo(() => {
    const map: Record<ExpenseCategory, number> = {
      Food: 0,
      Travel: 0,
      Study: 0,
      Entertainment: 0,
      Shopping: 0,
      Bills: 0,
      Health: 0,
      Other: 0,
    };
    monthExpenses.forEach((e) => {
      map[e.category] = (map[e.category] || 0) + Number(e.amount);
    });
    return map;
  }, [monthExpenses]);

  const totalSpentThisMonth = useMemo(
    () => monthExpenses.reduce((s, e) => s + Number(e.amount), 0),
    [monthExpenses]
  );

  const numericLimits = useMemo(() => {
    const out = {} as Record<ExpenseCategory, number>;
    CATEGORIES.forEach((cat) => {
      out[cat] = Math.max(0, parseFloat(categoryLimits[cat]) || 0);
    });
    return out;
  }, [categoryLimits]);

  const totalAllocatedCategories = useMemo(
    () => CATEGORIES.reduce((sum, cat) => sum + numericLimits[cat], 0),
    [numericLimits]
  );

  const numMonthlyBudget = Math.max(0, parseFloat(monthlyBudgetInput) || 0);
  const allocationDiff = numMonthlyBudget - totalAllocatedCategories;
  const remainingMonthlyBudget = Math.max(0, numMonthlyBudget - totalSpentThisMonth);
  const isMonthlyOver = numMonthlyBudget > 0 && totalSpentThisMonth > numMonthlyBudget;
  const monthlyUtilizationPct =
    numMonthlyBudget > 0 ? Math.round((totalSpentThisMonth / numMonthlyBudget) * 100) : 0;

  // Threshold notifications at 80%, 90%, and 100%
  const thresholdAlerts = useMemo(() => {
    return computeBudgetThresholdAlerts({
      monthKey: selectedMonthKey,
      monthlyBudget: numMonthlyBudget,
      categoryBudgets: CATEGORIES.map((cat) => ({
        category: cat,
        limit_amount: numericLimits[cat],
      })),
      expenses,
      currency,
    });
  }, [selectedMonthKey, numMonthlyBudget, numericLimits, expenses, currency]);

  // Trigger toast notification once per threshold crossing in session
  useEffect(() => {
    if (loading || thresholdAlerts.length === 0) return;
    const topAlert = thresholdAlerts[0];
    if (topAlert && !toastedThresholdsRef.current.has(topAlert.id)) {
      toastedThresholdsRef.current.add(topAlert.id);
      showToast(
        `${topAlert.title}: ${topAlert.message}`,
        topAlert.severity === 'critical' ? 'error' : 'info'
      );
    }
  }, [thresholdAlerts, loading, showToast]);

  // Planned vs Actual Chart Data
  const plannedVsActualChartData = useMemo(() => {
    return CATEGORIES.map((cat) => ({
      category: cat,
      planned: numericLimits[cat],
      actual: monthCategorySpends[cat] || 0,
    }));
  }, [numericLimits, monthCategorySpends]);

  // Previous Monthly Budget History (with Actual vs Planned comparison)
  const budgetHistoryRows = useMemo(() => {
    const monthKeysSet = new Set<string>(monthlyBudgets.map((m) => m.month_key));
    monthKeysSet.add(selectedMonthKey);

    return Array.from(monthKeysSet)
      .sort((a, b) => b.localeCompare(a))
      .map((mKey) => {
        const mb = monthlyBudgets.find((m) => m.month_key === mKey);
        const planned = mb ? Number(mb.total_budget) : mKey === selectedMonthKey ? numMonthlyBudget : 0;
        const actual = expenses
          .filter((e) => e.date.startsWith(mKey))
          .reduce((s, e) => s + Number(e.amount), 0);
        const remaining = planned - actual;
        const utilPct = planned > 0 ? Math.round((actual / planned) * 100) : 0;
        return {
          monthKey: mKey,
          label: formatMonthKeyLabel(mKey),
          planned,
          actual,
          remaining,
          utilPct,
          hasRecord: Boolean(mb),
          notes: mb?.notes || '',
        };
      });
  }, [monthlyBudgets, selectedMonthKey, numMonthlyBudget, expenses]);

  // Historical Spending Recommendations
  const historicalRecs = useMemo(
    () =>
      computeHistoricalBudgetRecommendations({
        targetMonthKey: selectedMonthKey,
        expenses,
        currentCategoryLimits: numericLimits,
        currency,
      }),
    [selectedMonthKey, expenses, numericLimits, currency]
  );

  const handleLimitChange = (cat: ExpenseCategory, val: string) => {
    setCategoryLimits((prev) => ({
      ...prev,
      [cat]: val,
    }));
  };

  const handleSaveAll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    const parsedMonthly = parseFloat(monthlyBudgetInput);
    if (!Number.isFinite(parsedMonthly) || parsedMonthly <= 0 || parsedMonthly > 100000000) {
      showToast('Please enter a valid monthly budget greater than 0', 'error');
      return;
    }

    for (const cat of CATEGORIES) {
      const val = parseFloat(categoryLimits[cat] || '0');
      if (!Number.isFinite(val) || val < 0 || val > 100000000) {
        showToast(`Invalid limit for ${cat}. Limits must be 0 or higher.`, 'error');
        return;
      }
    }

    setSaving(true);
    try {
      const { error: mErr } = await budgetService.upsertMonthlyBudget(
        user.id,
        selectedMonthKey,
        parsedMonthly,
        budgetNotesInput
      );
      if (mErr) throw mErr;

      const budgetRows = CATEGORIES.map((cat) => ({
        category: cat,
        limit_amount: Math.max(0, parseFloat(categoryLimits[cat]) || 0),
      }));

      const { error: cErr } = await budgetService.setAllCategoryBudgetsForMonth(
        user.id,
        selectedMonthKey,
        budgetRows
      );
      if (cErr) throw cErr;

      // Sync current month's budget to profile so Dashboard & AI Advisor reflect it immediately
      if (selectedMonthKey === currentMonthKey) {
        const { error: profErr } = await updateProfile({ monthly_budget: parsedMonthly });
        if (profErr) throw profErr;
      }

      showToast(`Saved ${formatMonthKeyLabel(selectedMonthKey)} budget plan!`, 'success');
      await loadAllBudgetData(selectedMonthKey);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save budget settings';
      showToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateMonthBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    if (!isValidMonthKey(newMonthKey)) {
      showToast('Please select a valid month (YYYY-MM)', 'error');
      return;
    }

    // Prevent duplicate budget creation for the same user & month
    if (monthlyBudgets.some((m) => m.month_key === newMonthKey)) {
      showToast(
        `A budget already exists for ${formatMonthKeyLabel(newMonthKey)}. Switched to edit it instead.`,
        'info'
      );
      setSelectedMonthKey(newMonthKey);
      setIsCreateModalOpen(false);
      return;
    }

    const amt = parseFloat(newMonthAmount);
    if (!Number.isFinite(amt) || amt <= 0 || amt > 100000000) {
      showToast('Please enter a valid monthly budget amount greater than 0', 'error');
      return;
    }

    setSaving(true);
    try {
      const { error: mErr } = await budgetService.upsertMonthlyBudget(
        user.id,
        newMonthKey,
        amt,
        newMonthNotes
      );
      if (mErr) throw mErr;

      // Initialize proportional category allocations from default template
      const scale = amt / 6000;
      const seededRows = CATEGORIES.map((cat) => ({
        category: cat,
        limit_amount: Math.round((Number(EMPTY_LIMITS[cat]) * scale) / 50) * 50,
      }));
      await budgetService.setAllCategoryBudgetsForMonth(user.id, newMonthKey, seededRows);

      if (newMonthKey === currentMonthKey) {
        await updateProfile({ monthly_budget: amt });
      }

      showToast(`Created budget for ${formatMonthKeyLabel(newMonthKey)}!`, 'success');
      setIsCreateModalOpen(false);
      setNewMonthNotes('');
      setSelectedMonthKey(newMonthKey);
      await loadAllBudgetData(newMonthKey);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to create monthly budget';
      showToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!user || !deleteConfirm) return;
    setIsDeleting(true);
    try {
      if (deleteConfirm.kind === 'month') {
        const { error } = await budgetService.deleteMonthlyBudget(user.id, deleteConfirm.monthKey);
        if (error) throw error;
        showToast(`Deleted budget for ${deleteConfirm.label}`, 'info');
        const nextMonth =
          deleteConfirm.monthKey === selectedMonthKey ? currentMonthKey : selectedMonthKey;
        setSelectedMonthKey(nextMonth);
        await loadAllBudgetData(nextMonth);
      } else {
        const { error } = await budgetService.deleteCategoryBudgetForMonth(
          user.id,
          deleteConfirm.monthKey,
          deleteConfirm.category
        );
        if (error) throw error;
        setCategoryLimits((prev) => ({
          ...prev,
          [deleteConfirm.category]: '0',
        }));
        showToast(`Cleared ${deleteConfirm.category} category budget`, 'info');
      }
      setDeleteConfirm(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete budget';
      showToast(msg, 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleApplyRecommendations = () => {
    if (historicalRecs.recommendations.length === 0) {
      showToast('Your current limits already align with historical spending!', 'info');
      return;
    }

    const updated = { ...categoryLimits };
    historicalRecs.recommendations.forEach((rec) => {
      updated[rec.category] = String(rec.recommendedLimit);
    });
    setCategoryLimits(updated);
    if (historicalRecs.suggestedTotalBudget > 0) {
      setMonthlyBudgetInput(String(historicalRecs.suggestedTotalBudget));
    }
    showToast(
      'Recommended limits applied to form — click "Save Budget Plan" to confirm!',
      'success'
    );
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse pb-12 max-w-6xl mx-auto">
        <div className="h-16 rounded-2xl bg-slate-200/70 dark:bg-slate-800/50" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 rounded-2xl bg-slate-200/70 dark:bg-slate-800/50" />
          ))}
        </div>
        <div className="h-64 rounded-2xl bg-slate-200/70 dark:bg-slate-800/50" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-36 rounded-2xl bg-slate-200/70 dark:bg-slate-800/50" />
          ))}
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
            Could not load budget planner
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{errorMsg}</p>
        </div>
        <button
          type="button"
          onClick={() => loadAllBudgetData(selectedMonthKey)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-12 animate-fade-in max-w-6xl mx-auto">
      {/* Header & Month Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
              Smart Budget Planner
            </h1>
            <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-brand-50 dark:bg-brand-950/70 text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-800">
              {formatMonthKeyLabel(selectedMonthKey)}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Create monthly budgets, allocate category caps, track utilization alerts (80% / 90% / 100%), and compare planned vs actual spend
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="month"
            value={selectedMonthKey}
            onChange={(e) => {
              if (e.target.value) setSelectedMonthKey(e.target.value);
            }}
            aria-label="Select budget month"
            className="px-3 py-2 rounded-xl bg-white dark:bg-[#0d1424] border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-500"
          />

          <button
            type="button"
            onClick={() => {
              setNewMonthKey(selectedMonthKey);
              setIsCreateModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-white bg-gradient-to-r from-brand-600 to-accent-600 hover:from-brand-500 hover:to-accent-500 shadow-md shadow-brand-500/20 active:scale-95 transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>New Month Budget</span>
          </button>

          {monthlyBudgets.some((m) => m.month_key === selectedMonthKey) && (
            <button
              type="button"
              onClick={() =>
                setDeleteConfirm({
                  kind: 'month',
                  monthKey: selectedMonthKey,
                  label: formatMonthKeyLabel(selectedMonthKey),
                })
              }
              className="p-2.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/60 transition-colors"
              title="Delete this month's budget"
              aria-label="Delete monthly budget"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* 80% / 90% / 100% Budget Utilization Notifications */}
      {thresholdAlerts.length > 0 && (
        <div className="glass-panel rounded-2xl p-4 sm:p-5 border border-amber-500/30 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-amber-500" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Budget Utilization Notifications ({thresholdAlerts.length})
              </h2>
            </div>
            <span className="text-[11px] text-slate-400">Thresholds: 80% • 90% • 100%</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {thresholdAlerts.map((alert) => {
              const isCritical = alert.severity === 'critical';
              const isHigh = alert.severity === 'high';

              return (
                <div
                  key={alert.id}
                  className={`p-3 rounded-xl border flex items-start gap-2.5 text-xs ${
                    isCritical
                      ? 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-200'
                      : isHigh
                      ? 'border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-200'
                      : 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-200'
                  }`}
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold">{alert.title}</span>
                      <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/10">
                        {alert.threshold}% Trigger
                      </span>
                    </div>
                    <p className="text-[11px] opacity-90 mt-0.5">{alert.message}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4 Summary KPI Cards: Allocated, Spent, Remaining, Utilization % */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
            <span>Allocated Budget</span>
            <PiggyBank className="w-4 h-4 text-brand-500" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {formatCurrency(numMonthlyBudget, currency)}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Categories allocated: {formatCurrency(totalAllocatedCategories, currency)}
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
            <span>Spent ({formatMonthKeyLabel(selectedMonthKey)})</span>
            <TrendingDown className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {formatCurrency(totalSpentThisMonth, currency)}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Across {monthExpenses.length} transactions
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
            <span>Remaining</span>
            <Wallet className="w-4 h-4 text-emerald-500" />
          </div>
          <div
            className={`text-2xl font-extrabold tabular-nums ${
              isMonthlyOver
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {isMonthlyOver
              ? `-${formatCurrency(totalSpentThisMonth - numMonthlyBudget, currency)}`
              : formatCurrency(remainingMonthlyBudget, currency)}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {isMonthlyOver ? 'Exceeded planned monthly ceiling' : 'Available to spend'}
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
            <span>Utilization</span>
            <Percent className="w-4 h-4 text-accent-500" />
          </div>
          <div
            className={`text-2xl font-extrabold tabular-nums ${
              monthlyUtilizationPct >= 100
                ? 'text-rose-600 dark:text-rose-400'
                : monthlyUtilizationPct >= 90
                ? 'text-orange-500'
                : monthlyUtilizationPct >= 80
                ? 'text-amber-500'
                : 'text-slate-900 dark:text-white'
            }`}
          >
            {monthlyUtilizationPct}%
          </div>
          <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mt-2">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                monthlyUtilizationPct >= 100
                  ? 'bg-rose-500'
                  : monthlyUtilizationPct >= 90
                  ? 'bg-orange-500'
                  : monthlyUtilizationPct >= 80
                  ? 'bg-amber-500'
                  : 'bg-gradient-to-r from-brand-500 to-accent-500'
              }`}
              style={{ width: `${Math.min(100, monthlyUtilizationPct)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Budget Plan Editor Form */}
      <form onSubmit={handleSaveAll} className="space-y-6">
        <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-1 flex-1">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400">
                <PiggyBank className="w-4 h-4" />
                <span>Monthly Allowance Plan — {formatMonthKeyLabel(selectedMonthKey)}</span>
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                Set Total Monthly Budget &amp; Notes
              </h2>
              <input
                type="text"
                maxLength={300}
                value={budgetNotesInput}
                onChange={(e) => setBudgetNotesInput(e.target.value)}
                placeholder="Optional note (e.g. Exam month extra stationery, semester hostel dues)"
                className="w-full max-w-lg mt-2 px-3 py-2 bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>

            <div className="w-full lg:w-64">
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                Monthly Budget ({currency})
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 font-bold text-lg">
                  {currencySymbol}
                </div>
                <input
                  type="number"
                  min="1"
                  max="100000000"
                  step="any"
                  required
                  value={monthlyBudgetInput}
                  onChange={(e) => setMonthlyBudgetInput(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xl font-extrabold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500 tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* Allocation Buffer Bar */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between text-xs font-medium gap-2 mb-2">
              <span className="text-slate-600 dark:text-slate-300">
                Category Allocations Sum:{' '}
                <strong className="text-slate-900 dark:text-white tabular-nums">
                  {formatCurrency(totalAllocatedCategories, currency)}
                </strong>
              </span>
              <span
                className={
                  allocationDiff < 0
                    ? 'text-rose-600 dark:text-rose-400 font-bold'
                    : 'text-emerald-600 dark:text-emerald-400 font-semibold'
                }
              >
                {allocationDiff >= 0
                  ? `Unallocated Buffer: ${formatCurrency(allocationDiff, currency)}`
                  : `Overallocated by: ${formatCurrency(Math.abs(allocationDiff), currency)}`}
              </span>
            </div>

            <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  totalAllocatedCategories > numMonthlyBudget ? 'bg-rose-500' : 'bg-brand-500'
                }`}
                style={{
                  width: `${
                    numMonthlyBudget > 0
                      ? Math.min(100, (totalAllocatedCategories / numMonthlyBudget) * 100)
                      : 0
                  }%`,
                }}
              />
            </div>
          </div>
        </div>

        {/* Category-Wise Budgets Grid */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Category Budgets &amp; Utilization
            </h3>
            <span className="text-xs text-slate-400">8 Categories • Real-time DB Spends</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {CATEGORIES.map((cat) => {
              const meta = CATEGORY_DETAILS[cat];
              const limit = numericLimits[cat];
              const spent = monthCategorySpends[cat] || 0;
              const remaining = Math.max(0, limit - spent);
              const rawPct = limit > 0 ? Math.round((spent / limit) * 100) : 0;
              const barPct = Math.min(100, rawPct);

              const statusTone =
                limit === 0 && spent > 0
                  ? 'text-slate-500 dark:text-slate-400'
                  : rawPct >= 100
                  ? 'text-rose-600 dark:text-rose-400'
                  : rawPct >= 90
                  ? 'text-orange-500'
                  : rawPct >= 80
                  ? 'text-amber-500'
                  : 'text-emerald-600 dark:text-emerald-400';

              const barColor =
                rawPct >= 100
                  ? '#ef4444'
                  : rawPct >= 90
                  ? '#f97316'
                  : rawPct >= 80
                  ? '#f59e0b'
                  : meta.color;

              return (
                <div
                  key={cat}
                  className={`glass-panel rounded-2xl p-5 border transition-all ${
                    limit > 0 && rawPct >= 100
                      ? 'border-rose-500/50 bg-rose-500/5'
                      : limit > 0 && rawPct >= 80
                      ? 'border-amber-500/40'
                      : 'hover:border-brand-500/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border"
                        style={{
                          backgroundColor: `${meta.color}18`,
                          borderColor: `${meta.color}40`,
                          color: meta.color,
                        }}
                      >
                        <CategoryIcon category={cat} className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-bold text-slate-900 dark:text-white text-sm">
                          {cat}
                        </h4>
                        <p className="text-[11px] text-slate-400 leading-tight truncate">
                          {meta.studentHint}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <div className="w-24 sm:w-28 relative">
                        <span className="absolute inset-y-0 left-0 pl-2 flex items-center text-xs text-slate-400 pointer-events-none">
                          {currencySymbol}
                        </span>
                        <input
                          type="number"
                          min="0"
                          max="100000000"
                          step="any"
                          aria-label={`${cat} budget limit`}
                          value={categoryLimits[cat]}
                          onChange={(e) => handleLimitChange(cat, e.target.value)}
                          className="w-full pl-6 pr-2 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold text-right text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-brand-500 tabular-nums"
                        />
                      </div>

                      {limit > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteConfirm({
                              kind: 'category',
                              monthKey: selectedMonthKey,
                              category: cat,
                            })
                          }
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                          title={`Clear ${cat} budget`}
                          aria-label={`Delete ${cat} budget`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Spent, Remaining, Utilization % Progress */}
                  <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                    <div className="flex items-center justify-between text-xs gap-2 flex-wrap">
                      <span className="text-slate-500 dark:text-slate-400">
                        Spent:{' '}
                        <strong className="text-slate-800 dark:text-slate-200 tabular-nums">
                          {formatCurrency(spent, currency)}
                        </strong>
                        {limit > 0 && (
                          <span className="ml-2">
                            • Left:{' '}
                            <strong className="text-slate-800 dark:text-slate-200 tabular-nums">
                              {formatCurrency(remaining, currency)}
                            </strong>
                          </span>
                        )}
                      </span>
                      <span className={`font-bold tabular-nums ${statusTone}`}>
                        {limit === 0 && spent > 0
                          ? 'No limit set'
                          : limit > 0 && spent > limit
                          ? `${rawPct}% (Over by ${formatCurrency(spent - limit, currency)})`
                          : `${rawPct}% used`}
                      </span>
                    </div>

                    <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${barPct}%`,
                          backgroundColor: barColor,
                        }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Save Budget Plan Button */}
        <div className="sticky bottom-20 lg:bottom-6 z-20 pt-2 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-3 bg-gradient-to-r from-brand-600 to-accent-600 hover:from-brand-500 hover:to-accent-500 text-white font-bold rounded-2xl shadow-lg shadow-brand-500/25 active:scale-95 disabled:opacity-50 transition-all flex items-center gap-2 text-sm"
          >
            {saving ? (
              <>
                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Saving Budget Plan...</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>Save Budget Plan</span>
              </>
            )}
          </button>
        </div>
      </form>

      {/* Planned Budget vs Actual Expenses Chart */}
      <PlannedVsActualChart
        monthLabel={formatMonthKeyLabel(selectedMonthKey)}
        data={plannedVsActualChartData}
        currency={currency}
        currencySymbol={currencySymbol}
      />

      {/* Historical Spending Budget Recommendations */}
      <div className="glass-panel rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-brand-500/15 text-brand-500 flex items-center justify-center border border-brand-500/20">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white text-base">
                Historical Budget Recommendations
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Calculated from {historicalRecs.basedOnMonths} month(s) of real historical spending records
              </p>
            </div>
          </div>

          {historicalRecs.recommendations.length > 0 && (
            <button
              type="button"
              onClick={handleApplyRecommendations}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-500/15 hover:bg-brand-500/25 text-brand-600 dark:text-brand-300 border border-brand-500/30 text-xs font-semibold transition-all self-start sm:self-auto"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Apply Recommended Limits</span>
            </button>
          )}
        </div>

        {historicalRecs.recommendations.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {historicalRecs.recommendations.slice(0, 6).map((rec) => (
              <div
                key={rec.category}
                className="p-4 rounded-xl bg-white/50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
                    <CategoryIcon category={rec.category} className="w-4 h-4 text-brand-500" />
                    <span>{rec.category}</span>
                  </div>
                  <div className="text-xs font-bold tabular-nums">
                    <span className="text-slate-400 line-through mr-1.5">
                      {formatCurrency(rec.currentLimit, currency)}
                    </span>
                    <span
                      className={
                        rec.delta > 0
                          ? 'text-amber-500'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }
                    >
                      {formatCurrency(rec.recommendedLimit, currency)}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {rec.reason}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
            Your current category limits already align well with your historical spending averages.
          </div>
        )}
      </div>

      {/* Previous Monthly Budget History */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-200/70 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-accent-500" />
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white text-base">
                Monthly Budget History &amp; Planned vs Actual
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Review, edit, or delete saved monthly budget plans
              </p>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 text-xs uppercase text-slate-400 font-semibold">
                <th className="py-3.5 px-6">Month</th>
                <th className="py-3.5 px-4 text-right">Planned Budget</th>
                <th className="py-3.5 px-4 text-right">Actual Spent</th>
                <th className="py-3.5 px-4 text-right">Variance / Remaining</th>
                <th className="py-3.5 px-4 text-right">Utilization</th>
                <th className="py-3.5 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {budgetHistoryRows.map((row) => {
                const isSelected = row.monthKey === selectedMonthKey;
                const isOver = row.remaining < 0;

                return (
                  <tr
                    key={row.monthKey}
                    className={`transition-colors ${
                      isSelected
                        ? 'bg-brand-500/10'
                        : 'hover:bg-slate-50/60 dark:hover:bg-slate-800/35'
                    }`}
                  >
                    <td className="py-3.5 px-6 font-semibold text-slate-900 dark:text-white">
                      <div className="flex items-center gap-2">
                        <span>{row.label}</span>
                        {row.monthKey === currentMonthKey && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-brand-50 dark:bg-brand-950/70 text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-800">
                            Current
                          </span>
                        )}
                      </div>
                      {row.notes && (
                        <p className="text-[11px] text-slate-400 font-normal truncate max-w-xs">
                          {row.notes}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right font-bold text-slate-900 dark:text-white tabular-nums">
                      {formatCurrency(row.planned, currency)}
                    </td>
                    <td className="py-3.5 px-4 text-right text-slate-700 dark:text-slate-300 tabular-nums">
                      {formatCurrency(row.actual, currency)}
                    </td>
                    <td
                      className={`py-3.5 px-4 text-right font-bold tabular-nums ${
                        isOver
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {isOver
                        ? `-${formatCurrency(Math.abs(row.remaining), currency)}`
                        : `+${formatCurrency(row.remaining, currency)}`}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold tabular-nums ${
                          row.utilPct >= 100
                            ? 'bg-rose-500/15 text-rose-500'
                            : row.utilPct >= 80
                            ? 'bg-amber-500/15 text-amber-500'
                            : 'bg-emerald-500/15 text-emerald-500'
                        }`}
                      >
                        {row.utilPct}%
                      </span>
                    </td>
                    <td className="py-3.5 px-6 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setSelectedMonthKey(row.monthKey)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-brand-500 hover:bg-brand-500/10 transition-colors"
                          title="Edit or inspect month budget"
                          aria-label={`Edit ${row.label} budget`}
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        {row.hasRecord && (
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteConfirm({
                                kind: 'month',
                                monthKey: row.monthKey,
                                label: row.label,
                              })
                            }
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                            title="Delete month budget"
                            aria-label={`Delete ${row.label} budget`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Monthly Budget Modal */}
      {isCreateModalOpen &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm animate-fade-in">
            <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0d1424] border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <PiggyBank className="w-5 h-5 text-brand-500" />
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Create Monthly Budget
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  aria-label="Close modal"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCreateMonthBudget} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                    Select Month
                  </label>
                  <input
                    type="month"
                    required
                    value={newMonthKey}
                    onChange={(e) => setNewMonthKey(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                    Total Budget ({currency})
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="100000000"
                    step="any"
                    required
                    value={newMonthAmount}
                    onChange={(e) => setNewMonthAmount(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-base font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                    Notes (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={300}
                    value={newMonthNotes}
                    onChange={(e) => setNewMonthNotes(e.target.value)}
                    placeholder="e.g. Next semester target plan"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsCreateModalOpen(false)}
                    className="px-4 py-2 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-brand-600 to-accent-600 hover:from-brand-500 hover:to-accent-500 shadow-sm"
                  >
                    Create Budget
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* Confirm Delete Dialog */}
      <ConfirmDialog
        isOpen={Boolean(deleteConfirm)}
        title={
          deleteConfirm?.kind === 'month'
            ? `Delete ${deleteConfirm.label} Budget?`
            : `Clear ${deleteConfirm?.category || ''} Limit?`
        }
        message={
          deleteConfirm?.kind === 'month'
            ? `This will remove the monthly budget and all category allocations for ${deleteConfirm.label}. Your expenses will remain untouched.`
            : `This will remove the ${deleteConfirm?.category || ''} limit for ${formatMonthKeyLabel(selectedMonthKey)}.`
        }
        confirmLabel="Delete"
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteConfirm(null)}
      />
    </div>
  );
};
