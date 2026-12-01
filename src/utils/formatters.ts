/**
 * Utility functions for currency, local dates, CSV export, and budget calculations
 */

export const SUPPORTED_CURRENCIES = ['INR', 'USD', 'EUR', 'GBP'] as const;

export const formatCurrency = (amount: number, currency = 'INR'): string => {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  if (currency === 'INR') {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(safeAmount);
  }

  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency,
    maximumFractionDigits: 0,
  }).format(safeAmount);
};

export const getCurrencySymbol = (currency = 'INR'): string => {
  switch (currency) {
    case 'INR':
      return '₹';
    case 'USD':
      return '$';
    case 'EUR':
      return '€';
    case 'GBP':
      return '£';
    default:
      return '₹';
  }
};

/**
 * Returns YYYY-MM-DD in the user's local timezone (avoids UTC midnight shift).
 */
export const toLocalDateString = (date: Date = new Date()): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

/**
 * Parses a YYYY-MM-DD date string into a local Date without UTC offset bugs.
 */
export const parseLocalDate = (dateString: string): Date => {
  if (!dateString) return new Date(NaN);
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateString.trim());
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = Number(match[3]);
    return new Date(year, month, day);
  }
  return new Date(dateString);
};

export const isValidDateString = (dateString: string): boolean => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateString.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(year, month - 1, day);
  return (
    dt.getFullYear() === year &&
    dt.getMonth() === month - 1 &&
    dt.getDate() === day
  );
};

export const formatDate = (dateString: string): string => {
  if (!dateString) return '';
  const date = parseLocalDate(dateString);
  if (isNaN(date.getTime())) return dateString;
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

export const getDaysInCurrentMonth = (): number => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
};

export const getCurrentDayOfMonth = (): number => {
  return new Date().getDate();
};

export const getDaysElapsedInMonthSafe = (): number => {
  return Math.max(1, new Date().getDate());
};

export const getDaysLeftInMonth = (): number => {
  const totalDays = getDaysInCurrentMonth();
  const currentDay = getCurrentDayOfMonth();
  return Math.max(1, totalDays - currentDay + 1); // including today
};

export const getMonthName = (): string => {
  return new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
};

/**
 * Escapes CSV cells to prevent formula injection and quoting issues.
 */
const escapeCsvCell = (value: string | number): string => {
  const str = String(value ?? '');
  const sanitized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${sanitized.replace(/"/g, '""')}"`;
};

/**
 * Downloads CSV safely via Blob (prevents '#' truncation in data: URIs).
 */
export const downloadCsvFile = (
  filename: string,
  headers: string[],
  rows: Array<Array<string | number>>
): void => {
  const csvBody = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ].join('\n');

  const blob = new Blob([csvBody], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};
