import { supabase, isSupabaseConfigured } from '../lib/supabase';
import type { ExpenseReceipt, ReceiptFileType } from '../types';

export const RECEIPT_BUCKET = 'expense-receipts';
export const MAX_RECEIPT_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_RECEIPT_MIME_TYPES: ReceiptFileType[] = [
  'image/jpeg',
  'image/png',
  'application/pdf',
];

function isLocalUser(userId?: string): boolean {
  if (!userId) return true;
  return !isSupabaseConfigured() || userId === 'demo-student-user' || userId.startsWith('local_');
}

function getLocalReceiptsKey(userId: string): string {
  return userId === 'demo-student-user'
    ? 'pocketpilot_demo_receipts'
    : `pocketpilot_receipts_${userId}`;
}

function getLocalReceipts(userId: string): ExpenseReceipt[] {
  const raw = localStorage.getItem(getLocalReceiptsKey(userId));
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as ExpenseReceipt[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalReceipts(userId: string, list: ExpenseReceipt[]) {
  localStorage.setItem(getLocalReceiptsKey(userId), JSON.stringify(list));
}

function sanitizeFilename(name: string): string {
  const clean = name
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_{2,}/g, '_');
  return clean.slice(-120) || `receipt_${Date.now()}`;
}

export function normalizeReceiptMimeType(file: File): ReceiptFileType | null {
  const type = (file.type || '').toLowerCase();
  const ext = file.name.split('.').pop()?.toLowerCase() || '';

  if (type === 'image/jpeg' || type === 'image/jpg' || (!type && (ext === 'jpg' || ext === 'jpeg'))) {
    return 'image/jpeg';
  }
  if (type === 'image/png' || (!type && ext === 'png')) {
    return 'image/png';
  }
  if (type === 'application/pdf' || (!type && ext === 'pdf')) {
    return 'application/pdf';
  }
  return null;
}

export function validateReceiptFile(file: File): {
  valid: boolean;
  fileType?: ReceiptFileType;
  error?: string;
} {
  const normalizedType = normalizeReceiptMimeType(file);
  if (!normalizedType || !ALLOWED_RECEIPT_MIME_TYPES.includes(normalizedType)) {
    return {
      valid: false,
      error: 'Unsupported receipt format. Only JPG, JPEG, PNG, and PDF files are permitted.',
    };
  }

  if (file.size <= 0) {
    return { valid: false, error: 'Selected receipt file appears empty.' };
  }

  if (file.size > MAX_RECEIPT_SIZE_BYTES) {
    return {
      valid: false,
      error: 'Receipt file exceeds the 5 MB limit. Please upload a smaller image or PDF.',
    };
  }

  return { valid: true, fileType: normalizedType };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read receipt file'));
    reader.readAsDataURL(file);
  });
}

async function compressImageForLocalStore(file: File, mimeType: ReceiptFileType): Promise<string> {
  if (mimeType === 'application/pdf') {
    return readFileAsDataUrl(file);
  }
  const rawUrl = await readFileAsDataUrl(file);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1100;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const scale = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL(mimeType === 'image/png' ? 'image/png' : 'image/jpeg', 0.8));
    };
    img.onerror = () => resolve(rawUrl);
    img.src = rawUrl;
  });
}

