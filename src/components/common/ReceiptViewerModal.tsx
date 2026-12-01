import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Download,
  RefreshCw,
  Trash2,
  FileText,
  ExternalLink,
  AlertCircle,
  Receipt,
  Calendar,
} from 'lucide-react';
import type { Expense, ExpenseReceipt } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { receiptService, validateReceiptFile } from '../../services/receiptService';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { ConfirmDialog } from './ConfirmDialog';

interface ReceiptViewerModalProps {
  isOpen: boolean;
  receipt: ExpenseReceipt | null;
  expense: Expense | null;
  onClose: () => void;
  onReceiptUpdated: (updated: ExpenseReceipt) => void;
  onReceiptDeleted: (receiptId: string) => void;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const ReceiptViewerModal: React.FC<ReceiptViewerModalProps> = ({
  isOpen,
  receipt,
  expense,
  onClose,
  onReceiptUpdated,
  onReceiptDeleted,
}) => {
  const { user, profile } = useAuth();
  const { showToast } = useToast();

  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [loadingUrl, setLoadingUrl] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [isReplacing, setIsReplacing] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const replaceInputRef = useRef<HTMLInputElement>(null);
  const currency = profile?.currency || 'INR';

  const loadSignedPreview = async () => {
    if (!isOpen || !receipt || !user) return;
    setLoadingUrl(true);
    setLoadError(null);
    setZoom(1);
    try {
      const { url, error } = await receiptService.getSignedUrl(receipt, user.id, 300);
      if (error || !url) {
        throw error || new Error('Unable to authorize receipt preview');
      }
      setSignedUrl(url);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load private receipt';
      setLoadError(msg);
      setSignedUrl(null);
    } finally {
      setLoadingUrl(false);
    }
  };

  useEffect(() => {
    if (isOpen && receipt) {
      loadSignedPreview();
    } else {
      setSignedUrl(null);
      setLoadError(null);
      setZoom(1);
    }
  }, [isOpen, receipt?.id, receipt?.storage_path]);

  if (!isOpen || !receipt) return null;

  const isPdf = receipt.file_type === 'application/pdf';

  const handleDownload = async () => {
    if (!user || !receipt) return;
    try {
      const { url, error } = await receiptService.getSignedUrl(
        receipt,
        user.id,
        120,
        receipt.original_filename
      );
      if (error || !url) throw error || new Error('Download failed');

      const a = document.createElement('a');
      a.href = url;
      a.download = receipt.original_filename;
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast('Receipt download started', 'success');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not download receipt';
      showToast(msg, 'error');
    }
  };

  const handleReplaceFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !user) return;

    const check = validateReceiptFile(file);
    if (!check.valid) {
      showToast(check.error || 'Unsupported receipt file', 'error');
      return;
    }

