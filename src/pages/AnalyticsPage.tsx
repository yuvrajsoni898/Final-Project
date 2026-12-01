import React, { useState, useEffect, useMemo } from 'react';
import {
  BarChart as BarChartIcon,
  PieChart as PieChartIcon,
  TrendingUp,
  TrendingDown,
  Download,
  Calendar,
  FileText,
  Printer,
  ArrowUpRight,
  ArrowDownRight,
  Wallet,
  PiggyBank,
  Award,
  Layers,
  ExternalLink,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  BarChart,
  Bar,
  Legend,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { expenseService } from '../services/expenseService';
import { incomeService } from '../services/incomeService';
import {
  AnalyticsDatePreset,
  computeAnalyticsSummary,
} from '../services/analyticsEngine';
import type { Expense, Income, CategoryBudget, ExpenseCategory } from '../types';
import { CATEGORIES } from '../types';
import {
  downloadCsvFile,
  formatCurrency,
  formatDate,
  getCurrencySymbol,
  toLocalDateString,
} from '../utils/formatters';
import { downloadFinancialPdfReport } from '../utils/pdfReport';
import { CategoryIcon } from '../components/common/CategoryIcon';

const DATE_PRESETS: Array<{ id: AnalyticsDatePreset; label: string }> = [
  { id: 'current_week', label: 'Current Week' },
  { id: 'current_month', label: 'Current Month' },
  { id: 'previous_month', label: 'Previous Month' },
  { id: 'current_year', label: 'Current Year' },
  { id: 'custom', label: 'Custom Range' },
];

export const AnalyticsPage: React.FC = () => {
  const { user, profile } = useAuth();
  const { showToast } = useToast();

  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [incomes, setIncomes] = useState<Income[]>([]);
  const [categoryBudgets, setCategoryBudgets] = useState<CategoryBudget[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filters
  const [datePreset, setDatePreset] = useState<AnalyticsDatePreset>('current_month');
  const [selectedCategory, setSelectedCategory] = useState<'All' | ExpenseCategory>('All');
  const [customStartDate, setCustomStartDate] = useState<string>(() => {
    const now = new Date();
    return toLocalDateString(new Date(now.getFullYear(), now.getMonth(), 1));
  });
  const [customEndDate, setCustomEndDate] = useState<string>(() => toLocalDateString());

  const currency = profile?.currency || 'INR';
  const currencySymbol = getCurrencySymbol(currency);
  const lookerUrl = import.meta.env.VITE_LOOKER_URL || '';

  const loadData = async () => {
    if (!user) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [expRes, incRes, catRes] = await Promise.all([
        expenseService.getExpenses(user.id),
        incomeService.getIncomes(user.id),
        expenseService.getCategoryBudgets(user.id),
      ]);

      if (expRes.error) throw expRes.error;
      if (incRes.error) throw incRes.error;

      setExpenses(expRes.data || []);
      setIncomes(incRes.data || []);
      setCategoryBudgets(catRes.data || []);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load analytics data';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [user]);

  const summary = useMemo(
    () =>
      computeAnalyticsSummary({
        expenses,
        incomes,
        categoryBudgets,
        filters: {
          datePreset,
          category: selectedCategory,
          customStartDate,
          customEndDate,
        },
      }),
    [expenses, incomes, categoryBudgets, datePreset, selectedCategory, customStartDate, customEndDate]
  );

  const nonZeroCategoryBreakdown = useMemo(
    () => summary.categoryBreakdown.filter((c) => c.amount > 0),
    [summary.categoryBreakdown]
  );

  const handleExportTransactionsCsv = () => {
    if (summary.filteredExpenses.length === 0 && summary.filteredIncomes.length === 0) {
      showToast('No matching transactions for the selected filters', 'info');
      return;
    }

    const headers = ['Type', 'Date', 'Description', 'Category/Source', 'Payment Method', 'Amount', 'Notes'];
    const rows: Array<Array<string | number>> = [
      ...summary.filteredIncomes.map((inc) => [
        'Income',
        inc.date,
        inc.description,
        inc.source,
        inc.payment_method,
        inc.amount,
        inc.notes || '',
      ]),
      ...summary.filteredExpenses.map((exp) => [
        'Expense',
        exp.date,
        exp.description,
        exp.category,
        exp.payment_method,
        -Math.abs(Number(exp.amount)),
        exp.notes || '',
      ]),
    ].sort((a, b) => String(b[1]).localeCompare(String(a[1])));

    downloadCsvFile(
      `PocketPilot_Analytics_${datePreset}_${selectedCategory}_${toLocalDateString()}.csv`,
      headers,
      rows
    );
    showToast('Filtered transactions exported to CSV!', 'success');
  };

  const handleExportCategoryCsv = () => {
    const activeCats = summary.categoryBreakdown.filter((c) => c.amount > 0);
    if (activeCats.length === 0) {
      showToast('No category spending found for the selected filters', 'info');
      return;
    }

    const headers = ['Category', 'Transactions', 'Total Spent', 'Share %', 'Planned Limit'];
    const rows = activeCats.map((c) => [
      c.category,
      c.count,
      c.amount,
      `${c.sharePercent}%`,
      c.budgetLimit,
    ]);

    downloadCsvFile(
      `PocketPilot_Category_Report_${datePreset}_${toLocalDateString()}.csv`,
      headers,
      rows
    );
    showToast('Category-wise report exported to CSV!', 'success');
  };

  const handleDownloadPdf = () => {
    const txRows = [
      ...summary.filteredIncomes.map((inc) => ({
        date: inc.date,
        type: 'Income',
        title: inc.description,
        category: inc.source,
        amount: `+${formatCurrency(Number(inc.amount), currency)}`,
      })),
      ...summary.filteredExpenses.map((exp) => ({
        date: exp.date,
        type: 'Expense',
        title: exp.description,
        category: exp.category,
        amount: `-${formatCurrency(Number(exp.amount), currency)}`,
      })),
    ].sort((a, b) => b.date.localeCompare(a.date));

    downloadFinancialPdfReport({
      filename: `PocketPilot_Report_${datePreset}_${selectedCategory}_${toLocalDateString()}.pdf`,
      title: 'PocketPilot Financial Analytics Report',
      periodLabel: summary.periodLabel,
      categoryFilterLabel: selectedCategory,
      currency,
      summaryRows: [
        { label: 'Total Income', value: formatCurrency(summary.totalIncome, currency) },
        { label: 'Total Expenses', value: formatCurrency(summary.totalExpenses, currency) },
        {
          label: 'Net Savings',
          value: `${formatCurrency(summary.netSavings, currency)} (${summary.savingsRatePercent}%)`,
        },
        {
          label: 'Average Daily Expenditure',
          value: `${formatCurrency(summary.averageDailyExpenditure, currency)} / day`,
        },
        {
          label: 'Highest Spending Day',
          value: summary.highestSpendingDay
            ? `${summary.highestSpendingDay.date} (${formatCurrency(summary.highestSpendingDay.amount, currency)})`
            : 'None',
        },
        {
          label: 'Lowest Spending Day',
          value: summary.lowestSpendingDay
            ? `${summary.lowestSpendingDay.date} (${formatCurrency(summary.lowestSpendingDay.amount, currency)})`
            : 'None',
        },
      ],
      categoryRows: summary.categoryBreakdown
        .filter((c) => c.amount > 0)
        .map((c) => ({
          category: c.category,
          amount: formatCurrency(c.amount, currency),
          share: `${c.sharePercent}%`,
          count: c.count,
        })),
      transactionRows: txRows,
    });
    showToast('PDF financial report downloaded!', 'success');
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse pb-12 max-w-7xl mx-auto">
        <div className="h-16 rounded-2xl bg-slate-200/70 dark:bg-slate-800/50" />
        <div className="h-24 rounded-2xl bg-slate-200/70 dark:bg-slate-800/50" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 rounded-2xl bg-slate-200/70 dark:bg-slate-800/50" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-72 rounded-2xl bg-slate-200/70 dark:bg-slate-800/50" />
          <div className="h-72 rounded-2xl bg-slate-200/70 dark:bg-slate-800/50" />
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
            Could not load analytics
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
      {/* Header & Quick Export Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
              Advanced Analytics
            </h1>
            <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-brand-50 dark:bg-brand-950/70 text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-800">
              {summary.periodLabel}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Weekly, monthly, and yearly intelligence, income vs expense cashflow, savings trends, and filtered exports
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-brand-600 to-accent-600 hover:from-brand-500 hover:to-accent-500 text-white text-xs font-semibold shadow-sm active:scale-95 transition-all"
          >
            <FileText className="w-4 h-4" />
            <span>Download PDF</span>
          </button>

          <button
            type="button"
            onClick={handleExportTransactionsCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1424] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-all"
          >
            <Download className="w-4 h-4 text-accent-500" />
            <span>Transactions CSV</span>
          </button>

          <button
            type="button"
            onClick={handleExportCategoryCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1424] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-all"
          >
            <Layers className="w-4 h-4 text-brand-500" />
            <span>Category CSV</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1424] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-all"
            title="Print Financial Summary"
          >
            <Printer className="w-4 h-4" />
            <span className="hidden sm:inline">Print</span>
          </button>
        </div>
      </div>

      {/* Interactive Filter Toolbar */}
      <div className="glass-panel rounded-2xl p-4 sm:p-5 space-y-3 no-print">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold text-slate-400 mr-1 flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" /> Period:
            </span>
            {DATE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => setDatePreset(preset.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                  datePreset === preset.id
                    ? 'bg-brand-600 text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="analytics-category-filter"
              className="text-xs font-semibold text-slate-400 shrink-0"
            >
              Category:
            </label>
            <select
              id="analytics-category-filter"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value as 'All' | ExpenseCategory)}
              className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="All">All Categories</option>
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        {datePreset === 'custom' && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/70">
            <span className="text-xs font-semibold text-slate-400">Custom Range:</span>
            <input
              type="date"
              value={customStartDate}
              onChange={(e) => setCustomStartDate(e.target.value)}
              aria-label="Custom start date"
              className="px-2.5 py-1 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
            />
            <span className="text-xs text-slate-400">to</span>
            <input
              type="date"
              value={customEndDate}
              onChange={(e) => setCustomEndDate(e.target.value)}
              aria-label="Custom end date"
              className="px-2.5 py-1 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
            />
            {customStartDate > customEndDate && (
              <span className="text-xs text-rose-500 font-semibold">
                Start date is after end date
              </span>
            )}
          </div>
        )}
      </div>

      {/* Primary KPI Cards (Filtered Period) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
            <span>Filtered Expenses</span>
            <TrendingDown className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {formatCurrency(summary.totalExpenses, currency)}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {summary.filteredExpenses.length} transactions in range
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
            <span>Period Income</span>
            <TrendingUp className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {formatCurrency(summary.totalIncome, currency)}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {summary.filteredIncomes.length} income entries in range
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
            <span>Net Savings Trend</span>
            <PiggyBank className="w-4 h-4 text-brand-500" />
          </div>
          <div
            className={`text-2xl sm:text-3xl font-extrabold tabular-nums ${
              summary.netSavings >= 0
                ? 'text-slate-900 dark:text-white'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {formatCurrency(summary.netSavings, currency)}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Savings rate: {summary.savingsRatePercent}%
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
            <span>Avg Daily Expenditure</span>
            <Wallet className="w-4 h-4 text-accent-500" />
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {formatCurrency(summary.averageDailyExpenditure, currency)}
            <span className="text-xs font-normal text-slate-400 ml-1">/ day</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Across {summary.daySpan} day(s)
          </p>
        </div>
      </div>

      {/* Weekly / Monthly / Yearly Rollups + Highest & Lowest Spending Days */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
        <div className="glass-panel rounded-2xl p-4">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Weekly Spend
          </span>
          <div className="text-lg font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">
            {formatCurrency(summary.currentWeekTotal, currency)}
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Prev week: {formatCurrency(summary.previousWeekTotal, currency)}
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-4">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Monthly Spend
          </span>
          <div className="text-lg font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">
            {formatCurrency(summary.currentMonthTotal, currency)}
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Prev month: {formatCurrency(summary.previousMonthTotal, currency)}
            {summary.monthOverMonthPercent !== null
              ? ` (${summary.monthOverMonthPercent >= 0 ? '+' : ''}${summary.monthOverMonthPercent}%)`
              : ''}
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-4">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Yearly Spend ({new Date().getFullYear()})
          </span>
          <div className="text-lg font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">
            {formatCurrency(summary.currentYearTotal, currency)}
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {selectedCategory === 'All' ? 'All categories' : `${selectedCategory} only`}
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-4 border-rose-500/20">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-rose-500">
              Highest Spending Day
            </span>
            <ArrowUpRight className="w-3.5 h-3.5 text-rose-500" />
          </div>
          {summary.highestSpendingDay ? (
            <>
              <div className="text-lg font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">
                {formatCurrency(summary.highestSpendingDay.amount, currency)}
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {formatDate(summary.highestSpendingDay.date)} ({summary.highestSpendingDay.count} txns)
              </p>
            </>
          ) : (
            <p className="text-xs text-slate-400 mt-2">No expenses in period</p>
          )}
        </div>

        <div className="glass-panel rounded-2xl p-4 border-emerald-500/20">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-500">
              Lowest Spending Day
            </span>
            <ArrowDownRight className="w-3.5 h-3.5 text-emerald-500" />
          </div>
          {summary.lowestSpendingDay ? (
            <>
              <div className="text-lg font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">
                {formatCurrency(summary.lowestSpendingDay.amount, currency)}
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {formatDate(summary.lowestSpendingDay.date)} ({summary.lowestSpendingDay.count} txns)
              </p>
            </>
          ) : (
            <p className="text-xs text-slate-400 mt-2">No expenses in period</p>
          )}
        </div>
      </div>

      {/* ROW 1 CHARTS: Interactive Line Chart (Expenses & Savings Trends) + Income vs Expense Bar Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-panel rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-brand-500" />
              <h3 className="font-bold text-slate-900 dark:text-white">
                Expenditure &amp; Savings Trend (Line)
              </h3>
            </div>
            <span className="text-xs text-slate-400">{summary.periodLabel}</span>
          </div>

          {summary.timelineSeries.length > 0 ? (
            <div className="w-full h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={summary.timelineSeries}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#334155" opacity={0.2} />
                  <XAxis dataKey="label" stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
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
                      name === 'expenses' ? 'Expenses' : 'Net Savings',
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
                  <Line
                    type="monotone"
                    dataKey="expenses"
                    name="Expenses"
                    stroke="#8b5cf6"
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="savings"
                    name="Savings Trend"
                    stroke="#10b981"
                    strokeWidth={2}
                    dot={{ r: 2.5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-64 flex items-center justify-center text-xs text-slate-400">
              No timeline data available for the selected filter.
            </div>
          )}
        </div>

        {/* Income vs Expense Comparison Bar Chart */}
        <div className="glass-panel rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <BarChartIcon className="w-5 h-5 text-emerald-500" />
              <h3 className="font-bold text-slate-900 dark:text-white">
                Income vs Expense Comparison
              </h3>
            </div>
            <span className="text-xs text-slate-400">Cashflow</span>
          </div>

          {summary.timelineSeries.length > 0 ? (
            <div className="w-full h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary.timelineSeries}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#334155" opacity={0.2} />
                  <XAxis dataKey="label" stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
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
                      name,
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
                  <Bar dataKey="income" name="Income" fill="#10b981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="expenses" name="Expenses" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-64 flex items-center justify-center text-xs text-slate-400">
              No cashflow data for the selected filter.
            </div>
          )}
        </div>
      </div>

      {/* ROW 2 CHARTS: Category Donut + Category Distribution + Top 5 Categories */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Donut Chart */}
        <div className="glass-panel rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <PieChartIcon className="w-5 h-5 text-brand-500" />
              <h3 className="font-bold text-slate-900 dark:text-white">
                Category Donut
              </h3>
            </div>
            <span className="text-xs text-slate-400 tabular-nums">
              {formatCurrency(summary.totalExpenses, currency)}
            </span>
          </div>

          {nonZeroCategoryBreakdown.length > 0 ? (
            <div className="space-y-4">
              <div className="w-full h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={nonZeroCategoryBreakdown}
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={78}
                      paddingAngle={3}
                      dataKey="amount"
                      nameKey="category"
                    >
                      {nonZeroCategoryBreakdown.map((entry, idx) => (
                        <Cell key={`cat-cell-${idx}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: number) => [formatCurrency(val, currency), 'Spent']}
                      contentStyle={{
                        backgroundColor: '#0b1120',
                        borderColor: '#1e293b',
                        borderRadius: '10px',
                        color: '#fff',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1 text-xs">
                {nonZeroCategoryBreakdown.map((c) => (
                  <div key={c.category} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: c.color }} />
                      <span className="text-slate-700 dark:text-slate-300 font-medium">
                        {c.category}
                      </span>
                    </div>
                    <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                      {formatCurrency(c.amount, currency)} ({c.sharePercent}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="h-64 flex flex-col items-center justify-center text-center text-xs text-slate-400">
              <PieChartIcon className="w-10 h-10 stroke-1 text-slate-300 dark:text-slate-700 mb-2" />
              <span>No expenses found for this period/category filter.</span>
            </div>
          )}
        </div>

        {/* Category Distribution Bar Chart */}
        <div className="glass-panel rounded-2xl p-6">
          <div className="flex items-center gap-2 mb-4">
            <BarChartIcon className="w-5 h-5 text-accent-500" />
            <h3 className="font-bold text-slate-900 dark:text-white">
              Category Distribution
            </h3>
          </div>

          {nonZeroCategoryBreakdown.length > 0 ? (
            <div className="w-full h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={nonZeroCategoryBreakdown} layout="vertical" margin={{ left: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#334155" opacity={0.2} />
                  <XAxis
                    type="number"
                    stroke="#94a3b8"
                    fontSize={11}
                    tickFormatter={(val) => `${currencySymbol}${val}`}
                  />
                  <YAxis
                    type="category"
                    dataKey="category"
                    stroke="#94a3b8"
                    fontSize={11}
                    width={86}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    formatter={(val: number) => [formatCurrency(val, currency), 'Spent']}
                    contentStyle={{
                      backgroundColor: '#0b1120',
                      borderColor: '#1e293b',
                      borderRadius: '10px',
                      color: '#fff',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="amount" radius={[0, 6, 6, 0]}>
                    {nonZeroCategoryBreakdown.map((entry, idx) => (
                      <Cell key={`dist-${idx}`} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-72 flex items-center justify-center text-xs text-slate-400">
              No category distribution data available.
            </div>
          )}
        </div>

        {/* Top Five Spending Categories */}
        <div className="glass-panel rounded-2xl p-6">
          <div className="flex items-center gap-2 mb-4">
            <Award className="w-5 h-5 text-amber-500" />
            <h3 className="font-bold text-slate-900 dark:text-white">
              Top 5 Spending Categories
            </h3>
          </div>

          {summary.topFiveCategories.length > 0 ? (
            <div className="space-y-3.5">
              {summary.topFiveCategories.map((cat, idx) => (
                <div key={cat.category} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                      <span className="w-5 h-5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-bold flex items-center justify-center text-slate-500">
                        {idx + 1}
                      </span>
                      <CategoryIcon category={cat.category} className="w-4 h-4 text-brand-500" />
                      <span>{cat.category}</span>
                    </div>
                    <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                      {formatCurrency(cat.amount, currency)}{' '}
                      <span className="text-slate-400 font-normal">({cat.sharePercent}%)</span>
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${cat.sharePercent}%`, backgroundColor: cat.color }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="h-64 flex items-center justify-center text-xs text-slate-400">
              No categories logged for the selected filters.
            </div>
          )}
        </div>
      </div>

      {/* ROW 3 CHARTS: Monthly Comparison & Yearly 12-Month Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-panel rounded-2xl p-6">
          <div className="mb-4">
            <h3 className="font-bold text-slate-900 dark:text-white text-base">
              Selected Period vs Previous Month (By Category)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Side-by-side category comparison against last month
            </p>
          </div>
          <div className="w-full h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary.monthlyComparisonByCategory}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#334155" opacity={0.2} />
                <XAxis dataKey="category" stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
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
                    name,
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
                <Bar dataKey="currentPeriod" name="Selected Period" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                <Bar dataKey="previousMonth" name="Previous Month" fill="#64748b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-6">
          <div className="mb-4">
            <h3 className="font-bold text-slate-900 dark:text-white text-base">
              Yearly Analytics ({new Date().getFullYear()} Monthly Trend)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              12-month Income, Expenses, and Savings progression
            </p>
          </div>
          <div className="w-full h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary.yearlyMonthlySeries}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#334155" opacity={0.2} />
                <XAxis dataKey="month" stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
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
                    name,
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
                <Bar dataKey="income" name="Income" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="expenses" name="Expenses" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Optional Embedded Looker Studio Report */}
      {lookerUrl && (
        <div className="glass-panel rounded-2xl p-6 border border-brand-500/20">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white text-base">
                Google Looker Studio Live Embed
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                External BI dashboard configured via <code>VITE_LOOKER_URL</code>
              </p>
            </div>
            <a
              href={lookerUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1424] text-xs font-semibold text-brand-600 dark:text-brand-400 self-start sm:self-auto"
            >
              <span>Open in Looker Studio</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
          <div className="w-full rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <iframe
              src={lookerUrl}
              title="PocketPilot Looker Studio Report"
              className="w-full h-[520px] border-0"
              allowFullScreen
              sandbox="allow-storage-access-by-user-activation allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
            />
          </div>
        </div>
      )}
    </div>
  );
};
