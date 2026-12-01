import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, TrendingUp } from 'lucide-react';
import type { Income, IncomeSource, PaymentMethod } from '../../types';
import { INCOME_SOURCES, PAYMENT_METHODS } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { incomeService } from '../../services/incomeService';
import { getCurrencySymbol, isValidDateString, toLocalDateString } from '../../utils/formatters';

interface AddIncomeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (newIncome?: Income) => void;
  initialData?: Income | null;
}

const INCOME_QUICK_PRESETS = [
  { label: 'Monthly Allowance', amount: 6500, source: 'Allowance' as IncomeSource },
  { label: 'Internship Stipend', amount: 5000, source: 'Stipend' as IncomeSource },
  { label: 'Freelance Project', amount: 1500, source: 'Freelance' as IncomeSource },
  { label: 'Cashback / Refund', amount: 250, source: 'Refund' as IncomeSource },
];

export const AddIncomeModal: React.FC<AddIncomeModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  initialData,
}) => {
  const { user, profile } = useAuth();
  const { showToast } = useToast();

  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [source, setSource] = useState<IncomeSource>('Allowance');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [date, setDate] = useState(toLocalDateString());
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const currency = profile?.currency || 'INR';
  const currencySymbol = getCurrencySymbol(currency);

  useEffect(() => {
    if (!isOpen) return;
    if (initialData) {
      setAmount(String(initialData.amount));
      setDescription(initialData.description || '');
      setSource(initialData.source || 'Allowance');
      setPaymentMethod(initialData.payment_method || 'UPI');
      setDate(initialData.date || toLocalDateString());
      setNotes(initialData.notes || '');
    } else {
      setAmount('');
      setDescription('');
      setSource('Allowance');
      setPaymentMethod('UPI');
      setDate(toLocalDateString());
      setNotes('');
    }
  }, [isOpen, initialData]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const numericAmount = parseFloat(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0 || numericAmount > 10000000) {
      showToast('Please enter a valid income amount between 0.01 and 1,00,00,000', 'error');
      return;
    }

    const trimmedDesc = description.trim();
    if (!trimmedDesc || trimmedDesc.length > 200) {
      showToast('Description must be between 1 and 200 characters', 'error');
      return;
    }

    if (!isValidDateString(date)) {
      showToast('Please enter a valid date', 'error');
      return;
    }

    if (notes.trim().length > 300) {
      showToast('Notes cannot exceed 300 characters', 'error');
      return;
    }

    if (!user) {
      showToast('You must be logged in to save income', 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      if (initialData?.id) {
        const { data, error } = await incomeService.updateIncome(
          initialData.id,
          {
            amount: Math.round(numericAmount * 100) / 100,
            description: trimmedDesc,
            source,
            payment_method: paymentMethod,
            date,
            notes: notes.trim() || undefined,
          },
          user.id
        );
        if (error) throw error;
        showToast('Income updated successfully!', 'success');
        onSuccess(data || undefined);
      } else {
        const { data, error } = await incomeService.addIncome({
          user_id: user.id,
          amount: Math.round(numericAmount * 100) / 100,
          description: trimmedDesc,
          source,
          payment_method: paymentMethod,
          date,
          notes: notes.trim() || undefined,
        });
        if (error) throw error;
        showToast('Income recorded! Balance & savings updated.', 'success');
        onSuccess(data || undefined);
      }
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save income';
      showToast(msg, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in overflow-y-auto">
      <div className="bg-white dark:bg-[#0d1424] rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-slate-200 dark:border-slate-800 my-auto max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center border border-emerald-500/20">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {initialData ? 'Edit Income' : 'Record Income'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Add allowance, stipend, freelance earnings, or refunds
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close income modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!initialData && (
          <div className="mt-4">
            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block mb-2">
              Quick Presets:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {INCOME_QUICK_PRESETS.map((preset) => (
                <button
                  type="button"
                  key={preset.label}
                  onClick={() => {
                    setAmount(String(preset.amount));
                    setDescription(preset.label);
                    setSource(preset.source);
                  }}
                  className="px-2.5 py-1 text-xs rounded-lg bg-slate-100 dark:bg-slate-800/80 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-slate-700 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400 border border-slate-200/60 dark:border-slate-700/60 transition-colors"
                >
                  {preset.label} ({currencySymbol}
                  {preset.amount})
                </button>
              ))}
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
              Amount ({currency})
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-emerald-500 font-bold text-lg">
                {currencySymbol}
              </div>
              <input
                type="number"
                step="any"
                min="0.01"
                max="10000000"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-xl text-lg font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
              Description
            </label>
            <input
              type="text"
              required
              maxLength={200}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. December Allowance, Tech Fest Design"
              className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
              Income Source
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {INCOME_SOURCES.map((src) => {
                const isSelected = source === src;
                return (
                  <button
                    type="button"
                    key={src}
                    onClick={() => setSource(src)}
                    className={`px-2.5 py-2 rounded-xl border text-[11px] font-medium transition-all text-center ${
                      isSelected
                        ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-semibold shadow-sm'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    {src}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                Received Via
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {PAYMENT_METHODS.map((pm) => (
                  <button
                    type="button"
                    key={pm}
                    onClick={() => setPaymentMethod(pm)}
                    className={`py-2 px-2 text-xs font-medium rounded-xl border text-center transition-all ${
                      paymentMethod === pm
                        ? 'bg-brand-50 dark:bg-brand-950/60 border-brand-500 text-brand-700 dark:text-brand-300 font-bold'
                        : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {pm}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                Date
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
              Notes <span className="normal-case text-slate-400 font-normal">(Optional)</span>
            </label>
            <input
              type="text"
              maxLength={300}
              placeholder="e.g. Savings deposit or reimbursement"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-sm font-semibold rounded-xl shadow-md shadow-emerald-500/20 active:scale-95 disabled:opacity-50 transition-all"
            >
              {isSubmitting ? 'Saving...' : initialData ? 'Update Income' : 'Save Income'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