    setIsReplacing(true);
    try {
      const { data, error } = await receiptService.replaceReceipt({
        existing: receipt,
        userId: user.id,
        file,
      });
      if (error || !data) throw error || new Error('Replace failed');
      onReceiptUpdated(data);
      showToast('Receipt replaced cleanly!', 'success');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to replace receipt';
      showToast(msg, 'error');
    } finally {
      setIsReplacing(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!user || !receipt) return;
    setIsDeleting(true);
    try {
      const { error } = await receiptService.deleteReceipt(receipt, user.id);
      if (error) throw error;
      showToast('Receipt removed permanently', 'info');
      setIsDeleteConfirmOpen(false);
      onReceiptDeleted(receipt.id);
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not delete receipt';
      showToast(msg, 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/75 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Digital Bill and Receipt Viewer"
    >
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800 shadow-2xl">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-950/50">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-brand-500/15 text-brand-500 flex items-center justify-center border border-brand-500/20 shrink-0">
              <Receipt className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                {receipt.original_filename}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {receipt.file_type.toUpperCase()} • {formatBytes(receipt.file_size)} • Private Signed Access
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt viewer"
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Linked Expense Metadata Strip */}
        {expense && (
          <div className="px-4 sm:px-6 py-3 bg-brand-500/5 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-bold text-slate-900 dark:text-white">
                {expense.description}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-brand-500/10 text-brand-600 dark:text-brand-300 border border-brand-500/20 font-semibold text-[11px]">
                {expense.category}
              </span>
              <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                <Calendar className="w-3.5 h-3.5" />
                {formatDate(expense.date)}
              </span>
              {receipt.description && (
                <span className="text-slate-500 dark:text-slate-400 italic">
                  Note: &ldquo;{receipt.description}&rdquo;
                </span>
              )}
            </div>
            <span className="text-sm font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
              -{formatCurrency(Number(expense.amount), currency)}
            </span>
          </div>
        )}

        {/* Toolbar */}
        <div className="px-4 sm:px-6 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900">
          {!isPdf ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                title="Zoom Out"
                aria-label="Zoom out receipt"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300 w-12 text-center tabular-nums">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                title="Zoom In"
                aria-label="Zoom in receipt"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                title="Reset Zoom"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <FileText className="w-4 h-4 text-rose-500" />
              <span>PDF Bill Document</span>
              {signedUrl && (
                <a
                  href={signedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-brand-600 dark:text-brand-400 hover:underline ml-2"
                >
                  <span>Open in New Tab</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={replaceInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
              onChange={handleReplaceFileSelected}
              className="hidden"
            />
            <button
              type="button"
              disabled={isReplacing}
              onClick={() => replaceInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isReplacing ? 'animate-spin' : ''}`} />
              <span>{isReplacing ? 'Replacing...' : 'Replace'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownload}
              disabled={!signedUrl}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold transition-colors disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download</span>
            </button>

            <button
              type="button"
              onClick={() => setIsDeleteConfirmOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-semibold transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
          </div>
        </div>

        {/* Viewport */}
        <div className="flex-1 overflow-auto bg-slate-100 dark:bg-slate-950 p-4 flex items-center justify-center min-h-[340px]">
          {loadingUrl ? (
            <div className="flex flex-col items-center gap-3 text-slate-400">
              <div className="w-9 h-9 border-4 border-brand-500 border-t-transparent rounded-full animate-spin" />
              <span className="text-xs font-semibold">Generating secure temporary receipt link...</span>
            </div>
          ) : loadError ? (
            <div className="text-center space-y-3 max-w-sm">
              <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
              <p className="text-xs text-slate-600 dark:text-slate-300">{loadError}</p>
              <button
                type="button"
                onClick={loadSignedPreview}
                className="px-4 py-2 rounded-xl bg-brand-600 text-white text-xs font-semibold hover:bg-brand-500"
              >
                Retry Loading Receipt
              </button>
            </div>
          ) : signedUrl ? (
            isPdf ? (
              <iframe
                src={signedUrl}
                title={receipt.original_filename}
                className="w-full h-[60vh] rounded-xl border border-slate-300 dark:border-slate-700 bg-white"
              />
            ) : (
              <div className="overflow-auto max-w-full max-h-[62vh] flex items-center justify-center">
                <img
                  src={signedUrl}
                  alt={receipt.description || receipt.original_filename}
                  style={{
                    transform: `scale(${zoom})`,
                    transformOrigin: 'center center',
                  }}
                  className="max-h-[58vh] w-auto object-contain rounded-xl shadow-lg transition-transform duration-150"
                />
              </div>
            )
          ) : null}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-950/50">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Uploaded {new Date(receipt.uploaded_at).toLocaleString()}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
          >
            Close &amp; Return to Transactions
          </button>
        </div>
      </div>

      <ConfirmDialog
        isOpen={isDeleteConfirmOpen}
        title="Remove Attached Receipt?"
        message={`Are you sure you want to permanently remove "${receipt.original_filename}" from this expense?`}
        confirmLabel="Remove Receipt"
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setIsDeleteConfirmOpen(false)}
      />
    </div>,
    document.body
  );
};
