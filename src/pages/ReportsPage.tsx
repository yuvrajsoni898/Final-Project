import React, { useState, useEffect, useMemo } from 'react';
import {
  FileBarChart2,
  FileText,
  Download,
  Printer,
  TrendingUp,
  TrendingDown,
  Wallet,
  PiggyBank,
  Calendar,
  Layers,
  ExternalLink,
  AlertCircle,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { expenseService } from '../services/expenseService';
import { incomeService } from '../services/incomeService';
import {
  AnalyticsDatePreset,
  computeAnalyticsSummary,
} from '../services/analyticsEngine';
import type { Expense, Income, CategoryBudget, ExpenseCategory } from '../types';
import { CATEGORIES, PAYMENT_METHODS } from '../types';
import {
  downloadCsvFile,
  formatCurrency,
  formatDate,
  toLocalDateString,
} from '../utils/formatters';
import { downloadFinancialPdfReport } from '../utils/pdfReport';
import { CategoryIcon } from '../components/common/CategoryIcon';

const PERIOD_OPTIONS: Array<{ id: AnalyticsDatePreset; label: string }> = [
  { id: 'current_week', label: 'Current Week' },
  { id: 'current_month', label: 'Current Month' },
  { id: 'previous_month', label: 'Previous Month' },
  { id: 'current_year', label: 'Current Year' },
  { id: 'custom', label: 'Custom Date Range' },
];

export const ReportsPage: React.FC = () => {
  const { user, profile } = useAuth();
  const { showToast } = useToast();

  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [incomes, setIncomes] = useState<Income[]>([]);
  const [categoryBudgets, setCategoryBudgets] = useState<CategoryBudget[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filters synchronized with Analytics
  const [datePreset, setDatePreset] = useState<AnalyticsDatePreset>('current_month');
  const [selectedCategory, setSelectedCategory] = useState<'All' | ExpenseCategory>('All');
  const [customStartDate, setCustomStartDate] = useState<string>(() => {
    const now = new Date();
    return toLocalDateString(new Date(now.getFullYear(), now.getMonth(), 1));
  });
  const [customEndDate, setCustomEndDate] = useState<string>(() => toLocalDateString());

  const currency = profile?.currency || 'INR';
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
      const msg = err instanceof Error ? err.message : 'Failed to load financial report data';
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

  // Payment method summary (matching filtered expenses)
  const paymentMethodSummary = useMemo(() => {
    return PAYMENT_METHODS.map((pm) => {
      const items = summary.filteredExpenses.filter((e) => e.payment_method === pm);
      const total = items.reduce((s, e) => s + Number(e.amount), 0);
      const pct =
        summary.totalExpenses > 0 ? Math.round((total / summary.totalExpenses) * 100) : 0;
      return { method: pm, count: items.length, total, pct };
    });
  }, [summary.filteredExpenses, summary.totalExpenses]);

  const combinedTransactions = useMemo(() => {
    const expRows = summary.filteredExpenses.map((e) => ({
      id: `exp-${e.id}`,
      date: e.date,
      type: 'Expense' as const,
      title: e.description,
      category: e.category,
      method: e.payment_method,
      rawAmount: -Math.abs(Number(e.amount)),
      formattedAmount: `-${formatCurrency(Number(e.amount), currency)}`,
      notes: e.notes || '',
    }));

    const incRows = summary.filteredIncomes.map((i) => ({
      id: `inc-${i.id}`,
      date: i.date,
      type: 'Income' as const,
      title: i.description,
      category: i.source,
      method: i.payment_method,
      rawAmount: Number(i.amount),
      formattedAmount: `+${formatCurrency(Number(i.amount), currency)}`,
      notes: i.notes || '',
    }));

    return [...expRows, ...incRows].sort((a, b) => b.date.localeCompare(a.date));
  }, [summary.filteredExpenses, summary.filteredIncomes, currency]);

  const [statementPage, setStatementPage] = useState(1);
  const statementPageSize = 20;

  useEffect(() => {
    setStatementPage(1);
  }, [datePreset, selectedCategory, customStartDate, customEndDate]);

  const statementTotalPages = Math.max(1, Math.ceil(combinedTransactions.length / statementPageSize));
  const safeStatementPage = Math.min(statementPage, statementTotalPages);
  const paginatedStatementTransactions = useMemo(() => {
    const start = (safeStatementPage - 1) * statementPageSize;
    return combinedTransactions.slice(start, start + statementPageSize);
  }, [combinedTransactions, safeStatementPage]);

  const handleDownloadPdf = () => {
    downloadFinancialPdfReport({
      filename: `PocketPilot_Monthly_Report_${datePreset}_${selectedCategory}_${toLocalDateString()}.pdf`,
      title: 'PocketPilot Financial Statement & Report',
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
      transactionRows: combinedTransactions.map((t) => ({
        date: t.date,
        type: t.type,
        title: t.title,
        category: t.category,
        amount: t.formattedAmount,
      })),
    });
    showToast('Monthly / filtered PDF report downloaded!', 'success');
  };

  const handleExportTransactionsCsv = () => {
    if (combinedTransactions.length === 0) {
      showToast('No transactions match the selected filters to export', 'info');
      return;
    }

    const headers = ['Type', 'Date', 'Description', 'Category/Source', 'Payment Method', 'Amount', 'Notes'];
    const rows = combinedTransactions.map((t) => [
      t.type,
      t.date,
      t.title,
      t.category,
      t.method,
      t.rawAmount,
      t.notes,
    ]);

    downloadCsvFile(
      `PocketPilot_Transactions_${datePreset}_${selectedCategory}_${toLocalDateString()}.csv`,
      headers,
      rows
    );
    showToast(`Exported ${combinedTransactions.length} filtered transactions to CSV!`, 'success');
  };

  const handleExportCategoryCsv = () => {
    const activeCats = summary.categoryBreakdown.filter((c) => c.amount > 0);
    if (activeCats.length === 0) {
      showToast('No category spending in the selected filters to export', 'info');
      return;
    }

    const headers = ['Category', 'Transactions', 'Total Spent', 'Share %', 'Target Limit'];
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

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse pb-12 max-w-6xl mx-auto">
        <div className="h-16 rounded-2xl bg-slate-200/70 dark:bg-slate-800/50" />
        <div className="h-24 rounded-2xl bg-slate-200/70 dark:bg-slate-800/50" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 rounded-2xl bg-slate-200/70 dark:bg-slate-800/50" />
          ))}
        </div>
        <div className="h-72 rounded-2xl bg-slate-200/70 dark:bg-slate-800/50" />
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="glass-panel rounded-2xl p-8 text-center space-y-4 max-w-lg mx-auto my-12">
        <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Could not load financial report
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
      {/* Header & Export Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
              Financial Reports
            </h1>
            <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-brand-50 dark:bg-brand-950/70 text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-800">
              {summary.periodLabel}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Download monthly reports in PDF, export filtered transactions to CSV, generate category-wise statements, or print summaries
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-brand-600 to-accent-600 hover:from-brand-500 hover:to-accent-500 text-white text-xs font-semibold shadow-sm active:scale-95 transition-all"
          >
            <FileText className="w-4 h-4" />
            <span>Download Monthly PDF</span>
          </button>

          <button
            type="button"
            onClick={handleExportTransactionsCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1424] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-all"
          >
            <Download className="w-4 h-4 text-accent-500" />
            <span>Export Transactions CSV</span>
          </button>

          <button
            type="button"
            onClick={handleExportCategoryCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1424] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-all"
          >
            <Layers className="w-4 h-4 text-brand-500" />
            <span>Category Report CSV</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1424] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-all"
          >
            <Printer className="w-4 h-4" />
            <span>Print Summary</span>
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="glass-panel rounded-2xl p-4 sm:p-5 space-y-3 no-print">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold text-slate-400 mr-1 flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" /> Report Period:
            </span>
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDatePreset(opt.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                  datePreset === opt.id
                    ? 'bg-brand-600 text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="report-category-filter" className="text-xs font-semibold text-slate-400">
              Category:
            </label>
            <select
              id="report-category-filter"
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
              aria-label="Report start date"
              className="px-2.5 py-1 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
            />
            <span className="text-xs text-slate-400">to</span>
            <input
              type="date"
              value={customEndDate}
              onChange={(e) => setCustomEndDate(e.target.value)}
              aria-label="Report end date"
              className="px-2.5 py-1 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
            />
          </div>
        )}
      </div>

      {/* Statement Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
            <span>Total Income</span>
            <TrendingUp className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {formatCurrency(summary.totalIncome, currency)}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {summary.filteredIncomes.length} income entries
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
            <span>Total Expenses</span>
            <TrendingDown className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
            {formatCurrency(summary.totalExpenses, currency)}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {summary.filteredExpenses.length} expense entries
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
            <span>Net Cashflow / Savings</span>
            <Wallet className="w-4 h-4 text-brand-500" />
          </div>
          <div
            className={`text-2xl font-extrabold tabular-nums ${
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
            <span>Avg Daily Spend</span>
            <PiggyBank className="w-4 h-4 text-accent-500" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {formatCurrency(summary.averageDailyExpenditure, currency)}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Over {summary.daySpan} day(s)
          </p>
        </div>
      </div>

      {/* Category-Wise Report Table */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileBarChart2 className="w-5 h-5 text-brand-500" />
            <h2 className="font-bold text-base text-slate-900 dark:text-white">
              Category-Wise Expense Report
            </h2>
          </div>
          <span className="text-xs text-slate-400 tabular-nums">
            Total: {formatCurrency(summary.totalExpenses, currency)}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 text-xs uppercase text-slate-400 font-semibold">
                <th className="py-3.5 px-6">Category</th>
                <th className="py-3.5 px-4 text-right">Entries</th>
                <th className="py-3.5 px-4 text-right">Actual Spend</th>
                <th className="py-3.5 px-4 text-right">Monthly Limit</th>
                <th className="py-3.5 px-6 text-right">Share</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {summary.categoryBreakdown
                .filter((r) => selectedCategory === 'All' || r.category === selectedCategory)
                .map((row) => (
                  <tr key={row.category} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                    <td className="py-3.5 px-6 font-semibold text-slate-900 dark:text-white">
                      <div className="flex items-center gap-2.5">
                        <CategoryIcon category={row.category} className="w-4 h-4 text-brand-500" />
                        <span>{row.category}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right text-slate-500 dark:text-slate-400 tabular-nums">
                      {row.count}
                    </td>
                    <td className="py-3.5 px-4 text-right font-bold text-slate-900 dark:text-white tabular-nums">
                      {formatCurrency(row.amount, currency)}
                    </td>
                    <td className="py-3.5 px-4 text-right text-slate-500 dark:text-slate-400 tabular-nums">
                      {row.budgetLimit > 0 ? formatCurrency(row.budgetLimit, currency) : '—'}
                    </td>
                    <td className="py-3.5 px-6 text-right text-xs font-semibold text-brand-600 dark:text-brand-400 tabular-nums">
                      {row.sharePercent}%
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Payment Channel Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {paymentMethodSummary.map((pm) => (
          <div key={pm.method} className="glass-panel rounded-2xl p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {pm.method} Channel
              </span>
              <span className="text-xs font-bold text-brand-600 dark:text-brand-400">
                {pm.pct}%
              </span>
            </div>
            <div className="text-xl font-extrabold text-slate-900 dark:text-white tabular-nums">
              {formatCurrency(pm.total, currency)}
            </div>
            <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-brand-500 to-accent-500"
                style={{ width: `${pm.pct}%` }}
              />
            </div>
            <p className="text-xs text-slate-400">{pm.count} transactions</p>
          </div>
        ))}
      </div>

      {/* Filtered Transactions Statement Preview */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-200/70 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="font-bold text-base text-slate-900 dark:text-white">
              Statement Transactions ({combinedTransactions.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Exact records included in your PDF &amp; CSV exports
            </p>
          </div>
        </div>

        {combinedTransactions.length > 0 ? (
          <>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 text-xs uppercase text-slate-400 font-semibold">
                  <th className="py-3 px-6">Date</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4">Category / Source</th>
                  <th className="py-3 px-6 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {paginatedStatementTransactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                    <td className="py-3 px-6 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatDate(tx.date)}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                          tx.type === 'Income'
                            ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {tx.type}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">
                      {tx.title}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 dark:text-slate-400">
                      {tx.category} ({tx.method})
                    </td>
                    <td
                      className={`py-3 px-6 text-right font-bold tabular-nums whitespace-nowrap ${
                        tx.type === 'Income'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {tx.formattedAmount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {combinedTransactions.length > statementPageSize && (
            <div className="px-4 sm:px-6 py-3.5 border-t border-slate-200/70 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Showing{' '}
                <strong className="text-slate-900 dark:text-white">
                  {(safeStatementPage - 1) * statementPageSize + 1}
                </strong>
                –
                <strong className="text-slate-900 dark:text-white">
                  {Math.min(safeStatementPage * statementPageSize, combinedTransactions.length)}
                </strong>{' '}
                of{' '}
                <strong className="text-slate-900 dark:text-white">
                  {combinedTransactions.length}
                </strong>{' '}
                statement entries
              </span>
              <div className="flex items-center gap-2 self-end sm:self-auto">
                <button
                  type="button"
                  disabled={safeStatementPage <= 1}
                  onClick={() => setStatementPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 disabled:pointer-events-none transition-colors"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Previous</span>
                </button>
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 px-2 tabular-nums">
                  Page {safeStatementPage} of {statementTotalPages}
                </span>
                <button
                  type="button"
                  disabled={safeStatementPage >= statementTotalPages}
                  onClick={() => setStatementPage((p) => Math.min(statementTotalPages, p + 1))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 disabled:pointer-events-none transition-colors"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
          </>
        ) : (
          <div className="p-10 text-center text-xs text-slate-400">
            No transactions match the selected period and category filters.
          </div>
        )}
      </div>

      {/* Optional Looker Studio Link */}
      {lookerUrl && (
        <div className="glass-panel rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
          <div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">
              External Google Looker Studio Report
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Open the interactive BI dashboard embedded in your Analytics workspace.
            </p>
          </div>
          <a
            href={lookerUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-brand-500/30 bg-brand-500/10 text-brand-600 dark:text-brand-300 text-xs font-semibold hover:bg-brand-500/20 transition-colors self-start sm:self-auto"
          >
            <span>Launch BI Report</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      )}
    </div>
  );
};
