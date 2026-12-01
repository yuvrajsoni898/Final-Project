import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, Sparkles, Upload, Camera, FileText, Trash2, Receipt } from 'lucide-react';
import type { Expense, ExpenseCategory, ExpenseReceipt, PaymentMethod } from '../../types';
import { CATEGORIES, PAYMENT_METHODS, CATEGORY_DETAILS } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { expenseService } from '../../services/expenseService';
import { receiptService, validateReceiptFile } from '../../services/receiptService';
import { getCurrencySymbol, isValidDateString, toLocalDateString } from '../../utils/formatters';

interface AddExpenseModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (newExpense?: Expense) => void;
  initialData?: Expense | null; // For editing
  existingReceipt?: ExpenseReceipt | null;
}

const STUDENT_QUICK_PRESETS = [
  { label: 'Mess / Canteen Thali', amount: 80, category: 'Food' as ExpenseCategory },
  { label: 'Chai & Maggi', amount: 45, category: 'Food' as ExpenseCategory },
  { label: 'Shared Auto Fare', amount: 30, category: 'Travel' as ExpenseCategory },
  { label: 'Photocopy / Printouts', amount: 50, category: 'Study' as ExpenseCategory },
  { label: 'Mobile 1.5GB Recharge', amount: 299, category: 'Bills' as ExpenseCategory },
];