function buildUniqueStoragePath(userId: string, expenseId: string, filename: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${userId}/${expenseId}/${Date.now()}_${rand}_${sanitizeFilename(filename)}`;
}

const RECEIPT_COLUMNS =
  'id, expense_id, user_id, storage_path, original_filename, file_type, file_size, description, uploaded_at';

export const receiptService = {
  async getReceiptsByUser(
    userId: string
  ): Promise<{ data: ExpenseReceipt[] | null; error: Error | null }> {
    if (isLocalUser(userId)) {
      return { data: getLocalReceipts(userId), error: null };
    }

    try {
      const { data, error } = await supabase
        .from('expense_receipts')
        .select(RECEIPT_COLUMNS)
        .eq('user_id', userId)
        .order('uploaded_at', { ascending: false })
        .limit(2000);

      if (error) throw error;
      return { data: (data as ExpenseReceipt[]) || [], error: null };
    } catch (err) {
      return { data: null, error: err as Error };
    }
  },

  async uploadReceipt(params: {
    userId: string;
    expenseId: string;
    file: File;
    description?: string;
  }): Promise<{ data: ExpenseReceipt | null; error: Error | null }> {
    const { userId, expenseId, file, description } = params;
    const validation = validateReceiptFile(file);
    if (!validation.valid || !validation.fileType) {
      return { data: null, error: new Error(validation.error || 'Invalid receipt file') };
    }

    const storagePath = buildUniqueStoragePath(userId, expenseId, file.name);
    const cleanDesc = description?.trim() ? description.trim().slice(0, 200) : undefined;

    if (isLocalUser(userId)) {
      try {
        const localDataUrl = await compressImageForLocalStore(file, validation.fileType);
        const rec: ExpenseReceipt = {
          id: `rcpt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          expense_id: expenseId,
          user_id: userId,
          storage_path: storagePath,
          original_filename: sanitizeFilename(file.name),
          file_type: validation.fileType,
          file_size: file.size,
          description: cleanDesc,
          uploaded_at: new Date().toISOString(),
          local_data_url: localDataUrl,
        };
        const existing = getLocalReceipts(userId);
        saveLocalReceipts(userId, [rec, ...existing]);
        return { data: rec, error: null };
      } catch (err) {
        return { data: null, error: err as Error };
      }
    }

    try {
      const { error: uploadErr } = await supabase.storage
        .from(RECEIPT_BUCKET)
        .upload(storagePath, file, {
          contentType: validation.fileType,
          upsert: false,
          cacheControl: '3600',
        });

      if (uploadErr) {
        throw new Error(`Storage upload failed: ${uploadErr.message}`);
      }

      const { data, error: metaErr } = await supabase
        .from('expense_receipts')
        .insert([
          {
            expense_id: expenseId,
            user_id: userId,
            storage_path: storagePath,
            original_filename: sanitizeFilename(file.name),
            file_type: validation.fileType,
            file_size: file.size,
            description: cleanDesc || null,
          },
        ])
        .select(RECEIPT_COLUMNS)
        .single();

      if (metaErr) {
        // Roll back storage file cleanly if DB metadata write fails
        await supabase.storage.from(RECEIPT_BUCKET).remove([storagePath]);
        throw new Error(`Receipt metadata save failed: ${metaErr.message}`);
      }

      return { data: data as ExpenseReceipt, error: null };
    } catch (err) {
      return { data: null, error: err as Error };
    }
  },

  async replaceReceipt(params: {
    existing: ExpenseReceipt;
    userId: string;
    file: File;
    description?: string;
  }): Promise<{ data: ExpenseReceipt | null; error: Error | null }> {
    const { existing, userId, file, description } = params;
    if (existing.user_id !== userId) {
      return { data: null, error: new Error('Unauthorized receipt modification attempt.') };
    }

    const validation = validateReceiptFile(file);
    if (!validation.valid || !validation.fileType) {
      return { data: null, error: new Error(validation.error || 'Invalid receipt file') };
    }

    const newPath = buildUniqueStoragePath(userId, existing.expense_id, file.name);
    const cleanDesc = description?.trim() ? description.trim().slice(0, 200) : existing.description;

    if (isLocalUser(userId)) {
      try {
        const localDataUrl = await compressImageForLocalStore(file, validation.fileType);
        const list = getLocalReceipts(userId);
        const updated: ExpenseReceipt = {
          ...existing,
          storage_path: newPath,
          original_filename: sanitizeFilename(file.name),
          file_type: validation.fileType,
          file_size: file.size,
          description: cleanDesc,
          uploaded_at: new Date().toISOString(),
          local_data_url: localDataUrl,
        };
        saveLocalReceipts(
          userId,
          list.map((r) => (r.id === existing.id ? updated : r))
        );
        return { data: updated, error: null };
      } catch (err) {
        return { data: null, error: err as Error };
      }
    }

    try {
      const { error: uploadErr } = await supabase.storage
        .from(RECEIPT_BUCKET)
        .upload(newPath, file, {
          contentType: validation.fileType,
          upsert: false,
          cacheControl: '3600',
        });

      if (uploadErr) throw new Error(`Upload failed: ${uploadErr.message}`);

      const { data, error: metaErr } = await supabase
        .from('expense_receipts')
        .update({
          storage_path: newPath,
          original_filename: sanitizeFilename(file.name),
          file_type: validation.fileType,
          file_size: file.size,
          description: cleanDesc || null,
          uploaded_at: new Date().toISOString(),
        })
        .eq('id', existing.id)
        .eq('user_id', userId)
        .select(RECEIPT_COLUMNS)
        .single();

      if (metaErr) {
        await supabase.storage.from(RECEIPT_BUCKET).remove([newPath]);
        throw new Error(`Could not update receipt record: ${metaErr.message}`);
      }

      // Remove old object cleanly after DB points to new object
      await supabase.storage.from(RECEIPT_BUCKET).remove([existing.storage_path]);
      return { data: data as ExpenseReceipt, error: null };
    } catch (err) {
      return { data: null, error: err as Error };
    }
  },

  async getSignedUrl(
    receipt: ExpenseReceipt,
    userId: string,
    expiresInSeconds = 300,
    downloadFilename?: string
  ): Promise<{ url: string | null; error: Error | null }> {
    if (!userId || receipt.user_id !== userId) {
      return { url: null, error: new Error('Access denied: receipt ownership mismatch.') };
    }

    if (isLocalUser(userId)) {
      if (receipt.local_data_url) {
        return { url: receipt.local_data_url, error: null };
      }
      return { url: null, error: new Error('Local receipt preview data not found.') };
    }

    try {
      // Verify ownership row in RLS-enforced database before generating temporary signed URL
      const { data: verified, error: checkErr } = await supabase
        .from('expense_receipts')
        .select('id, storage_path')
        .eq('id', receipt.id)
        .eq('user_id', userId)
        .maybeSingle();

      if (checkErr) throw checkErr;
      if (!verified) {
        throw new Error('Receipt record not found or unauthorized.');
      }

      const { data, error } = await supabase.storage
        .from(RECEIPT_BUCKET)
        .createSignedUrl(
          verified.storage_path,
          expiresInSeconds,
          downloadFilename ? { download: downloadFilename } : undefined
        );

      if (error || !data?.signedUrl) {
        throw new Error(error?.message || 'Unable to generate temporary signed receipt URL.');
      }

      return { url: data.signedUrl, error: null };
    } catch (err) {
      return { url: null, error: err as Error };
    }
  },

  async deleteReceipt(
    receipt: ExpenseReceipt,
    userId: string
  ): Promise<{ error: Error | null }> {
    if (!userId || receipt.user_id !== userId) {
      return { error: new Error('Unauthorized receipt deletion.') };
    }

    if (isLocalUser(userId)) {
      const next = getLocalReceipts(userId).filter((r) => r.id !== receipt.id);
      saveLocalReceipts(userId, next);
      return { error: null };
    }

    try {
      const { error: storageErr } = await supabase.storage
        .from(RECEIPT_BUCKET)
        .remove([receipt.storage_path]);
      if (storageErr) {
        console.warn('Storage remove warning:', storageErr.message);
      }

      const { error: dbErr } = await supabase
        .from('expense_receipts')
        .delete()
        .eq('id', receipt.id)
        .eq('user_id', userId);
      if (dbErr) throw dbErr;

      return { error: null };
    } catch (err) {
      return { error: err as Error };
    }
  },

  async deleteReceiptsForExpense(expenseId: string, userId?: string): Promise<void> {
    if (!userId) return;

    if (isLocalUser(userId)) {
      const next = getLocalReceipts(userId).filter((r) => r.expense_id !== expenseId);
      saveLocalReceipts(userId, next);
      return;
    }

    try {
      const { data } = await supabase
        .from('expense_receipts')
        .select('id, storage_path')
        .eq('expense_id', expenseId)
        .eq('user_id', userId);

      if (data && data.length > 0) {
        const paths = data.map((r) => r.storage_path).filter(Boolean);
        if (paths.length > 0) {
          await supabase.storage.from(RECEIPT_BUCKET).remove(paths);
        }
        await supabase
          .from('expense_receipts')
          .delete()
          .eq('expense_id', expenseId)
          .eq('user_id', userId);
      }
    } catch (err) {
      console.warn('Failed to clean up expense receipts:', err);
    }
  },
};
