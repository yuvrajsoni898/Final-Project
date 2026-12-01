import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Search,
  PlusCircle,
  TrendingUp,
  Calendar,
  Edit2,
  Trash2,
  Download,
  Layers,
  X,
  RefreshCw,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Receipt,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { expenseService } from '../services/expenseService';
import { incomeService } from '../services/incomeService';
import { receiptService } from '../services/receiptService';
import { AddExpenseModal } from '../components/common/AddExpenseModal';
import { AddIncomeModal } from '../components/common/AddIncomeModal';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { ReceiptViewerModal } from '../components/common/ReceiptViewerModal';
import type { Expense, ExpenseReceipt, Income } from '../types';
import { CATEGORIES, PAYMENT_METHODS, CATEGORY_DETAILS } from '../types';
import {
  downloadCsvFile,
  formatCurrency,
  formatDate,
  parseLocalDate,
  toLocalDateString,
} from '../utils/formatters';

interface ExpensesPageProps {
  onOpenAddExpense: () => void;
  onOpenAddIncome?: () => void;
}

type TypeFilter = 'all' | 'expense' | 'income';

type LedgerRow =
  | {
      kind: 'expense';
      id: string;
      date: string;
      created_at?: string;
      amount: number;
      description: string;
      tag: string;
      payment_method: string;
      notes?: string;
      color: string;
      badgeClass: string;
      rawExpense: Expense;
    }
  | {
      kind: 'income';
      id: string;
      date: string;
      created_at?: string;
      amount: number;
      description: string;
      tag: string;
      payment_method: string;
      notes?: string;
      color: string;
      badgeClass: string;
      rawIncome: Income;
    };

