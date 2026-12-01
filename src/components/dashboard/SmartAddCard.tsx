import React, { useState } from 'react';
import {
  Sparkles,
  ArrowRight,
  Check,
  Edit2,
  AlertCircle,
} from 'lucide-react';
import { aiService, ParsedExpense } from '../../services/aiService';
import { expenseService } from '../../services/expenseService';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { CATEGORIES, PAYMENT_METHODS, ExpenseCategory, PaymentMethod } from '../../types';
import { formatCurrency, formatDate, isValidDateString } from '../../utils/formatters';

interface SmartAddCardProps {
  onExpenseAdded: () => void;
}

const EXAMPLE_PROMPTS = [
  'spent 120 on pizza with friends yesterday',
  'auto 40 rupees to college',
  'photocopy notes 25 rs upi',
  'mess thali 85 cash',
];

export const SmartAddCard: React.FC<SmartAddCardProps> = ({ onExpenseAdded }) => {
  const { user, profile } = useAuth();
  const { showToast } = useToast();

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState<ParsedExpense | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const currency = profile?.currency || 'INR';

  const handleParse = async (textToParse?: string) => {
    const query = (textToParse !== undefined ? textToParse : input).trim();
    if (!query) {
      showToast('Please type an expense description (e.g. "auto 40 rupees")', 'info');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setPreview(null);
    setIsEditing(false);

    try {
      const parsed = await aiService.parseSmartAdd(query);
      if (!parsed || parsed.amount <= 0) {
        throw new Error("Could not detect the expense amount. Please include how much was spent (e.g. '120 rs').");
      }
      setPreview(parsed);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'AI parsing failed. Please try again.';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmSave = async () => {
    if (!preview || !user) return;
    const numericAmount = Number(preview.amount);
    const trimmedDesc = preview.description.trim();

    if (!Number.isFinite(numericAmount) || numericAmount <= 0 || numericAmount > 10000000) {
      showToast('Please enter a valid expense amount greater than 0', 'error');
      return;
    }
    if (!trimmedDesc || trimmedDesc.length > 200) {
      showToast('Please enter a valid expense description (1-200 chars)', 'error');
      return;
    }
    if (!isValidDateString(preview.date)) {
      showToast('Invalid expense date format', 'error');
      return;
    }

    setSaving(true);
    try {
      const { error } = await expenseService.addExpense({
        user_id: user.id,
        amount: Math.round(numericAmount * 100) / 100,
        description: trimmedDesc,
        category: preview.category,
        payment_method: preview.payment_method,
        date: preview.date,
      });

      if (error) throw error;

      showToast(`Logged: "${preview.description}" (${formatCurrency(preview.amount, currency)}) ✨`, 'success');
      setInput('');
      setPreview(null);
      setIsEditing(false);
      onExpenseAdded();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save expense';
      showToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="glass-panel rounded-3xl p-6 sm:p-7 relative overflow-hidden border border-brand-500/20 shadow-md">
      {/* Background Subtle Gradient */}
      <div className="absolute top-0 right-0 w-80 h-40 bg-gradient-to-bl from-brand-500/10 via-accent-500/10 to-transparent blur-2xl pointer-events-none" />

      {/* Header */}
      <div className="flex items-center justify-between mb-3 relative z-10">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-brand-600 to-accent-500 text-white flex items-center justify-center shadow-sm">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 dark:text-white text-base sm:text-lg flex items-center gap-2">
              <span>AI Smart Add</span>
              <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-brand-500/15 text-brand-700 dark:text-brand-300 border border-brand-500/30">
                Gemini 2.0 Flash
              </span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Type naturally — Gemini extracts amount, category, date, and payment method instantly
            </p>
          </div>
        </div>
      </div>

      {/* Input Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleParse();
        }}
        className="mt-4 relative z-10"
      >
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="e.g. spent 120 on pizza with friends yesterday, auto 40 rs..."
              disabled={loading}
              className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-2xl text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500 transition-all shadow-inner"
            />
          </div>

          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="px-5 py-3 rounded-2xl bg-gradient-to-r from-brand-600 to-accent-600 hover:from-brand-500 hover:to-accent-500 text-white font-semibold text-sm shadow-md shadow-brand-500/25 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 shrink-0"
          >
            {loading ? (
              <>
                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Analyzing...</span>
              </>
            ) : (
              <>
                <span>Extract with AI</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </form>

      {/* Quick Example Chips */}
      {!preview && !loading && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
          <span className="text-[11px] font-semibold text-slate-400">Try asking:</span>
          {EXAMPLE_PROMPTS.map((prompt) => (
            <button
              type="button"
              key={prompt}
              onClick={() => {
                setInput(prompt);
                handleParse(prompt);
              }}
              className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800/60 hover:bg-brand-50 dark:hover:bg-brand-950/40 text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400 border border-slate-200/50 dark:border-slate-700/50 transition-colors"
            >
              "{prompt}"
            </button>
          ))}
        </div>
      )}

      {/* Error Fallback Notice */}
      {errorMsg && (
        <div className="mt-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* AI Preview Card for User Confirmation */}
      {preview && (
        <div className="mt-4 p-4 rounded-2xl bg-white dark:bg-slate-900 border-2 border-brand-500/40 shadow-lg animate-fade-in space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
            <span className="text-xs font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              AI Extracted Transaction — Review & Confirm
            </span>
            <button
              type="button"
              onClick={() => setIsEditing(!isEditing)}
              className="text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-brand-600 flex items-center gap-1"
            >
              <Edit2 className="w-3.5 h-3.5" />
              <span>{isEditing ? 'Done' : 'Edit details'}</span>
            </button>
          </div>

          {!isEditing ? (
            /* Read-only Preview */
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-1 text-xs">
              <div>
                <span className="text-slate-400 block text-[11px]">Amount</span>
                <span className="font-extrabold text-base text-slate-900 dark:text-white">
                  {formatCurrency(preview.amount, currency)}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Description</span>
                <span className="font-bold text-slate-900 dark:text-white truncate block">
                  {preview.description}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Category</span>
                <span className="font-semibold text-brand-600 dark:text-brand-400">
                  {preview.category}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Date & Method</span>
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {formatDate(preview.date)} ({preview.payment_method})
                </span>
              </div>
            </div>
          ) : (
            /* In-place Quick Edit Form */
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-1 text-xs">
              <div>
                <label className="text-slate-400 block text-[11px] mb-1">Amount</label>
                <input
                  type="number"
                  value={preview.amount}
                  onChange={(e) => setPreview({ ...preview, amount: parseFloat(e.target.value) || 0 })}
                  className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border rounded-lg text-slate-900 dark:text-white font-bold"
                />
              </div>
              <div>
                <label className="text-slate-400 block text-[11px] mb-1">Description</label>
                <input
                  type="text"
                  value={preview.description}
                  onChange={(e) => setPreview({ ...preview, description: e.target.value })}
                  className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border rounded-lg text-slate-900 dark:text-white font-medium"
                />
              </div>
              <div>
                <label className="text-slate-400 block text-[11px] mb-1">Category</label>
                <select
                  value={preview.category}
                  onChange={(e) => setPreview({ ...preview, category: e.target.value as ExpenseCategory })}
                  className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border rounded-lg text-slate-900 dark:text-white"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-slate-400 block text-[11px] mb-1">Payment Method</label>
                <select
                  value={preview.payment_method}
                  onChange={(e) => setPreview({ ...preview, payment_method: e.target.value as PaymentMethod })}
                  className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border rounded-lg text-slate-900 dark:text-white"
                >
                  {PAYMENT_METHODS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setPreview(null)}
              disabled={saving}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmSave}
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md shadow-emerald-500/20 active:scale-95 transition-all flex items-center gap-1.5"
            >
              {saving ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4 stroke-[2.5]" />
                  <span>Confirm & Save Expense</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