export const AddExpenseModal: React.FC<AddExpenseModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  initialData,
  existingReceipt,
}) => {
  const { user, profile } = useAuth();
  const { showToast } = useToast();

  const [amount, setAmount] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [category, setCategory] = useState<ExpenseCategory>('Food');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [date, setDate] = useState<string>(toLocalDateString());
  const [notes, setNotes] = useState<string>('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState<string | null>(null);
  const [receiptDescription, setReceiptDescription] = useState<string>('');
  const [removeExistingReceipt, setRemoveExistingReceipt] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const currency = profile?.currency || 'INR';
  const currencySymbol = getCurrencySymbol(currency);

  useEffect(() => {
    return () => {
      if (receiptPreviewUrl) {
        URL.revokeObjectURL(receiptPreviewUrl);
      }
    };
  }, [receiptPreviewUrl]);

  // Sync or reset form whenever modal opens or initialData changes
  useEffect(() => {
    if (!isOpen) return;
    if (receiptPreviewUrl) {
      URL.revokeObjectURL(receiptPreviewUrl);
    }
    setReceiptFile(null);
    setReceiptPreviewUrl(null);
    setRemoveExistingReceipt(false);

    if (initialData) {
      setAmount(String(initialData.amount));
      setDescription(initialData.description || '');
      setCategory(initialData.category || 'Food');
      setPaymentMethod(initialData.payment_method || 'UPI');
      setDate(initialData.date || toLocalDateString());
      setNotes(initialData.notes || '');
      setReceiptDescription(existingReceipt?.description || '');
    } else {
      setAmount('');
      setDescription('');
      setCategory('Food');
      setPaymentMethod('UPI');
      setDate(toLocalDateString());
      setNotes('');
      setReceiptDescription('');
    }
  }, [isOpen, initialData, existingReceipt]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const numericAmount = parseFloat(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0 || numericAmount > 10000000) {
      showToast('Please enter a valid amount between 0.01 and 1,00,00,000', 'error');
      return;
    }

    const trimmedDesc = description.trim();
    if (!trimmedDesc || trimmedDesc.length > 200) {
      showToast('Description must be between 1 and 200 characters', 'error');
      return;
    }

    if (!isValidDateString(date)) {
      showToast('Please enter a valid expense date', 'error');
      return;
    }

    if (notes.trim().length > 300) {
      showToast('Notes cannot exceed 300 characters', 'error');
      return;
    }

    if (!user) {
      showToast('You must be logged in to save expenses', 'error');
      return;
    }

    setIsSubmitting(true);

    try {
      let savedExpense: Expense | undefined;
      if (initialData?.id) {
        const { data, error } = await expenseService.updateExpense(
          initialData.id,
          {
            amount: Math.round(numericAmount * 100) / 100,
            description: trimmedDesc,
            category,
            payment_method: paymentMethod,
            date,
            notes: notes.trim() || undefined,
          },
          user.id
        );

        if (error) throw error;
        savedExpense = data || undefined;

        if (existingReceipt && removeExistingReceipt && !receiptFile) {
          await receiptService.deleteReceipt(existingReceipt, user.id);
        } else if (receiptFile) {
          const rcptRes = existingReceipt
            ? await receiptService.replaceReceipt({
                existing: existingReceipt,
                userId: user.id,
                file: receiptFile,
                description: receiptDescription,
              })
            : await receiptService.uploadReceipt({
                userId: user.id,
                expenseId: initialData.id,
                file: receiptFile,
                description: receiptDescription,
              });
          if (rcptRes.error) {
            showToast(`Expense updated, but receipt failed: ${rcptRes.error.message}`, 'error');
            onSuccess(savedExpense);
            onClose();
            return;
          }
        }

        showToast('Expense updated successfully! ✨', 'success');
        onSuccess(savedExpense);
      } else {
        const { data, error } = await expenseService.addExpense({
          user_id: user.id,
          amount: Math.round(numericAmount * 100) / 100,
          description: trimmedDesc,
          category,
          payment_method: paymentMethod,
          date,
          notes: notes.trim() || undefined,
        });

        if (error) throw error;
        savedExpense = data || undefined;

        if (receiptFile && savedExpense?.id) {
          const { error: rcptErr } = await receiptService.uploadReceipt({
            userId: user.id,
            expenseId: savedExpense.id,
            file: receiptFile,
            description: receiptDescription,
          });
          if (rcptErr) {
            showToast(`Expense saved, but receipt upload failed: ${rcptErr.message}`, 'error');
            onSuccess(savedExpense);
            onClose();
            return;
          }
        }

        showToast(
          receiptFile
            ? 'Expense & digital receipt saved securely!'
            : 'Expense logged! Safe spend recalculated 🚀',
          'success'
        );
        onSuccess(savedExpense);
      }
      onClose();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to save expense';
      showToast(message, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSelectReceiptFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const check = validateReceiptFile(file);
    if (!check.valid) {
      showToast(check.error || 'Invalid receipt file', 'error');
      return;
    }

    if (receiptPreviewUrl) {
      URL.revokeObjectURL(receiptPreviewUrl);
    }

    setReceiptFile(file);
    setRemoveExistingReceipt(false);
    if (check.fileType !== 'application/pdf') {
      setReceiptPreviewUrl(URL.createObjectURL(file));
    } else {
      setReceiptPreviewUrl(null);
    }
  };

  const handleClearSelectedReceipt = () => {
    if (receiptPreviewUrl) URL.revokeObjectURL(receiptPreviewUrl);
    setReceiptFile(null);
    setReceiptPreviewUrl(null);
  };

  const handleQuickPreset = (preset: (typeof STUDENT_QUICK_PRESETS)[0]) => {
    setAmount(String(preset.amount));
    setDescription(preset.label);
    setCategory(preset.category);
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-slate-200 dark:border-slate-800 my-auto max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-400 flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {initialData ? 'Edit Expense' : 'Log New Expense'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Track your student spends &amp; keep your allowance safe
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Quick hostel presets (only for new expense) */}
        {!initialData && (
          <div className="mt-4">
            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block mb-2">
              Quick Hostel / PG Presets:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {STUDENT_QUICK_PRESETS.map((preset) => (
                <button
                  type="button"
                  key={preset.label}
                  onClick={() => handleQuickPreset(preset)}
                  className="px-2.5 py-1 text-xs rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-brand-50 dark:hover:bg-brand-950/60 text-slate-700 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-300 border border-slate-200/60 dark:border-slate-700/60 transition-colors"
                >
                  {preset.label} ({currencySymbol}
                  {preset.amount})
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Expense Form */}
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {/* Amount input */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
              Amount ({currency})
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 font-bold text-lg">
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
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-lg font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          {/* Description */}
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
              placeholder="e.g. Canteen lunch, Xerox printouts, Auto fare"
              className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>

          {/* Category Selection */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
              Category
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {CATEGORIES.map((cat) => {
                const meta = CATEGORY_DETAILS[cat];
                const isSelected = category === cat;

                return (
                  <button
                    type="button"
                    key={cat}
                    onClick={() => setCategory(cat)}
                    className={`flex items-center gap-1.5 px-2.5 py-2.5 rounded-xl border text-[11px] font-medium transition-all ${
                      isSelected
                        ? 'border-brand-500 bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 font-semibold shadow-sm'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 text-slate-600 dark:text-slate-400 hover:border-slate-300'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: meta.color }}
                    />
                    <span className="whitespace-nowrap">{cat}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Payment Method & Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Payment method */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                Payment Method
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {PAYMENT_METHODS.map((pm) => (
                  <button
                    type="button"
                    key={pm}
                    onClick={() => setPaymentMethod(pm)}
                    className={`py-2 px-2 text-xs font-medium rounded-xl border text-center transition-all ${
                      paymentMethod === pm
                        ? 'bg-accent-50 dark:bg-accent-950/60 border-accent-500 text-accent-700 dark:text-accent-300 font-bold shadow-xs'
                        : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {pm}
                  </button>
                ))}
              </div>
            </div>

            {/* Date */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                Date
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          {/* Optional Notes */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
              Notes <span className="normal-case text-slate-400 font-normal">(Optional)</span>
            </label>
            <input
              type="text"
              maxLength={300}
              placeholder="e.g. Treat for friends, split with roommate, bill #123"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>

          {/* Digital Bill / Receipt Attachment */}
          <div className="p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Receipt className="w-4 h-4 text-brand-500" />
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  Digital Bill / Receipt
                </span>
              </div>
              <span className="text-[10px] font-medium text-slate-400">
                JPG, PNG, PDF • Max 5MB
              </span>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
              onChange={handleSelectReceiptFile}
              className="hidden"
              aria-label="Upload receipt file"
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/jpeg,image/png"
              capture="environment"
              onChange={handleSelectReceiptFile}
              className="hidden"
              aria-label="Capture receipt with camera"
            />

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-brand-500/30 bg-brand-500/10 hover:bg-brand-500/20 text-brand-700 dark:text-brand-300 text-xs font-semibold transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{receiptFile || existingReceipt ? 'Replace File' : 'Upload Receipt'}</span>
              </button>

              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Camera</span>
              </button>

              {existingReceipt && !receiptFile && !removeExistingReceipt && (
                <button
                  type="button"
                  onClick={() => setRemoveExistingReceipt(true)}
                  className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove Existing</span>
                </button>
              )}
            </div>

            {/* New Selected Receipt Preview */}
            {receiptFile && (
              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center gap-3">
                {receiptPreviewUrl ? (
                  <img
                    src={receiptPreviewUrl}
                    alt="Receipt preview"
                    className="w-12 h-12 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-lg bg-rose-500/10 text-rose-500 flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5" />
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {receiptFile.name}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {(receiptFile.size / 1024).toFixed(1)} KB • Ready to attach
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleClearSelectedReceipt}
                  aria-label="Remove selected receipt"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Existing Receipt Summary on Edit */}
            {existingReceipt && !receiptFile && !removeExistingReceipt && (
              <div className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-emerald-500/30 flex items-center justify-between gap-2 text-xs">
                <span className="truncate text-slate-700 dark:text-slate-200 font-medium">
                  Attached: <strong>{existingReceipt.original_filename}</strong>
                </span>
                <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold shrink-0">
                  Saved
                </span>
              </div>
            )}

            {existingReceipt && removeExistingReceipt && !receiptFile && (
              <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                Existing receipt will be detached on Save.{' '}
                <button
                  type="button"
                  onClick={() => setRemoveExistingReceipt(false)}
                  className="underline font-bold"
                >
                  Undo
                </button>
              </p>
            )}

            {(receiptFile || (existingReceipt && !removeExistingReceipt)) && (
              <input
                type="text"
                maxLength={200}
                value={receiptDescription}
                onChange={(e) => setReceiptDescription(e.target.value)}
                placeholder="Optional receipt label (e.g. Restaurant GST invoice)"
                aria-label="Optional receipt description"
                className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            )}
          </div>

          {/* Buttons */}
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
              className="px-5 py-2.5 bg-gradient-to-r from-brand-600 to-accent-600 hover:from-brand-500 hover:to-accent-500 text-white text-sm font-semibold rounded-xl shadow-md shadow-brand-500/25 active:scale-95 disabled:opacity-50 transition-all flex items-center gap-2"
            >
              {isSubmitting ? (
                <>
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <span>{initialData ? 'Update Expense' : 'Save Expense'}</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