export const ExpensesPage: React.FC<ExpensesPageProps> = ({
  onOpenAddExpense,
  onOpenAddIncome,
}) => {
  const { user, profile } = useAuth();
  const { showToast } = useToast();

  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [incomes, setIncomes] = useState<Income[]>([]);
  const [receipts, setReceipts] = useState<ExpenseReceipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filters
  const [searchParams] = useSearchParams();
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedPayment, setSelectedPayment] = useState<string>('All');
  const [dateFilter, setDateFilter] = useState<string>('all'); // all, this_month, this_year, last_7_days, custom
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  useEffect(() => {
    const qParam = searchParams.get('q');
    const dateParam = searchParams.get('date');
    const catParam = searchParams.get('category');

    if (qParam !== null) {
      setSearchQuery(qParam);
    }
    if (
      dateParam &&
      ['all', 'this_month', 'this_year', 'last_7_days', 'custom'].includes(dateParam)
    ) {
      setDateFilter(dateParam);
    }
    if (catParam && (CATEGORIES as readonly string[]).includes(catParam)) {
      setSelectedCategory(catParam);
    }
  }, [searchParams]);

  // Editing, receipt viewer & delete confirm states
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [editingIncome, setEditingIncome] = useState<Income | null>(null);
  const [viewingReceiptTarget, setViewingReceiptTarget] = useState<{
    receipt: ExpenseReceipt;
    expense: Expense;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    kind: 'expense' | 'income';
    label: string;
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const currency = profile?.currency || 'INR';

  const loadData = async () => {
    if (!user) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [expRes, incRes, rcptRes] = await Promise.all([
        expenseService.getExpenses(user.id),
        incomeService.getIncomes(user.id),
        receiptService.getReceiptsByUser(user.id),
      ]);
      if (expRes.error) throw expRes.error;
      if (incRes.error) throw incRes.error;
      setExpenses(expRes.data || []);
      setIncomes(incRes.data || []);
      setReceipts(rcptRes.data || []);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load transactions';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  const receiptByExpenseId = useMemo(() => {
    const map = new Map<string, ExpenseReceipt>();
    receipts.forEach((r) => {
      if (!map.has(r.expense_id)) {
        map.set(r.expense_id, r);
      }
    });
    return map;
  }, [receipts]);

  useEffect(() => {
    loadData();
  }, [user]);

  const allRows = useMemo<LedgerRow[]>(() => {
    const expRows: LedgerRow[] = expenses.map((e) => {
      const meta = CATEGORY_DETAILS[e.category] || CATEGORY_DETAILS['Other'];
      return {
        kind: 'expense',
        id: e.id,
        date: e.date,
        created_at: e.created_at,
        amount: Number(e.amount),
        description: e.description,
        tag: e.category,
        payment_method: e.payment_method,
        notes: e.notes,
        color: meta.color,
        badgeClass: meta.badgeColor,
        rawExpense: e,
      };
    });

    const incRows: LedgerRow[] = incomes.map((i) => ({
      kind: 'income',
      id: i.id,
      date: i.date,
      created_at: i.created_at,
      amount: Number(i.amount),
      description: i.description,
      tag: i.source,
      payment_method: i.payment_method,
      notes: i.notes,
      color: '#10b981',
      badgeClass:
        'border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300',
      rawIncome: i,
    }));

    return [...expRows, ...incRows].sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return (b.created_at || '').localeCompare(a.created_at || '');
    });
  }, [expenses, incomes]);

  const filteredRows = useMemo(() => {
    const now = new Date();
    const weekAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);
    const weekAgoStr = toLocalDateString(weekAgo);

    return allRows.filter((row) => {
      if (typeFilter !== 'all' && row.kind !== typeFilter) return false;

      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesDesc = row.description.toLowerCase().includes(query);
        const matchesTag = row.tag.toLowerCase().includes(query);
        const matchesAmount = String(row.amount).includes(query);
        const matchesNotes = (row.notes || '').toLowerCase().includes(query);
        const matchesMethod = row.payment_method.toLowerCase().includes(query);
        if (!matchesDesc && !matchesTag && !matchesAmount && !matchesNotes && !matchesMethod) {
          return false;
        }
      }

      if (selectedCategory !== 'All') {
        if (row.kind !== 'expense' || row.tag !== selectedCategory) return false;
      }

      if (selectedPayment !== 'All' && row.payment_method !== selectedPayment) {
        return false;
      }

      const d = parseLocalDate(row.date);
      if (dateFilter === 'this_month') {
        if (d.getMonth() !== now.getMonth() || d.getFullYear() !== now.getFullYear()) {
          return false;
        }
      } else if (dateFilter === 'this_year') {
        if (d.getFullYear() !== now.getFullYear()) return false;
      } else if (dateFilter === 'last_7_days') {
        if (row.date < weekAgoStr) return false;
      } else if (dateFilter === 'custom') {
        if (startDate && row.date < startDate) return false;
        if (endDate && row.date > endDate) return false;
      }

      return true;
    });
  }, [allRows, typeFilter, searchQuery, selectedCategory, selectedPayment, dateFilter, startDate, endDate]);

  const { filteredExpensesTotal, filteredIncomesTotal } = useMemo(() => {
    let exp = 0;
    let inc = 0;
    filteredRows.forEach((r) => {
      if (r.kind === 'expense') exp += r.amount;
      else inc += r.amount;
    });
    return { filteredExpensesTotal: exp, filteredIncomesTotal: inc };
  }, [filteredRows]);

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  useEffect(() => {
    setCurrentPage(1);
  }, [typeFilter, searchQuery, selectedCategory, selectedPayment, dateFilter, startDate, endDate, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, safePage, pageSize]);

  const handleConfirmDelete = async () => {
    if (!user || !deleteTarget) return;
    setIsDeleting(true);
    try {
      if (deleteTarget.kind === 'expense') {
        const { error } = await expenseService.deleteExpense(deleteTarget.id, user.id);
        if (error) throw error;
        setExpenses((prev) => prev.filter((item) => item.id !== deleteTarget.id));
        showToast('Expense deleted successfully', 'info');
      } else {
        const { error } = await incomeService.deleteIncome(deleteTarget.id, user.id);
        if (error) throw error;
        setIncomes((prev) => prev.filter((item) => item.id !== deleteTarget.id));
        showToast('Income deleted successfully', 'info');
      }
      setDeleteTarget(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not delete record';
      showToast(msg, 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  const exportToCSV = () => {
    if (filteredRows.length === 0) {
      showToast('No transactions to export', 'info');
      return;
    }

    const headers = ['Type', 'Date', 'Description', 'Category/Source', 'Payment Method', 'Amount', 'Notes'];
    const rows = filteredRows.map((r) => [
      r.kind === 'income' ? 'Income' : 'Expense',
      r.date,
      r.description,
      r.tag,
      r.payment_method,
      r.kind === 'income' ? r.amount : -r.amount,
      r.notes || '',
    ]);

    downloadCsvFile(`PocketPilot_Transactions_${toLocalDateString()}.csv`, headers, rows);
    showToast('Transactions exported to CSV!', 'success');
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse pb-12 max-w-6xl mx-auto">
        <div className="h-16 rounded-2xl bg-slate-200/70 dark:bg-slate-800/50" />
        <div className="h-32 rounded-2xl bg-slate-200/70 dark:bg-slate-800/50" />
        <div className="space-y-2.5">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-14 rounded-xl bg-slate-200/70 dark:bg-slate-800/50" />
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
            Could not load transactions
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
      {/* Header & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            Transactions
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Search, filter, edit, and export every expense and income entry
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportToCSV}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1424] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs sm:text-sm font-semibold transition-all shadow-sm"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>

          {onOpenAddIncome && (
            <button
              type="button"
              onClick={onOpenAddIncome}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 active:scale-95 text-xs sm:text-sm transition-all"
            >
              <TrendingUp className="w-4 h-4" />
              <span>Add Income</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenAddExpense}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-white bg-gradient-to-r from-brand-600 to-accent-600 hover:from-brand-500 hover:to-accent-500 shadow-md shadow-brand-500/20 active:scale-95 text-xs sm:text-sm transition-all"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Add Expense</span>
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="glass-panel rounded-2xl p-4 sm:p-5 space-y-4">
        {/* Type Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800/70">
          <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            {(
              [
                { id: 'all', label: 'All Activity' },
                { id: 'expense', label: 'Expenses' },
                { id: 'income', label: 'Income' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTypeFilter(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  typeFilter === t.id
                    ? 'bg-brand-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-4 text-xs">
            <span className="text-slate-500 dark:text-slate-400">
              In:{' '}
              <strong className="text-emerald-600 dark:text-emerald-400 tabular-nums">
                +{formatCurrency(filteredIncomesTotal, currency)}
              </strong>
            </span>
            <span className="text-slate-500 dark:text-slate-400">
              Out:{' '}
              <strong className="text-rose-600 dark:text-rose-400 tabular-nums">
                -{formatCurrency(filteredExpensesTotal, currency)}
              </strong>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-2 relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
              <Search className="w-4 h-4" />
            </div>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search description, category, source, notes, amount..."
              className="w-full pl-10 pr-9 py-2 bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              aria-label="Filter by expense category"
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="All">All Categories</option>
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <select
              value={selectedPayment}
              onChange={(e) => setSelectedPayment(e.target.value)}
              aria-label="Filter by payment method"
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="All">All Payment Methods</option>
              {PAYMENT_METHODS.map((pm) => (
                <option key={pm} value={pm}>
                  {pm}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Date Filter Pills */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/60">
          <span className="text-xs font-semibold text-slate-400 mr-1 flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5" /> Date:
          </span>

          {[
            { id: 'all', label: 'All Time' },
            { id: 'this_month', label: 'This Month' },
            { id: 'this_year', label: 'This Year' },
            { id: 'last_7_days', label: 'Last 7 Days' },
            { id: 'custom', label: 'Custom Range' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setDateFilter(opt.id)}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                dateFilter === opt.id
                  ? 'bg-brand-600 text-white font-semibold'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {opt.label}
            </button>
          ))}

          {dateFilter === 'custom' && (
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto mt-2 sm:mt-0">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                aria-label="Start date"
                className="px-2.5 py-1 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
              />
              <span className="text-xs text-slate-400">to</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                aria-label="End date"
                className="px-2.5 py-1 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
              />
              {startDate && endDate && startDate > endDate && (
                <span className="text-[11px] text-rose-500 font-medium">
                  Start date is after end date
                </span>
              )}
            </div>
          )}

          <div className="ml-auto text-xs font-medium text-slate-500 dark:text-slate-400">
            Showing <strong className="text-slate-900 dark:text-white">{filteredRows.length}</strong> entries
          </div>
        </div>
      </div>

      {/* Transactions Table (Desktop) / Cards (Mobile) */}
      <div className="glass-panel rounded-2xl overflow-hidden shadow-sm">
        {filteredRows.length > 0 ? (
          <>
            {/* Mobile Card List (< md) */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800/80">
              {paginatedRows.map((row) => (
                <div key={`${row.kind}-${row.id}`} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0 mt-1.5"
                        style={{ backgroundColor: row.color }}
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-slate-900 dark:text-white break-words">
                          {row.description}
                        </p>
                        {row.notes && (
                          <p className="text-xs text-slate-400 mt-0.5 truncate">{row.notes}</p>
                        )}
                      </div>
                    </div>
                    <span
                      className={`text-sm font-bold shrink-0 tabular-nums ${
                        row.kind === 'income'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {row.kind === 'income' ? '+' : '-'}
                      {formatCurrency(row.amount, currency)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-2 flex-wrap text-xs">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${row.badgeClass}`}
                      >
                        {row.tag}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                        {row.payment_method}
                      </span>
                      <span className="text-[11px] text-slate-400">{formatDate(row.date)}</span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {row.kind === 'expense' && receiptByExpenseId.has(row.id) && (
                        <button
                          type="button"
                          onClick={() =>
                            setViewingReceiptTarget({
                              receipt: receiptByExpenseId.get(row.id)!,
                              expense: row.rawExpense,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-brand-500/10 text-brand-600 dark:text-brand-300 border border-brand-500/25 text-[11px] font-semibold hover:bg-brand-500/20 transition-colors"
                          title="View Receipt"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          <span>View Receipt</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          row.kind === 'expense'
                            ? setEditingExpense(row.rawExpense)
                            : setEditingIncome(row.rawIncome)
                        }
                        className="p-1.5 rounded-lg text-slate-400 hover:text-brand-600 hover:bg-brand-50 dark:hover:bg-brand-950/40 transition-colors"
                        title="Edit transaction"
                        aria-label="Edit transaction"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({
                            id: row.id,
                            kind: row.kind,
                            label: row.description,
                          })
                        }
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                        title="Delete transaction"
                        aria-label="Delete transaction"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 text-slate-400 text-xs uppercase font-semibold">
                    <th className="py-3.5 px-6">Description</th>
                    <th className="py-3.5 px-4">Type</th>
                    <th className="py-3.5 px-4">Category / Source</th>
                    <th className="py-3.5 px-4">Method</th>
                    <th className="py-3.5 px-4">Date</th>
                    <th className="py-3.5 px-4 text-right">Amount</th>
                    <th className="py-3.5 px-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {paginatedRows.map((row) => (
                    <tr
                      key={`${row.kind}-${row.id}`}
                      className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3.5 px-6 font-semibold text-slate-900 dark:text-white">
                        <div className="flex items-center gap-3">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: row.color }}
                          />
                          <div className="min-w-0">
                            <span className="truncate block max-w-[200px] sm:max-w-xs">
                              {row.description}
                            </span>
                            {row.notes && (
                              <span className="text-[11px] font-normal text-slate-400 truncate block max-w-xs">
                                {row.notes}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                            row.kind === 'income'
                              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {row.kind === 'income' ? 'Income' : 'Expense'}
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${row.badgeClass}`}
                        >
                          {row.tag}
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          {row.payment_method}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatDate(row.date)}
                      </td>

                      <td
                        className={`py-3.5 px-4 text-right font-bold tabular-nums whitespace-nowrap ${
                          row.kind === 'income'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {row.kind === 'income' ? '+' : '-'}
                        {formatCurrency(row.amount, currency)}
                      </td>

                      <td className="py-3.5 px-6 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {row.kind === 'expense' && receiptByExpenseId.has(row.id) && (
                            <button
                              type="button"
                              onClick={() =>
                                setViewingReceiptTarget({
                                  receipt: receiptByExpenseId.get(row.id)!,
                                  expense: row.rawExpense,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand-500/10 text-brand-600 dark:text-brand-300 border border-brand-500/25 text-[11px] font-semibold hover:bg-brand-500/20 transition-colors whitespace-nowrap"
                              title="View Receipt"
                            >
                              <Receipt className="w-3.5 h-3.5" />
                              <span>View Receipt</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              row.kind === 'expense'
                                ? setEditingExpense(row.rawExpense)
                                : setEditingIncome(row.rawIncome)
                            }
                            className="p-1.5 rounded-lg text-slate-400 hover:text-brand-600 hover:bg-brand-50 dark:hover:bg-brand-950/40 transition-colors"
                            title="Edit transaction"
                            aria-label="Edit transaction"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                id: row.id,
                                kind: row.kind,
                                label: row.description,
                              })
                            }
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                            title="Delete transaction"
                            aria-label="Delete transaction"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="px-4 sm:px-6 py-3.5 border-t border-slate-200/70 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                <span>
                  Showing{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {(safePage - 1) * pageSize + 1}
                  </strong>
                  –
                  <strong className="text-slate-900 dark:text-white">
                    {Math.min(safePage * pageSize, filteredRows.length)}
                  </strong>{' '}
                  of <strong className="text-slate-900 dark:text-white">{filteredRows.length}</strong>
                </span>
                <label className="inline-flex items-center gap-1.5">
                  <span>Rows:</span>
                  <select
                    value={pageSize}
                    onChange={(e) => setPageSize(Number(e.target.value))}
                    aria-label="Rows per page"
                    className="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-500"
                  >
                    <option value={15}>15</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                  </select>
                </label>
              </div>

              <div className="flex items-center gap-2 self-end sm:self-auto">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 disabled:pointer-events-none transition-colors"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Previous</span>
                </button>
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 px-2 tabular-nums">
                  Page {safePage} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 disabled:pointer-events-none transition-colors"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="py-16 px-4 text-center">
            <Layers className="w-12 h-12 mx-auto text-slate-300 dark:text-slate-700 stroke-1 mb-3" />
            <h4 className="text-base font-bold text-slate-800 dark:text-slate-200">
              No matching transactions found
            </h4>
            <p className="text-xs text-slate-400 max-w-sm mx-auto mt-1">
              Try adjusting your search keywords, type, category filters, or date range.
            </p>
            <button
              type="button"
              onClick={onOpenAddExpense}
              className="mt-4 px-4 py-2 bg-brand-600 text-white text-xs font-semibold rounded-xl hover:bg-brand-500 transition-colors"
            >
              Add New Expense
            </button>
          </div>
        )}
      </div>

      {/* Edit Modals */}
      {editingExpense && (
        <AddExpenseModal
          isOpen={Boolean(editingExpense)}
          onClose={() => setEditingExpense(null)}
          onSuccess={() => {
            loadData();
            setEditingExpense(null);
          }}
          initialData={editingExpense}
          existingReceipt={receiptByExpenseId.get(editingExpense.id) || null}
        />
      )}

      <ReceiptViewerModal
        isOpen={Boolean(viewingReceiptTarget)}
        receipt={viewingReceiptTarget?.receipt || null}
        expense={viewingReceiptTarget?.expense || null}
        onClose={() => setViewingReceiptTarget(null)}
        onReceiptUpdated={(updated) => {
          setReceipts((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
          setViewingReceiptTarget((prev) => (prev ? { ...prev, receipt: updated } : null));
        }}
        onReceiptDeleted={(receiptId) => {
          setReceipts((prev) => prev.filter((r) => r.id !== receiptId));
          setViewingReceiptTarget(null);
        }}
      />

      {editingIncome && (
        <AddIncomeModal
          isOpen={Boolean(editingIncome)}
          onClose={() => setEditingIncome(null)}
          onSuccess={() => {
            loadData();
            setEditingIncome(null);
          }}
          initialData={editingIncome}
        />
      )}

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.kind === 'income' ? 'Income' : 'Expense'}?`}
        message={`Are you sure you want to permanently delete "${deleteTarget?.label || ''}"?`}
        confirmLabel="Delete"
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
