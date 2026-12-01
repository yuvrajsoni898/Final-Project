import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  User,
  Moon,
  Sun,
  LogOut,
  Save,
  Shield,
  Check,
  Download,
  DatabaseBackup,
  Trash2,
  AlertTriangle,
  Loader2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme, SUPERHERO_THEMES, SuperheroTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { SUPPORTED_CURRENCIES, toLocalDateString } from '../utils/formatters';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { expenseService } from '../services/expenseService';
import { incomeService } from '../services/incomeService';
import { budgetService } from '../services/budgetService';
import { friendService } from '../services/friendService';
import { goalsService } from '../services/goalsService';
import { recurringService } from '../services/recurringService';
import { receiptService } from '../services/receiptService';

export const SettingsPage: React.FC = () => {
  const { user, profile, updateProfile, signOut } = useAuth();
  const { theme, setTheme, heroTheme, setHeroTheme } = useTheme();
  const { showToast } = useToast();

  const [name, setName] = useState(profile?.name || '');
  const [currency, setCurrency] = useState(profile?.currency || 'INR');
  const [college, setCollege] = useState(profile?.college || '');
  const [hostel, setHostel] = useState(profile?.hostel_or_pg || '');
  const [saving, setSaving] = useState(false);

  // Data Management & Safe Deletion state
  const [exportingBackup, setExportingBackup] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccountData, setDeletingAccountData] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setName(profile.name || '');
    setCurrency(profile.currency || 'INR');
    setCollege(profile.college || '');
    setHostel(profile.hostel_or_pg || '');
  }, [profile]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName || trimmedName.length > 80) {
      showToast('Name must be between 1 and 80 characters', 'error');
      return;
    }

    if (!SUPPORTED_CURRENCIES.includes(currency as (typeof SUPPORTED_CURRENCIES)[number])) {
      showToast('Please select a supported currency', 'error');
      return;
    }

    if (college.trim().length > 120 || hostel.trim().length > 120) {
      showToast('College and Hostel fields cannot exceed 120 characters', 'error');
      return;
    }

    setSaving(true);
    try {
      const { error } = await updateProfile({
        name: trimmedName,
        currency,
        college: college.trim() || null,
        hostel_or_pg: hostel.trim() || null,
      });

      if (error) throw error;
      showToast('Profile and preferences updated! 🚀', 'success');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update profile';
      showToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8 pb-12 animate-fade-in max-w-3xl mx-auto">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
          Account & App Settings
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
          Customize your student pilot profile, currency, and theme preferences
        </p>
      </div>

      {/* Profile Settings Form */}
      <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="w-10 h-10 rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-400 flex items-center justify-center">
            <User className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 dark:text-white text-base">Student Pilot Profile</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Logged in as <code className="font-mono text-brand-600 dark:text-brand-400">{user?.email}</code>
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-4">
          {/* Name */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
              Profile Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Yash Vardhan"
              className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>

          {/* Currency Selection */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
              Default Currency
            </label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="INR">INR (₹) - Indian Rupee (Default)</option>
              <option value="USD">USD ($) - US Dollar</option>
              <option value="EUR">EUR (€) - Euro</option>
              <option value="GBP">GBP (£) - British Pound</option>
            </select>
          </div>

          {/* College and Hostel/PG info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                College / University (Optional)
              </label>
              <input
                type="text"
                value={college}
                onChange={(e) => setCollege(e.target.value)}
                placeholder="e.g. IIT Delhi, BITS, DTU"
                className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                Hostel / PG Wing (Optional)
              </label>
              <input
                type="text"
                value={hostel}
                onChange={(e) => setHostel(e.target.value)}
                placeholder="e.g. Block B, Room 304"
                className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 bg-brand-600 hover:bg-brand-500 text-white font-semibold text-sm rounded-xl shadow-sm transition-all flex items-center gap-2"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Profile Changes'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Appearance & Superhero Themes */}
      <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-bold text-slate-900 dark:text-white text-lg">Superhero Themes</h3>
            <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 border border-brand-300 dark:border-brand-800">
              Marvel Edition
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Choose your avatar palette: Dr. Doom, Spider-Man, Iron Man, Hulk, or Thor.
          </p>
        </div>

        {/* Superhero Theme Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {Object.values(SUPERHERO_THEMES).map((t) => {
            const isSelected = heroTheme === t.id;

            return (
              <button
                type="button"
                key={t.id}
                onClick={() => {
                  setHeroTheme(t.id as SuperheroTheme);
                  showToast(`Activated ${t.name} Theme! ⚡`, 'success');
                }}
                className={`text-left p-3.5 rounded-2xl border-2 transition-all relative overflow-hidden group ${
                  isSelected
                    ? 'border-brand-500 bg-brand-50/50 dark:bg-brand-950/30 shadow-md ring-2 ring-brand-500/20'
                    : 'border-slate-200 dark:border-slate-800 bg-white/40 dark:bg-slate-900/40 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1.5 p-1 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <span
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: t.primaryColor }}
                    />
                    <span
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: t.secondaryColor }}
                    />
                  </div>
                  <span className="text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    {t.badge}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <h4 className="font-extrabold text-xs text-slate-900 dark:text-white">
                    {t.name}
                  </h4>
                  {isSelected && (
                    <span className="w-5 h-5 rounded-full bg-brand-600 text-white flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </span>
                  )}
                </div>
                <p className="text-[11px] font-semibold text-brand-600 dark:text-brand-400 mt-0.5">
                  {t.alias}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug line-clamp-2">
                  {t.tagline}
                </p>
              </button>
            );
          })}
        </div>

        {/* Light / Dark Mode Switch */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
            Base Contrast Mode
          </h4>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`flex items-center justify-center gap-2 p-3.5 rounded-xl border text-sm font-semibold transition-all ${
                theme === 'light'
                  ? 'border-brand-500 bg-brand-50/70 text-brand-700 shadow-sm'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Sun className="w-4 h-4 text-amber-500" />
              <span>Light Mode</span>
            </button>

            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`flex items-center justify-center gap-2 p-3.5 rounded-xl border text-sm font-semibold transition-all ${
                theme === 'dark'
                  ? 'border-brand-500 bg-brand-950/50 text-brand-300 shadow-sm'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Moon className="w-4 h-4 text-indigo-400" />
              <span>Dark Mode</span>
            </button>
          </div>
        </div>
      </div>

      {/* Data Management & Safe Account Deletion */}
      <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-5">
        <div className="flex items-center gap-2.5">
          <DatabaseBackup className="w-5 h-5 text-brand-500" />
          <div>
            <h3 className="font-bold text-slate-900 dark:text-white text-base">
              Data Backup &amp; Account Control
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Download a full portable JSON snapshot of your financial records or purge your account data safely.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800">
          <div>
            <p className="text-sm font-bold text-slate-900 dark:text-white">
              Full Account Data Backup (JSON)
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Includes profile settings, expenses, incomes, budgets, savings goals, recurring bills, splits, and receipt metadata.
            </p>
          </div>
          <button
            type="button"
            disabled={exportingBackup || !user}
            onClick={async () => {
              if (!user) return;
              setExportingBackup(true);
              try {
                const [
                  expRes,
                  incRes,
                  catBudgetRes,
                  monthlyBudgetRes,
                  goalsRes,
                  recurringRes,
                  friendsList,
                  splitsList,
                  receiptsRes,
                ] = await Promise.all([
                  expenseService.getExpenses(user.id),
                  incomeService.getIncomes(user.id),
                  expenseService.getCategoryBudgets(user.id),
                  budgetService.getMonthlyBudgets(user.id),
                  goalsService.getGoals(user.id),
                  recurringService.getRecurringExpenses(user.id),
                  friendService.getFriends(user.id),
                  friendService.getSplitExpenses(user.id),
                  receiptService.getReceiptsByUser(user.id),
                ]);

                const payload = {
                  exported_at: new Date().toISOString(),
                  app: 'PocketPilot',
                  account: {
                    id: user.id,
                    email: user.email || null,
                    profile: profile || null,
                  },
                  records: {
                    expenses: expRes.data || [],
                    incomes: incRes.data || [],
                    category_budgets: catBudgetRes.data || [],
                    monthly_budgets: monthlyBudgetRes.data || [],
                    savings_goals: goalsRes.data || [],
                    recurring_expenses: recurringRes.data || [],
                    friends: friendsList || [],
                    split_expenses: splitsList || [],
                    expense_receipts: (receiptsRes.data || []).map((r) => ({
                      id: r.id,
                      expense_id: r.expense_id,
                      original_filename: r.original_filename,
                      file_type: r.file_type,
                      file_size: r.file_size,
                      description: r.description || null,
                      storage_path: r.storage_path,
                      uploaded_at: r.uploaded_at,
                    })),
                  },
                };

                const blob = new Blob([JSON.stringify(payload, null, 2)], {
                  type: 'application/json',
                });
                const url = URL.createObjectURL(blob);
                const anchor = document.createElement('a');
                anchor.href = url;
                anchor.download = `PocketPilot_Backup_${toLocalDateString(new Date())}.json`;
                document.body.appendChild(anchor);
                anchor.click();
                document.body.removeChild(anchor);
                URL.revokeObjectURL(url);
                showToast('Full JSON account backup downloaded', 'success');
              } catch (err: unknown) {
                const msg = err instanceof Error ? err.message : 'Failed to export account backup';
                showToast(msg, 'error');
              } finally {
                setExportingBackup(false);
              }
            }}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold shadow-sm transition-colors disabled:opacity-50 shrink-0"
          >
            {exportingBackup ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            <span>{exportingBackup ? 'Preparing Backup...' : 'Export JSON Backup'}</span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl bg-rose-50/70 dark:bg-rose-950/25 border border-rose-200/80 dark:border-rose-900/60">
          <div>
            <p className="text-sm font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4" />
              <span>Danger Zone: Safe Account Data Deletion</span>
            </p>
            <p className="text-xs text-rose-600/90 dark:text-rose-400/90 mt-0.5">
              Permanently deletes your uploaded receipts, transactions, budgets, goals, recurring bills, and profile records, then signs you out.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setDeleteConfirmText('');
              setShowDeleteModal(true);
            }}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold shadow-sm transition-colors shrink-0"
          >
            <Trash2 className="w-4 h-4" />
            <span>Delete Account Data</span>
          </button>
        </div>
      </div>

      {/* Deploy & Download Package */}
      <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Download className="w-5 h-5 text-emerald-500" />
            <h3 className="font-bold text-slate-900 dark:text-white text-base">
              Deploy & Download Site Files
            </h3>
          </div>
          <Link
            to="/download"
            className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/20 transition-colors"
          >
            Open Download Page
          </Link>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          Need to deploy your own instance of PocketPilot? Export a self-contained HTML file (<code>index.html</code>) or follow the step-by-step <strong>Vercel deployment</strong> checklist.
        </p>
      </div>

      {/* Database & Security Info */}
      <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-3">
        <div className="flex items-center gap-2.5">
          <Shield className="w-5 h-5 text-emerald-500" />
          <h3 className="font-bold text-slate-900 dark:text-white text-base">
            Database Security & Privacy
          </h3>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          Your data is hosted directly on Supabase PostgreSQL with strict Row Level Security (RLS) policies. Only your authenticated user ID has access to view, edit, or delete your allowance logs and category limits.
        </p>
      </div>

      {/* Logout Action */}
      <div className="pt-2 flex justify-between items-center">
        <button
          onClick={signOut}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 font-semibold text-sm transition-all"
        >
          <LogOut className="w-4 h-4" />
          <span>Log Out of PocketPilot</span>
        </button>
      </div>

      {/* Safe Account Deletion Modal */}
      {showDeleteModal &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto bg-slate-950/75 backdrop-blur-sm animate-fade-in"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-account-modal-title"
          >
            <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-rose-500/30 shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-rose-500/15 text-rose-500 flex items-center justify-center border border-rose-500/30 shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h4
                    id="delete-account-modal-title"
                    className="text-base font-extrabold text-slate-900 dark:text-white"
                  >
                    Confirm Permanent Data Deletion
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    This action cannot be undone. Export a JSON backup first if needed.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
                aria-label="Close deletion dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-700 dark:text-rose-300 space-y-1.5 leading-relaxed">
              <p>
                All personal records owned by your user ID (expenses, income logs, uploaded digital receipts, budgets, savings goals, recurring bills, split groups, and profile info) will be permanently deleted.
              </p>
              <p className="text-[11px] opacity-90">
                Note: Your authentication credential record in <code>auth.users</code> cannot be self-deleted directly from the browser for security reasons; after purging all data, you will be signed out immediately.
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="confirm-delete-input"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Type <span className="font-mono font-bold text-rose-600 dark:text-rose-400">DELETE</span> to confirm
              </label>
              <input
                id="confirm-delete-input"
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="DELETE"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                disabled={deletingAccountData}
                className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteConfirmText.trim() !== 'DELETE' || deletingAccountData || !user}
                onClick={async () => {
                  if (!user || deleteConfirmText.trim() !== 'DELETE') return;
                  setDeletingAccountData(true);
                  try {
                    const rcpts = await receiptService.getReceiptsByUser(user.id);
                    for (const receipt of rcpts.data || []) {
                      await receiptService.deleteReceipt(receipt, user.id);
                    }

                    const isLocal =
                      !isSupabaseConfigured() ||
                      user.id === 'demo-student-user' ||
                      user.id.startsWith('local_');

                    if (!isLocal) {
                      const userOwnedTables = [
                        'expense_receipts',
                        'savings_goals',
                        'recurring_expenses',
                        'split_expenses',
                        'friends',
                        'category_budgets',
                        'monthly_budgets',
                        'expenses',
                        'incomes',
                      ] as const;

                      for (const tbl of userOwnedTables) {
                        const { error } = await supabase.from(tbl).delete().eq('user_id', user.id);
                        if (error) throw new Error(`Failed clearing ${tbl}: ${error.message}`);
                      }

                      const { error: profErr } = await supabase
                        .from('profiles')
                        .delete()
                        .eq('id', user.id);
                      if (profErr) throw new Error(`Failed clearing profile: ${profErr.message}`);
                    }

                    // Purge user-scoped browser storage caches cleanly
                    const keysToRemove: string[] = [];
                    for (let i = 0; i < localStorage.length; i += 1) {
                      const k = localStorage.key(i);
                      if (
                        k &&
                        (k.includes(user.id) ||
                          k.startsWith('pocketpilot_demo_') ||
                          k === 'pocketpilot_demo_session')
                      ) {
                        keysToRemove.push(k);
                      }
                    }
                    keysToRemove.forEach((k) => localStorage.removeItem(k));

                    setShowDeleteModal(false);
                    showToast('All personal financial data has been permanently deleted.', 'info');
                    await signOut();
                  } catch (err: unknown) {
                    const msg =
                      err instanceof Error ? err.message : 'Failed to complete data deletion';
                    showToast(msg, 'error');
                  } finally {
                    setDeletingAccountData(false);
                  }
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                {deletingAccountData && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{deletingAccountData ? 'Deleting Data...' : 'Permanently Delete Data'}</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
