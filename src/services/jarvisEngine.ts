import type {
  Expense,
  ExpenseCategory,
  Income,
  IncomeSource,
  PaymentMethod,
  Profile,
} from '../types';
import { CATEGORIES, INCOME_SOURCES } from '../types';
import type { SuperheroTheme } from '../context/ThemeContext';
import { SUPERHERO_THEMES } from '../context/ThemeContext';
import { expenseService } from './expenseService';
import { incomeService } from './incomeService';
import { friendService } from './friendService';
import {
  budgetService,
  computeBudgetThresholdAlerts,
  getCurrentMonthKey,
  formatMonthKeyLabel,
} from './budgetService';
import {
  answerQuestionFromSnapshot,
  computeFinancialSnapshot,
  FinancialAnalysisSnapshot,
} from './aiFinancialEngine';
import { computeAnalyticsSummary } from './analyticsEngine';
import {
  downloadCsvFile,
  formatCurrency,
  formatDate,
  isValidDateString,
  parseLocalDate,
  toLocalDateString,
} from '../utils/formatters';
import { downloadFinancialPdfReport } from '../utils/pdfReport';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

export type JarvisActionName =
  | 'navigate_to_dashboard'
  | 'navigate_to_transactions'
  | 'navigate_to_analytics'
  | 'navigate_to_budget'
  | 'navigate_to_reports'
  | 'navigate_to_splits'
  | 'navigate_to_chat'
  | 'navigate_to_settings'
  | 'navigate_to_download'
  | 'open_add_expense_modal'
  | 'open_add_income_modal'
  | 'add_expense'
  | 'add_income'
  | 'reduce_expense'
  | 'edit_last_expense'
  | 'search_transactions'
  | 'set_budget'
  | 'delete_last_transaction'
  | 'generate_report'
  | 'export_transactions_csv'
  | 'export_pdf_report'
  | 'add_friend'
  | 'list_friends_splits'
  | 'change_theme'
  | 'change_hero_theme'
  | 'sign_out'
  | 'minimize_assistant'
  | 'stop_speaking';

export interface JarvisPendingConfirmation {
  id: string;
  action: 'delete_last_transaction' | 'sign_out';
  title: string;
  description: string;
  targetId: string;
  targetKind: 'expense' | 'income' | 'session';
  targetLabel: string;
  targetAmount: number;
  targetDate: string;
}

export interface JarvisPendingClarification {
  kind: 'missing_expense_amount' | 'missing_budget_amount' | 'missing_less_amount' | 'ambiguous_command';
  category?: ExpenseCategory;
  description?: string;
  originalInput: string;
}

export interface JarvisMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  explanation?: string;
  timestamp: string;
  source: 'gemini' | 'rule-based' | 'action';
  actionExecuted?: string;
}

export interface JarvisExecutionContext {
  userId: string;
  profile: Profile | null;
  history: JarvisMessage[];
  pendingConfirmation: JarvisPendingConfirmation | null;
  pendingClarification: JarvisPendingClarification | null;
  navigate: (path: string) => void;
  setTheme: (mode: 'light' | 'dark') => void;
  setHeroTheme?: (hero: SuperheroTheme) => void;
  onOpenAddExpenseModal?: () => void;
  onOpenAddIncomeModal?: () => void;
  onSignOut?: () => Promise<void> | void;
  updateProfileBudget?: (amount: number) => Promise<void>;
  onDataMutated: () => void;
  onMinimize: () => void;
  onStopSpeaking: () => void;
}

export interface JarvisTurnResult {
  reply: string;
  explanation?: string;
  source: 'gemini' | 'rule-based' | 'action';
  actionExecuted?: string;
  pendingConfirmation?: JarvisPendingConfirmation | null;
  pendingClarification?: JarvisPendingClarification | null;
  suppressSpeech?: boolean;
}

const MAX_MONETARY_AMOUNT = 100_000_000;

const NUMBER_WORDS: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};

const SCALE_WORDS: Record<string, number> = {
  hundred: 100,
  thousand: 1000,
  lakh: 100_000,
  lac: 100_000,
};

function parseSpokenNumberWords(text: string): number | null {
  const cleaned = text.toLowerCase().replace(/[-,]/g, ' ');
  const tokens = cleaned.split(/\s+/).filter(Boolean);

  let bestValue: number | null = null;
  let current = 0;
  let total = 0;
  let inNumber = false;
  let tokenCount = 0;

  const flush = () => {
    if (!inNumber) return;
    const candidate = total + current;
    if (
      candidate > 0 &&
      candidate <= MAX_MONETARY_AMOUNT &&
      !(candidate === 1 && tokenCount === 1 && /\b(this|that|last|which)\s+one\b/i.test(text))
    ) {
      bestValue = candidate;
    }
    current = 0;
    total = 0;
    inNumber = false;
    tokenCount = 0;
  };

  for (const rawTok of tokens) {
    const tok = rawTok.replace(/[^a-z0-9]/g, '');
    if (!tok) {
      flush();
      continue;
    }
    if (/^\d+$/.test(tok)) {
      current += Number(tok);
      inNumber = true;
      tokenCount += 1;
      continue;
    }
    if (tok in NUMBER_WORDS) {
      current += NUMBER_WORDS[tok];
      inNumber = true;
      tokenCount += 1;
    } else if (tok in SCALE_WORDS) {
      const scale = SCALE_WORDS[tok];
      if (!inNumber) {
        current = 1;
        inNumber = true;
      }
      if (scale === 100) {
        current = (current || 1) * 100;
      } else {
        total += (current || 1) * scale;
        current = 0;
      }
      tokenCount += 1;
    } else if (tok === 'and' && inNumber) {
      continue;
    } else {
      flush();
      if (bestValue !== null) break;
    }
  }
  flush();
  return bestValue;
}

function normalizeInput(raw: string): string {
  let out = raw.trim().replace(/[.!?]+$/, '');
  const prefixPattern =
    /^(?:hey\s+pocket\s*pilot|pocket\s*pilot|hey\s+jarvis|ok\s+jarvis|okay\s+jarvis|jarvis|please|kindly|can\s+you|could\s+you|would\s+you|will\s+you|i\s+want\s+to|i\s+would\s+like\s+to|i\s+need\s+to|just|now|hey|hi)[,:\s-]+/i;

  for (let i = 0; i < 4; i += 1) {
    const next = out.replace(prefixPattern, '').trim();
    if (next === out) break;
    out = next;
  }
  return out;
}

function parseCategoryFromText(text: string): ExpenseCategory | null {
  const lower = text.toLowerCase();
  if (
    /\b(food|canteen|mess|chai|tea|coffee|lunch|dinner|breakfast|snack|swiggy|zomato|pizza|burger|biryani|meal|grocer(?:y|ies)|eat|maggi|thali)\b/i.test(
      lower
    )
  ) {
    return 'Food';
  }
  if (
    /\b(travel|auto|uber|ola|cab|rapido|metro|bus|train|petrol|diesel|fuel|flight|ticket|ride|commute|rickshaw)\b/i.test(
      lower
    )
  ) {
    return 'Travel';
  }
  if (
    /\b(study|book|books|notebook|xerox|print|course|tuition|exam|stationery|pen|notes|lab)\b/i.test(
      lower
    )
  ) {
    return 'Study';
  }
  if (
    /\b(entertainment|movie|cinema|netflix|spotify|prime|game|gaming|concert|party|fun|outing)\b/i.test(
      lower
    )
  ) {
    return 'Entertainment';
  }
  if (
    /\b(shopping|clothes|shirt|shoes|amazon|flipkart|myntra|gadget|accessories|store)\b/i.test(
      lower
    )
  ) {
    return 'Shopping';
  }
  if (
    /\b(bill|bills|rent|electricity|wifi|internet|broadband|recharge|mobile|phone|water|gas|utility)\b/i.test(
      lower
    )
  ) {
    return 'Bills';
  }
  if (
    /\b(health|medicine|medical|doctor|clinic|pharmacy|hospital|gym|fitness|checkup)\b/i.test(
      lower
    )
  ) {
    return 'Health';
  }
  if (/\bother\b/i.test(lower)) {
    return 'Other';
  }
  return null;
}

function parseIncomeSourceFromText(text: string): IncomeSource {
  const lower = text.toLowerCase();
  if (lower.includes('allowance') || lower.includes('pocket money') || lower.includes('parents')) {
    return 'Allowance';
  }
  if (lower.includes('stipend') || lower.includes('intern')) return 'Stipend';
  if (lower.includes('freelance') || lower.includes('client') || lower.includes('project')) {
    return 'Freelance';
  }
  if (lower.includes('part-time') || lower.includes('part time') || lower.includes('tutor')) {
    return 'Part-Time';
  }
  if (lower.includes('scholarship') || lower.includes('grant')) return 'Scholarship';
  if (lower.includes('gift') || lower.includes('bonus')) return 'Gift';
  if (lower.includes('refund') || lower.includes('cashback')) return 'Refund';
  return 'Other';
}

function parsePaymentMethodFromText(text: string): PaymentMethod {
  const lower = text.toLowerCase();
  if (/\b(cash|atm|notes)\b/i.test(lower)) return 'Cash';
  if (/\b(card|credit|debit|visa|mastercard)\b/i.test(lower)) return 'Card';
  return 'UPI';
}

function parseAmountFromText(text: string): number | null {
  // Handle "2k" / "1.5k" shorthand first
  const kMatch = text.match(/\b(\d+(?:\.\d+)?)\s*k\b/i);
  if (kMatch) {
    const val = Math.round(Number(kMatch[1]) * 1000);
    if (Number.isFinite(val) && val > 0 && val <= MAX_MONETARY_AMOUNT) return val;
  }

  const match = text.match(
    /(?:₹|rs\.?|inr|\$|€|£)?\s*(\d[\d,]*(?:\.\d{1,2})?)\s*(?:rupees|rupee|rs\.?|inr|bucks|dollars|₹)?/i
  );
  if (match) {
    const cleaned = Number(match[1].replace(/,/g, ''));
    if (Number.isFinite(cleaned) && cleaned > 0 && cleaned <= MAX_MONETARY_AMOUNT) {
      return cleaned;
    }
  }

  // Spoken word fallback (e.g. "two hundred rupees", "fifty")
  return parseSpokenNumberWords(text);
}

function parseDateFromText(text: string): string {
  const lower = text.toLowerCase();
  const d = new Date();
  if (lower.includes('day before yesterday')) {
    d.setDate(d.getDate() - 2);
  } else if (lower.includes('yesterday')) {
    d.setDate(d.getDate() - 1);
  }
  return toLocalDateString(d);
}

function buildSmartDescription(raw: string, category: ExpenseCategory): string {
  let stripped = raw
    .replace(/^(?:i\s+)?(?:add|record|log|spend|spent|paid|bought|put|enter|create|new|expense|an expense)\s+/i, '')
    .replace(/\b(?:an|a|the|my|of|for|on|in|to)\b/gi, ' ')
    .replace(/(?:₹|rs\.?|inr|\$|€|£)\s*\d[\d,]*(?:\.\d+)?/gi, '')
    .replace(/\b\d[\d,]*(?:\.\d+)?\s*(?:rupees|rupee|rs\.?|inr|bucks|dollars|k)?\b/gi, '')
    .replace(/\b(?:yesterday|today|via|using|with|by)\s*(?:upi|cash|card)?\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Also strip spoken number words if digits were absent
  const numberWordRegex = new RegExp(
    `\\b(?:${[...Object.keys(NUMBER_WORDS), ...Object.keys(SCALE_WORDS)].join('|')})\\b`,
    'gi'
  );
  stripped = stripped
    .replace(numberWordRegex, ' ')
    .replace(/\b(?:rupees|rupee|bucks|dollars|expenses|expense)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!stripped || stripped.length < 2) {
    return `${category} expense`;
  }
  return stripped.charAt(0).toUpperCase() + stripped.slice(1, 79);
}

function findMatchingExpense(
  expenses: Expense[],
  queryText: string
): Expense | null {
  if (expenses.length === 0) return null;

  const sorted = [...expenses].sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return (b.created_at || '').localeCompare(a.created_at || '');
  });

  const cat = parseCategoryFromText(queryText);
  const keywordMatch = queryText
    .toLowerCase()
    .replace(
      /\b(less|reduce|deduct|subtract|minus|edit|change|update|delete|remove|my|last|latest|recent|from|by|to|of|for|expense|transaction|rupees|rs|inr)\b/gi,
      ' '
    )
    .replace(/\d+(?:\.\d+)?/g, ' ')
    .trim();

  if (keywordMatch.length >= 2) {
    const byKeyword = sorted.find(
      (e) =>
        e.description.toLowerCase().includes(keywordMatch) ||
        (e.notes || '').toLowerCase().includes(keywordMatch)
    );
    if (byKeyword) return byKeyword;
  }

  if (cat) {
    const byCategory = sorted.find((e) => e.category === cat);
    if (byCategory) return byCategory;
  }

  return sorted[0];
}

async function fetchUserFinancialContext(userId: string, profile: Profile | null) {
  const currentMonthKey = getCurrentMonthKey();
  const [expRes, incRes, catRes, monthlyRes] = await Promise.all([
    expenseService.getExpenses(userId),
    incomeService.getIncomes(userId),
    budgetService.getCategoryBudgetsForMonth(userId, currentMonthKey),
    budgetService.getMonthlyBudgets(userId),
  ]);

  if (expRes.error) {
    throw new Error(`Unable to read your expenses from database: ${expRes.error.message}`);
  }
  if (incRes.error) {
    throw new Error(`Unable to read your incomes from database: ${incRes.error.message}`);
  }

  const expenses = expRes.data || [];
  const incomes = incRes.data || [];
  const categoryBudgets = catRes.data || [];
  const monthlyBudgets = monthlyRes.data || [];

  const activeMonthRow = monthlyBudgets.find((m) => m.month_key === currentMonthKey);
  const monthlyBudget = Number(activeMonthRow?.total_budget ?? profile?.monthly_budget ?? 6000);
  const currency = profile?.currency || 'INR';

  const snapshot = computeFinancialSnapshot({
    expenses,
    incomes,
    categoryBudgets,
    monthlyBudget,
    currency,
  });

  return {
    expenses,
    incomes,
    categoryBudgets,
    monthlyBudget,
    currency,
    currentMonthKey,
    snapshot,
  };
}

interface VerifiedDbState {
  expenses: Expense[];
  incomes: Income[];
  categoryBudgets: { category: ExpenseCategory; limit_amount: number }[];
  monthlyBudget: number;
  currency: string;
  currentMonthKey: string;
  snapshot: FinancialAnalysisSnapshot;
}

async function executeSafeAction(
  action: JarvisActionName,
  args: Record<string, unknown>,
  ctx: JarvisExecutionContext,
  dbState: VerifiedDbState
): Promise<JarvisTurnResult> {
  const { currency } = dbState;

  switch (action) {
    case 'stop_speaking': {
      ctx.onStopSpeaking();
      return {
        reply: 'Voice output stopped.',
        source: 'action',
        actionExecuted: 'stop_speaking',
        suppressSpeech: true,
      };
    }

    case 'minimize_assistant': {
      ctx.onMinimize();
      return {
        reply: 'Minimized assistant panel. Click the JARVIS orb anytime to reopen.',
        source: 'action',
        actionExecuted: 'minimize_assistant',
      };
    }

    case 'change_theme': {
      const mode = args.mode === 'light' ? 'light' : 'dark';
      ctx.setTheme(mode);
      return {
        reply: `Interface switched to ${mode} mode.`,
        source: 'action',
        actionExecuted: `change_theme:${mode}`,
      };
    }

    case 'change_hero_theme': {
      const heroId = String(args.heroTheme || 'default') as SuperheroTheme;
      const validHero: SuperheroTheme = heroId in SUPERHERO_THEMES ? heroId : 'default';
      if (ctx.setHeroTheme) {
        ctx.setHeroTheme(validHero);
        return {
          reply: `Activated ${SUPERHERO_THEMES[validHero].name} theme across PocketPilot.`,
          source: 'action',
          actionExecuted: `change_hero_theme:${validHero}`,
        };
      }
      return {
        reply: 'Theme switching is unavailable in this view.',
        source: 'rule-based',
      };
    }

    case 'navigate_to_dashboard': {
      ctx.navigate('/dashboard');
      return {
        reply: `Opened your Dashboard. Current monthly spending is ${formatCurrency(dbState.snapshot.totalSpentThisMonth, currency)} with ${formatCurrency(dbState.snapshot.remainingBudget, currency)} remaining in your budget.`,
        source: 'action',
        actionExecuted: 'navigate_to_dashboard',
      };
    }

    case 'navigate_to_transactions': {
      ctx.navigate('/expenses');
      return {
        reply: `Opened Transactions showing ${dbState.expenses.length} logged expenses and ${dbState.incomes.length} income entries.`,
        source: 'action',
        actionExecuted: 'navigate_to_transactions',
      };
    }

    case 'navigate_to_analytics': {
      ctx.navigate('/analytics');
      const topCat = dbState.snapshot.highestCategory;
      return {
        reply: topCat
          ? `Opened Analytics. Your top spending category this month is ${topCat.category} at ${formatCurrency(topCat.amount, currency)} (${topCat.sharePercent}%).`
          : 'Opened Analytics workspace.',
        source: 'action',
        actionExecuted: 'navigate_to_analytics',
      };
    }

    case 'navigate_to_budget': {
      ctx.navigate('/budget');
      return {
        reply: `Opened Budget Planner for ${formatMonthKeyLabel(dbState.currentMonthKey)}. Monthly cap is ${formatCurrency(dbState.monthlyBudget, currency)} (${dbState.snapshot.budgetUsedPercent}% used).`,
        source: 'action',
        actionExecuted: 'navigate_to_budget',
      };
    }

    case 'navigate_to_reports':
    case 'generate_report': {
      ctx.navigate('/reports');
      return {
        reply: `Opened Financial Reports. This month's verified net cashflow is ${formatCurrency(dbState.snapshot.savingsThisMonth, currency)} (${formatCurrency(dbState.snapshot.incomeThisMonth, currency)} income minus ${formatCurrency(dbState.snapshot.totalSpentThisMonth, currency)} expenses). You can export PDF or CSV directly here.`,
        explanation: 'Calculated from current month verified incomes minus current month verified expenses.',
        source: 'action',
        actionExecuted: action,
      };
    }

    case 'navigate_to_splits': {
      ctx.navigate('/splits');
      return {
        reply: 'Opened Friends & Splits to manage roommate shared expenses and settlements.',
        source: 'action',
        actionExecuted: 'navigate_to_splits',
      };
    }

    case 'navigate_to_chat': {
      ctx.navigate('/chat');
      return {
        reply: 'Opened the full-screen AI Financial Assistant page.',
        source: 'action',
        actionExecuted: 'navigate_to_chat',
      };
    }

    case 'navigate_to_settings': {
      ctx.navigate('/settings');
      return {
        reply: 'Opened Account & Settings.',
        source: 'action',
        actionExecuted: 'navigate_to_settings',
      };
    }

    case 'navigate_to_download': {
      ctx.navigate('/download');
      return {
        reply: 'Opened Deploy & Export for standalone HTML download and Vercel deployment setup.',
        source: 'action',
        actionExecuted: 'navigate_to_download',
      };
    }

    case 'open_add_expense_modal': {
      if (ctx.onOpenAddExpenseModal) {
        ctx.onOpenAddExpenseModal();
        return {
          reply: 'Opened the Log New Expense dialog.',
          source: 'action',
          actionExecuted: 'open_add_expense_modal',
        };
      }
      return {
        reply: 'Expense modal trigger is unavailable here.',
        source: 'rule-based',
      };
    }

    case 'open_add_income_modal': {
      if (ctx.onOpenAddIncomeModal) {
        ctx.onOpenAddIncomeModal();
        return {
          reply: 'Opened the Log New Income dialog.',
          source: 'action',
          actionExecuted: 'open_add_income_modal',
        };
      }
      return {
        reply: 'Income modal trigger is unavailable here.',
        source: 'rule-based',
      };
    }

    case 'export_transactions_csv': {
      const rows = [
        ...dbState.expenses.map((e) => [
          'Expense',
          e.date,
          e.description,
          e.category,
          e.payment_method,
          -Math.abs(Number(e.amount)),
          e.notes || '',
        ]),
        ...dbState.incomes.map((i) => [
          'Income',
          i.date,
          i.description,
          i.source,
          i.payment_method,
          Number(i.amount),
          i.notes || '',
        ]),
      ].sort((a, b) => String(b[1]).localeCompare(String(a[1])));

      if (rows.length === 0) {
        return {
          reply: 'No transactions are logged yet to export.',
          source: 'rule-based',
        };
      }

      downloadCsvFile(
        `PocketPilot_Transactions_${toLocalDateString()}.csv`,
        ['Type', 'Date', 'Description', 'Category/Source', 'Payment Method', 'Amount', 'Notes'],
        rows
      );
      return {
        reply: `Exported ${rows.length} verified transactions to CSV.`,
        source: 'action',
        actionExecuted: 'export_transactions_csv',
      };
    }

    case 'export_pdf_report': {
      const summary = computeAnalyticsSummary({
        expenses: dbState.expenses,
        incomes: dbState.incomes,
        categoryBudgets: dbState.categoryBudgets.map((c) => ({
          user_id: ctx.userId,
          category: c.category,
          limit_amount: c.limit_amount,
        })),
        filters: {
          datePreset: 'current_month',
          category: 'All',
        },
      });

      const txRows = [
        ...summary.filteredIncomes.map((i) => ({
          date: i.date,
          type: 'Income',
          title: i.description,
          category: i.source,
          amount: `+${formatCurrency(Number(i.amount), currency)}`,
        })),
        ...summary.filteredExpenses.map((e) => ({
          date: e.date,
          type: 'Expense',
          title: e.description,
          category: e.category,
          amount: `-${formatCurrency(Number(e.amount), currency)}`,
        })),
      ].sort((a, b) => b.date.localeCompare(a.date));

      downloadFinancialPdfReport({
        filename: `PocketPilot_Monthly_Report_${toLocalDateString()}.pdf`,
        title: 'PocketPilot Financial Statement & Report',
        periodLabel: summary.periodLabel,
        categoryFilterLabel: 'All',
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

      return {
        reply: `Downloaded your monthly PDF financial report covering ${txRows.length} transactions.`,
        source: 'action',
        actionExecuted: 'export_pdf_report',
      };
    }

    case 'list_friends_splits': {
      try {
        const [friends, splits] = await Promise.all([
          friendService.getFriends(ctx.userId),
          friendService.getSplitExpenses(ctx.userId),
        ]);

        let owedToYou = 0;
        let youOwe = 0;
        splits.forEach((s) => {
          s.members.forEach((m) => {
            if (m.is_settled) return;
            if (s.paid_by === 'you' && m.friend_id !== 'you') {
              owedToYou += Number(m.share_amount || 0);
            } else if (s.paid_by !== 'you' && m.friend_id === 'you') {
              youOwe += Number(m.share_amount || 0);
            }
          });
        });

        return {
          reply: `You have ${friends.length} friend${friends.length === 1 ? '' : 's'} and ${splits.length} split expense${splits.length === 1 ? '' : 's'}. Others owe you ${formatCurrency(owedToYou, currency)} and you owe ${formatCurrency(youOwe, currency)}.`,
          source: 'action',
          actionExecuted: 'list_friends_splits',
        };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Unable to fetch friends ledger';
        return {
          reply: `Could not read Friends & Splits: ${msg}`,
          source: 'rule-based',
        };
      }
    }

    case 'add_friend': {
      const name = String(args.name || '').trim();
      if (!name || name.length < 2 || name.length > 60) {
        return {
          reply: 'Please specify the friend name to add, for example: "Add friend Rahul".',
          source: 'rule-based',
        };
      }
      const upi = typeof args.upi_id === 'string' && args.upi_id.includes('@') ? args.upi_id.trim() : undefined;
      try {
        await friendService.addFriend({
          user_id: ctx.userId,
          name,
          upi_id: upi,
          avatar_color: '#06b6d4',
        });
        ctx.onDataMutated();
        return {
          reply: `Added ${name}${upi ? ` (${upi})` : ''} to your Friends & Splits list.`,
          source: 'action',
          actionExecuted: 'add_friend',
        };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Unable to add friend';
        return {
          reply: `Failed to add friend to database: ${msg}`,
          source: 'rule-based',
        };
      }
    }

    case 'search_transactions': {
      const q = typeof args.query === 'string' ? args.query.trim() : '';
      const dateFilter = typeof args.dateFilter === 'string' ? args.dateFilter : '';
      const category =
        typeof args.category === 'string' && CATEGORIES.includes(args.category as ExpenseCategory)
          ? args.category
          : '';

      const params = new URLSearchParams();
      if (q) params.set('q', q);
      if (dateFilter) params.set('date', dateFilter);
      if (category) params.set('category', category);

      const queryStr = params.toString();
      ctx.navigate(queryStr ? `/expenses?${queryStr}` : '/expenses');

      const now = new Date();
      const weekAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);
      const weekAgoStr = toLocalDateString(weekAgo);

      const matches = dbState.expenses.filter((e) => {
        if (category && e.category !== category) return false;
        if (dateFilter === 'last_7_days' && e.date < weekAgoStr) return false;
        if (dateFilter === 'this_month') {
          const d = parseLocalDate(e.date);
          if (d.getMonth() !== now.getMonth() || d.getFullYear() !== now.getFullYear()) return false;
        }
        if (q) {
          const ql = q.toLowerCase();
          return (
            e.description.toLowerCase().includes(ql) ||
            e.category.toLowerCase().includes(ql) ||
            (e.notes || '').toLowerCase().includes(ql)
          );
        }
        return true;
      });

      const matchSum = matches.reduce((s, e) => s + Number(e.amount), 0);
      const filterDesc = [
        dateFilter === 'last_7_days' ? 'from the last 7 days' : '',
        category ? `in ${category}` : '',
        q ? `matching "${q}"` : '',
      ]
        .filter(Boolean)
        .join(' ');

      return {
        reply:
          matches.length > 0
            ? `Filtered Transactions ${filterDesc || ''}. Found ${matches.length} expense${matches.length === 1 ? '' : 's'} totaling ${formatCurrency(matchSum, currency)}.`
            : `Filtered Transactions ${filterDesc || ''}, and found 0 matching expenses in your records.`,
        source: 'action',
        actionExecuted: 'search_transactions',
      };
    }

    case 'add_expense': {
      const amount = Number(args.amount);
      if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_MONETARY_AMOUNT) {
        return {
          reply: 'Please specify a valid positive expense amount before I record it.',
          source: 'rule-based',
          pendingClarification: {
            kind: 'missing_expense_amount',
            category: CATEGORIES.includes(args.category as ExpenseCategory)
              ? (args.category as ExpenseCategory)
              : 'Other',
            description: typeof args.description === 'string' ? args.description : undefined,
            originalInput: '',
          },
        };
      }

      const category: ExpenseCategory = CATEGORIES.includes(args.category as ExpenseCategory)
        ? (args.category as ExpenseCategory)
        : 'Other';
      const payment_method: PaymentMethod =
        args.payment_method === 'Cash' || args.payment_method === 'Card' ? args.payment_method : 'UPI';
      const date =
        typeof args.date === 'string' && isValidDateString(args.date)
          ? args.date
          : toLocalDateString(new Date());
      const description =
        typeof args.description === 'string' && args.description.trim().length >= 2
          ? args.description.trim().slice(0, 80)
          : `${category} expense`;

      const { data, error } = await expenseService.addExpense({
        user_id: ctx.userId,
        amount,
        description,
        category,
        payment_method,
        date,
      });

      if (error || !data) {
        return {
          reply: `Failed to save expense to the database: ${error?.message || 'Unknown error'}. No transaction was recorded.`,
          source: 'rule-based',
        };
      }

      ctx.onDataMutated();
      const updatedMonthlySpend = dbState.snapshot.totalSpentThisMonth + amount;

      return {
        reply: `Recorded ${formatCurrency(amount, currency)} for ${description} under ${category} (${payment_method}, ${formatDate(date)}). Your verified monthly spending is now ${formatCurrency(updatedMonthlySpend, currency)}.`,
        explanation: 'Verified by database insert and refreshed against active month expenses.',
        source: 'action',
        actionExecuted: 'add_expense',
      };
    }

    case 'reduce_expense': {
      const targetQuery = typeof args.query === 'string' ? args.query : '';
      const target = findMatchingExpense(dbState.expenses, targetQuery);

      if (!target) {
        return {
          reply: 'Your expense ledger is empty, so there is no expense to deduct from.',
          source: 'rule-based',
        };
      }

      const currentAmount = Number(target.amount);
      const deductAmount = Number(args.amount);

      if (!Number.isFinite(deductAmount) || deductAmount <= 0) {
        return {
          reply: `How much should I subtract from "${target.description}" (${formatCurrency(currentAmount, currency)})? Or say "delete last transaction" to remove it.`,
          source: 'rule-based',
          pendingClarification: {
            kind: 'missing_less_amount',
            category: target.category,
            description: target.description,
            originalInput: targetQuery,
          },
        };
      }

      // If deducting removes the entire expense (>= currentAmount), require explicit confirmation
      if (deductAmount >= currentAmount) {
        const dateStr = formatDate(target.date);
        return {
          reply: `Confirmation required: Deducting ${formatCurrency(deductAmount, currency)} from "${target.description}" (${formatCurrency(currentAmount, currency)}) will remove the entire expense entry. Click Confirm Delete or say "confirm".`,
          source: 'action',
          pendingConfirmation: {
            id: `confirm-${Date.now()}`,
            action: 'delete_last_transaction',
            title: 'Delete Expense Entry',
            description: `"${target.description}" — ${formatCurrency(currentAmount, currency)} (${dateStr})`,
            targetId: target.id,
            targetKind: 'expense',
            targetLabel: target.description,
            targetAmount: currentAmount,
            targetDate: target.date,
          },
        };
      }

      const newAmount = Math.round((currentAmount - deductAmount) * 100) / 100;
      const { data, error } = await expenseService.updateExpense(
        target.id,
        { amount: newAmount },
        ctx.userId
      );

      if (error || !data) {
        return {
          reply: `Failed to update expense in the database: ${error?.message || 'Unknown error'}.`,
          source: 'rule-based',
        };
      }

      ctx.onDataMutated();
      return {
        reply: `Reduced "${target.description}" (${target.category}) by ${formatCurrency(deductAmount, currency)} — updated from ${formatCurrency(currentAmount, currency)} to ${formatCurrency(newAmount, currency)}.`,
        explanation: 'Updated record in database and refreshed dashboard totals.',
        source: 'action',
        actionExecuted: 'reduce_expense',
      };
    }

    case 'edit_last_expense': {
      const newAmount = Number(args.amount);
      const targetQuery = typeof args.query === 'string' ? args.query : '';
      const target = findMatchingExpense(dbState.expenses, targetQuery);

      if (!target) {
        return {
          reply: 'Your expense ledger is empty, so there is no expense to edit.',
          source: 'rule-based',
        };
      }

      if (!Number.isFinite(newAmount) || newAmount <= 0 || newAmount > MAX_MONETARY_AMOUNT) {
        return {
          reply: `What new amount should I set for "${target.description}" (currently ${formatCurrency(Number(target.amount), currency)})?`,
          source: 'rule-based',
        };
      }

      const oldAmount = Number(target.amount);
      const { data, error } = await expenseService.updateExpense(
        target.id,
        { amount: newAmount },
        ctx.userId
      );

      if (error || !data) {
        return {
          reply: `Failed to update expense: ${error?.message || 'Unknown error'}.`,
          source: 'rule-based',
        };
      }

      ctx.onDataMutated();
      return {
        reply: `Updated "${target.description}" from ${formatCurrency(oldAmount, currency)} to ${formatCurrency(newAmount, currency)}.`,
        source: 'action',
        actionExecuted: 'edit_last_expense',
      };
    }

    case 'add_income': {
      const amount = Number(args.amount);
      if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_MONETARY_AMOUNT) {
        return {
          reply: 'Please provide a positive income amount greater than zero.',
          source: 'rule-based',
        };
      }

      const source: IncomeSource = INCOME_SOURCES.includes(args.source as IncomeSource)
        ? (args.source as IncomeSource)
        : 'Other';
      const payment_method: PaymentMethod =
        args.payment_method === 'Cash' || args.payment_method === 'Card' ? args.payment_method : 'UPI';
      const date =
        typeof args.date === 'string' && isValidDateString(args.date)
          ? args.date
          : toLocalDateString(new Date());
      const description =
        typeof args.description === 'string' && args.description.trim().length >= 2
          ? args.description.trim().slice(0, 80)
          : `${source} income`;

      const { data, error } = await incomeService.addIncome({
        user_id: ctx.userId,
        amount,
        description,
        source,
        payment_method,
        date,
      });

      if (error || !data) {
        return {
          reply: `Unable to save income to the database: ${error?.message || 'Unknown error'}.`,
          source: 'rule-based',
        };
      }

      ctx.onDataMutated();
      return {
        reply: `Recorded ${formatCurrency(amount, currency)} income (${source}) on ${formatDate(date)}. Your monthly income total is now ${formatCurrency(dbState.snapshot.incomeThisMonth + amount, currency)}.`,
        source: 'action',
        actionExecuted: 'add_income',
      };
    }

    case 'set_budget': {
      const amount = Number(args.amount);
      if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_MONETARY_AMOUNT) {
        return {
          reply: 'Please provide a positive budget limit greater than zero.',
          source: 'rule-based',
          pendingClarification: {
            kind: 'missing_budget_amount',
            category: CATEGORIES.includes(args.category as ExpenseCategory)
              ? (args.category as ExpenseCategory)
              : undefined,
            originalInput: '',
          },
        };
      }

      const category =
        typeof args.category === 'string' && CATEGORIES.includes(args.category as ExpenseCategory)
          ? (args.category as ExpenseCategory)
          : null;

      if (category) {
        const { data, error } = await expenseService.setCategoryBudget(ctx.userId, category, amount);
        if (error || !data) {
          return {
            reply: `Failed to update your ${category} budget in the database: ${error?.message || 'Unknown error'}.`,
            source: 'rule-based',
          };
        }
        ctx.onDataMutated();
        const spentInCat =
          dbState.snapshot.categoryAnalysis.find((c) => c.category === category)?.thisMonth || 0;
        const pct = Math.round((spentInCat / amount) * 100);
        return {
          reply: `Updated your ${formatMonthKeyLabel(dbState.currentMonthKey)} ${category} budget to ${formatCurrency(amount, currency)}. You have spent ${formatCurrency(spentInCat, currency)} (${pct}% of the new limit).`,
          source: 'action',
          actionExecuted: `set_budget:${category}`,
        };
      }

      const { data, error } = await budgetService.upsertMonthlyBudget(
        ctx.userId,
        dbState.currentMonthKey,
        amount
      );
      if (error || !data) {
        return {
          reply: `Failed to update your monthly budget in the database: ${error?.message || 'Unknown error'}.`,
          source: 'rule-based',
        };
      }
      if (ctx.updateProfileBudget) {
        await ctx.updateProfileBudget(amount);
      }
      ctx.onDataMutated();
      const rem = Math.max(0, amount - dbState.snapshot.totalSpentThisMonth);
      return {
        reply: `Set your ${formatMonthKeyLabel(dbState.currentMonthKey)} overall budget to ${formatCurrency(amount, currency)}. Remaining budget is ${formatCurrency(rem, currency)}.`,
        source: 'action',
        actionExecuted: 'set_budget:monthly',
      };
    }

    case 'delete_last_transaction': {
      type LatestCandidate =
        | { kind: 'expense'; row: Expense }
        | { kind: 'income'; row: Income };

      const candidates: LatestCandidate[] = [
        ...dbState.expenses.map((row) => ({ kind: 'expense' as const, row })),
        ...dbState.incomes.map((row) => ({ kind: 'income' as const, row })),
      ].sort((a, b) => {
        if (a.row.date !== b.row.date) return b.row.date.localeCompare(a.row.date);
        return (b.row.created_at || '').localeCompare(a.row.created_at || '');
      });

      const latest = candidates[0];
      if (!latest) {
        return {
          reply: 'Your transaction ledger is empty, so there is no transaction to delete.',
          source: 'rule-based',
        };
      }

      const amount = Number(latest.row.amount);
      const label = latest.row.description;
      const dateStr = formatDate(latest.row.date);

      return {
        reply: `Confirmation required: Are you sure you want to permanently delete your latest ${latest.kind} "${label}" (${formatCurrency(amount, currency)} on ${dateStr})? Click Confirm Delete or say "confirm".`,
        source: 'action',
        pendingConfirmation: {
          id: `confirm-${Date.now()}`,
          action: 'delete_last_transaction',
          title: `Delete ${latest.kind === 'expense' ? 'Expense' : 'Income'}`,
          description: `"${label}" — ${formatCurrency(amount, currency)} (${dateStr})`,
          targetId: latest.row.id,
          targetKind: latest.kind,
          targetLabel: label,
          targetAmount: amount,
          targetDate: latest.row.date,
        },
      };
    }

    case 'sign_out': {
      return {
        reply: 'Confirmation required: Do you want to sign out of PocketPilot now? Click Confirm or say "confirm".',
        source: 'action',
        pendingConfirmation: {
          id: `confirm-signout-${Date.now()}`,
          action: 'sign_out',
          title: 'Sign Out of PocketPilot',
          description: 'End active session and return to landing/auth screen',
          targetId: ctx.userId,
          targetKind: 'session',
          targetLabel: 'Active Session',
          targetAmount: 0,
          targetDate: toLocalDateString(),
        },
      };
    }
  }
}

export async function confirmJarvisPendingAction(
  confirmation: JarvisPendingConfirmation,
  ctx: JarvisExecutionContext
): Promise<JarvisTurnResult> {
  if (!ctx.userId) {
    return {
      reply: 'Authentication required before confirming sensitive operations.',
      source: 'rule-based',
      pendingConfirmation: null,
    };
  }

  if (confirmation.action === 'sign_out') {
    if (ctx.onSignOut) {
      await ctx.onSignOut();
      return {
        reply: 'Signed out cleanly.',
        source: 'action',
        actionExecuted: 'sign_out',
        pendingConfirmation: null,
        suppressSpeech: true,
      };
    }
    return {
      reply: 'Sign out handler is unavailable.',
      source: 'rule-based',
      pendingConfirmation: null,
    };
  }

  if (confirmation.targetKind === 'expense') {
    const { error } = await expenseService.deleteExpense(confirmation.targetId, ctx.userId);
    if (error) {
      return {
        reply: `Database deletion failed: ${error.message}. Your transaction was preserved.`,
        source: 'rule-based',
        pendingConfirmation: null,
      };
    }
  } else if (confirmation.targetKind === 'income') {
    const { error } = await incomeService.deleteIncome(confirmation.targetId, ctx.userId);
    if (error) {
      return {
        reply: `Database deletion failed: ${error.message}. Your record was preserved.`,
        source: 'rule-based',
        pendingConfirmation: null,
      };
    }
  }

  ctx.onDataMutated();
  return {
    reply: `Confirmed and deleted "${confirmation.targetLabel}" (${formatCurrency(confirmation.targetAmount, ctx.profile?.currency || 'INR')}) from your records.`,
    source: 'action',
    actionExecuted: 'delete_last_transaction',
    pendingConfirmation: null,
  };
}

function answerDeterministicFinancialQueries(
  cleanText: string,
  dbState: VerifiedDbState
): JarvisTurnResult | null {
  const q = cleanText.toLowerCase();
  const { expenses, incomes, snapshot, currency } = dbState;

  if (
    /\b(my balance|total balance|net balance|how much money|cashflow)\b/i.test(q) ||
    (q.includes('balance') && !q.includes('rebalance') && !q.includes('split'))
  ) {
    const totalIncome = incomes.reduce((s, i) => s + Number(i.amount), 0);
    const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount), 0);
    const netBalance = totalIncome - totalExpenses;
    return {
      reply: `Your overall verified net balance is ${formatCurrency(netBalance, currency)} (${formatCurrency(totalIncome, currency)} total income minus ${formatCurrency(totalExpenses, currency)} total expenses). This month you saved ${formatCurrency(snapshot.savingsThisMonth, currency)} with ${formatCurrency(snapshot.remainingBudget, currency)} left in your monthly budget.`,
      explanation: 'Computed from all verified income entries minus all verified expense entries.',
      source: 'rule-based',
    };
  }

  if (/\b(today'?s expenses|spent today|expenses today|spend today)\b/i.test(q)) {
    const todayStr = toLocalDateString(new Date());
    const todayItems = expenses.filter((e) => e.date === todayStr);
    const totalToday = todayItems.reduce((s, e) => s + Number(e.amount), 0);
    if (todayItems.length === 0) {
      return {
        reply: `You have 0 expenses recorded for today (${formatDate(todayStr)}). Your remaining monthly budget is ${formatCurrency(snapshot.remainingBudget, currency)}.`,
        source: 'rule-based',
      };
    }
    const summaryList = todayItems
      .slice(0, 4)
      .map((e) => `${e.description} (${formatCurrency(Number(e.amount), currency)})`)
      .join(', ');
    return {
      reply: `Today you have logged ${todayItems.length} expense${todayItems.length === 1 ? '' : 's'} totaling ${formatCurrency(totalToday, currency)}: ${summaryList}${todayItems.length > 4 ? ', and more' : ''}.`,
      explanation: `Filtered all database expenses matching today's local date (${todayStr}).`,
      source: 'rule-based',
    };
  }

  if (/\b(last five|last 5|recent transactions|latest transactions|recent expenses)\b/i.test(q)) {
    const combined = [
      ...expenses.map((e) => ({
        kind: 'Expense',
        description: e.description,
        amount: Number(e.amount),
        tag: e.category,
        date: e.date,
        created_at: e.created_at || '',
      })),
      ...incomes.map((i) => ({
        kind: 'Income',
        description: i.description,
        amount: Number(i.amount),
        tag: i.source,
        date: i.date,
        created_at: i.created_at || '',
      })),
    ]
      .sort((a, b) =>
        a.date !== b.date ? b.date.localeCompare(a.date) : b.created_at.localeCompare(a.created_at)
      )
      .slice(0, 5);

    if (combined.length === 0) {
      return {
        reply: 'You have no transactions logged yet.',
        source: 'rule-based',
      };
    }

    const lines = combined.map(
      (t, idx) =>
        `${idx + 1}. [${t.kind}] ${t.description} — ${formatCurrency(t.amount, currency)} (${t.tag}, ${formatDate(t.date)})`
    );
    return {
      reply: `Here are your last ${combined.length} verified transactions:\n${lines.join('\n')}`,
      source: 'rule-based',
    };
  }

  if (/\b(exceeding|exceeded|over budget|overspent|budget warning|categories over)\b/i.test(q)) {
    const alerts = computeBudgetThresholdAlerts({
      monthKey: dbState.currentMonthKey,
      monthlyBudget: dbState.monthlyBudget,
      categoryBudgets: dbState.categoryBudgets,
      expenses,
      currency,
    });

    const exceeded = snapshot.categoryAnalysis.filter((c) => c.limit > 0 && c.thisMonth > c.limit);
    const nearLimit = snapshot.categoryAnalysis.filter(
      (c) => c.limit > 0 && c.thisMonth <= c.limit && c.limitUsedPercent >= 80
    );

    if (exceeded.length === 0 && nearLimit.length === 0) {
      const configuredCount = snapshot.categoryAnalysis.filter((c) => c.limit > 0).length;
      return {
        reply:
          configuredCount > 0
            ? `Good news: none of your ${configuredCount} budgeted categories are currently exceeding their limits this month.`
            : 'No category budget limits are set for this month yet. Say "Set my monthly food budget to 3000 rupees" to configure one.',
        source: 'rule-based',
      };
    }

    const parts: string[] = [];
    if (exceeded.length > 0) {
      parts.push(
        `Exceeded budgets: ${exceeded
          .map(
            (c) =>
              `${c.category} (${formatCurrency(c.thisMonth, currency)} vs ${formatCurrency(c.limit, currency)} limit, ${c.limitUsedPercent}%)`
          )
          .join('; ')}.`
      );
    }
    if (nearLimit.length > 0) {
      parts.push(
        `Approaching cap (>=80%): ${nearLimit
          .map((c) => `${c.category} at ${c.limitUsedPercent}%`)
          .join(', ')}.`
      );
    }

    return {
      reply: parts.join(' '),
      explanation: `Evaluated ${alerts.length} budget threshold alerts across monthly and category limits.`,
      source: 'rule-based',
    };
  }

  if (/\b(compare.*budget|budget.*actual|planned.*actual|budget vs)\b/i.test(q)) {
    const activeCats = snapshot.categoryAnalysis.filter((c) => c.limit > 0 || c.thisMonth > 0);
    const breakdown = activeCats
      .slice(0, 5)
      .map(
        (c) =>
          `${c.category}: ${formatCurrency(c.thisMonth, currency)} actual vs ${c.limit > 0 ? formatCurrency(c.limit, currency) : 'no cap set'}`
      )
      .join(' | ');

    return {
      reply: `Planned monthly budget is ${formatCurrency(snapshot.monthlyBudget, currency)} against ${formatCurrency(snapshot.totalSpentThisMonth, currency)} actual spending (${snapshot.budgetUsedPercent}% used, ${formatCurrency(snapshot.remainingBudget, currency)} remaining). Category snapshot: ${breakdown || 'No spending logged yet'}.`,
      explanation: `Compared ${formatMonthKeyLabel(dbState.currentMonthKey)} planned limits against actual DB expenses.`,
      source: 'rule-based',
    };
  }

  if (/\b(monthly spending|spend this month|spent this month|this month'?s spending)\b/i.test(q)) {
    const top = snapshot.highestCategory;
    return {
      reply: `You have spent ${formatCurrency(snapshot.totalSpentThisMonth, currency)} in ${snapshot.thisMonthLabel} across ${snapshot.transactionCountThisMonth} transaction${snapshot.transactionCountThisMonth === 1 ? '' : 's'}.${top ? ` Your highest spending category is ${top.category} (${formatCurrency(top.amount, currency)}).` : ''}`,
      explanation: `Summed ${snapshot.transactionCountThisMonth} expenses for ${snapshot.thisMonthLabel}.`,
      source: 'rule-based',
    };
  }

  if (/\b(weekly spending|this week|weekly report|week spending)\b/i.test(q)) {
    return {
      reply: answerQuestionFromSnapshot('weekly spending insights', snapshot),
      explanation: 'Compared rolling last 7 days against the prior 7-day window in your expense database.',
      source: 'rule-based',
    };
  }

  if (/\b(financial summary|full summary|insights|unusual|savings tip|analyze)\b/i.test(q)) {
    const topCat = snapshot.highestCategory;
    const mom =
      snapshot.momDeltaPercent !== null
        ? `${Math.abs(snapshot.momDeltaPercent)}% ${snapshot.momDelta >= 0 ? 'higher' : 'lower'} than ${snapshot.lastMonthLabel}`
        : `compared to ${formatCurrency(snapshot.totalSpentLastMonth, currency)} last month`;
    const unusualNote =
      snapshot.unusualSpends.length > 0
        ? ` Alert: ${snapshot.unusualSpends[0].title} (${snapshot.unusualSpends[0].reason}).`
        : ' No unusual expense spikes detected.';
    const savingTip = snapshot.savingsSuggestions[0] || '';

    return {
      reply: `Financial Summary for ${snapshot.thisMonthLabel}: You spent ${formatCurrency(snapshot.totalSpentThisMonth, currency)} (${snapshot.budgetUsedPercent}% of your ${formatCurrency(snapshot.monthlyBudget, currency)} budget) and earned ${formatCurrency(snapshot.incomeThisMonth, currency)}, which is ${mom}.${topCat ? ` Highest category: ${topCat.category} (${formatCurrency(topCat.amount, currency)}, ${topCat.sharePercent}%).` : ''}${unusualNote} Tip: ${savingTip}`,
      explanation: `Calculated over ${snapshot.daysElapsed} elapsed days of ${snapshot.thisMonthLabel} using ${snapshot.transactionCountThisMonth} verified expenses and ${snapshot.unusualSpends.length} anomaly checks. Savings estimates are not guaranteed outcomes.`,
      source: 'rule-based',
    };
  }

  if (
    /\b(highest|most|top five|top 5|compare|last month|previous month|remaining|left in|daily spend|average daily)\b/i.test(
      q
    )
  ) {
    return {
      reply: answerQuestionFromSnapshot(cleanText, snapshot),
      explanation: `Computed directly from your ${snapshot.thisMonthLabel} and ${snapshot.lastMonthLabel} database records.`,
      source: 'rule-based',
    };
  }

  return null;
}

export async function processJarvisInput(
  rawInput: string,
  ctx: JarvisExecutionContext
): Promise<JarvisTurnResult> {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      reply: 'Please type or speak a command or financial question.',
      source: 'rule-based',
    };
  }

  if (!ctx.userId) {
    return {
      reply: 'Please sign in to your PocketPilot account so JARVIS can access your encrypted ledger.',
      source: 'rule-based',
    };
  }

  const cleanText = normalizeInput(trimmed);
  const lower = cleanText.toLowerCase();

  // Quick immediate controls that don't require DB roundtrip
  if (/^(stop speaking|be quiet|silence|mute yourself|stop talking|cancel speech)$/i.test(lower)) {
    ctx.onStopSpeaking();
    return {
      reply: 'Speech stopped.',
      source: 'action',
      actionExecuted: 'stop_speaking',
      suppressSpeech: true,
    };
  }

  if (/^(minimize|minimize assistant|hide assistant|collapse)$/i.test(lower)) {
    ctx.onMinimize();
    return {
      reply: 'Minimized assistant panel.',
      source: 'action',
      actionExecuted: 'minimize_assistant',
    };
  }

  // Handle pending confirmation first
  if (ctx.pendingConfirmation) {
    if (/^(yes|yeah|yep|confirm|delete|proceed|do it|ok|okay|sure)$/i.test(lower)) {
      return confirmJarvisPendingAction(ctx.pendingConfirmation, ctx);
    }
    if (/^(no|nope|cancel|abort|stop|don't|keep it|never mind)$/i.test(lower)) {
      return {
        reply: `Cancelled "${ctx.pendingConfirmation.title}". No changes were made.`,
        source: 'action',
        pendingConfirmation: null,
      };
    }
  }

  // Load verified DB state before any financial query or mutation
  let dbState: VerifiedDbState;
  try {
    dbState = await fetchUserFinancialContext(ctx.userId, ctx.profile);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Database connection error';
    return {
      reply: `I could not connect to your financial database right now (${msg}). Please check your connection and try again.`,
      source: 'rule-based',
    };
  }

  // Handle pending clarification follow-up
  if (ctx.pendingClarification) {
    const amount = parseAmountFromText(cleanText);
    const cat = parseCategoryFromText(cleanText);
    if (ctx.pendingClarification.kind === 'missing_expense_amount' && amount) {
      return executeSafeAction(
        'add_expense',
        {
          amount,
          category: cat || ctx.pendingClarification.category || 'Other',
          description: ctx.pendingClarification.description,
          payment_method: parsePaymentMethodFromText(cleanText),
          date: parseDateFromText(cleanText),
        },
        ctx,
        dbState
      );
    }
    if (ctx.pendingClarification.kind === 'missing_less_amount' && amount) {
      return executeSafeAction(
        'reduce_expense',
        {
          amount,
          query: ctx.pendingClarification.description || ctx.pendingClarification.originalInput,
        },
        ctx,
        dbState
      );
    }
    if (ctx.pendingClarification.kind === 'missing_budget_amount' && amount) {
      return executeSafeAction(
        'set_budget',
        {
          amount,
          category: cat || ctx.pendingClarification.category,
        },
        ctx,
        dbState
      );
    }
  }

  // 1. Theme & Superhero Palette Controls
  if (/\b(dark mode|dark theme|night mode)\b/i.test(lower)) {
    return executeSafeAction('change_theme', { mode: 'dark' }, ctx, dbState);
  }
  if (/\b(light mode|light theme|day mode)\b/i.test(lower)) {
    return executeSafeAction('change_theme', { mode: 'light' }, ctx, dbState);
  }
  if (/\b(iron\s*man|spider\s*-?\s*man|thor|hulk|doctor\s*doom|doom|navy|fintech|default)\s+theme\b/i.test(lower) || /\btheme\s+to\s+(iron\s*man|spider\s*-?\s*man|thor|hulk|doctor\s*doom|doom|default|navy)\b/i.test(lower)) {
    let heroTheme: SuperheroTheme = 'default';
    if (lower.includes('iron')) heroTheme = 'ironman';
    else if (lower.includes('spider')) heroTheme = 'spiderman';
    else if (lower.includes('thor')) heroTheme = 'thor';
    else if (lower.includes('hulk')) heroTheme = 'hulk';
    else if (lower.includes('doom')) heroTheme = 'doom';
    return executeSafeAction('change_hero_theme', { heroTheme }, ctx, dbState);
  }

  // 2. Sign Out (mandatory confirmation)
  if (/^(log\s*out|sign\s*out|logout|signout)\b/i.test(lower)) {
    return executeSafeAction('sign_out', {}, ctx, dbState);
  }

  // 3. Export CSV / PDF directly
  if (/\b(export|download)\b.*\b(csv|excel|spreadsheet)\b/i.test(lower)) {
    return executeSafeAction('export_transactions_csv', {}, ctx, dbState);
  }
  if (/\b(export|download)\b.*\b(pdf|monthly report|statement)\b/i.test(lower)) {
    return executeSafeAction('export_pdf_report', {}, ctx, dbState);
  }

  // 4. Open Add Expense / Add Income Modal directly
  if (/\bopen\b.*\b(add expense|new expense|expense form|expense modal)\b/i.test(lower)) {
    return executeSafeAction('open_add_expense_modal', {}, ctx, dbState);
  }
  if (/\bopen\b.*\b(add income|new income|income form|income modal)\b/i.test(lower)) {
    return executeSafeAction('open_add_income_modal', {}, ctx, dbState);
  }

  // 5. Delete last transaction (mandatory confirmation)
  if (
    /\b(delete|remove|undo|cancel)\b.*\b(last|latest|recent|previous)\b.*\b(transaction|expense|entry|income)\b/i.test(
      lower
    ) ||
    (/\b(delete|remove)\b.*\b(expense|transaction)\b/i.test(lower) && !/\ball\b/i.test(lower))
  ) {
    return executeSafeAction('delete_last_transaction', {}, ctx, dbState);
  }

  // 6. Less / Subtract / Deduct / Reduce Expense ("less 50 rupees from food", "reduce last expense by 100")
  if (
    /\b(less|reduce|deduct|subtract|minus|decrease|cut)\b/i.test(lower) &&
    !/\bbudget\b/i.test(lower) &&
    !/\bcompare\b/i.test(lower)
  ) {
    const amount = parseAmountFromText(cleanText);
    return executeSafeAction(
      'reduce_expense',
      {
        amount: amount || 0,
        query: cleanText,
      },
      ctx,
      dbState
    );
  }

  // 7. Edit / Update Last Expense Amount ("edit last expense to 300", "change last food expense to 150")
  if (/\b(edit|change|update|modify)\b.*\b(expense|transaction)\b/i.test(lower)) {
    const amount = parseAmountFromText(cleanText);
    return executeSafeAction(
      'edit_last_expense',
      {
        amount: amount || 0,
        query: cleanText,
      },
      ctx,
      dbState
    );
  }

  // 8. Budget update commands ("Set my monthly food budget to 3000 rupees", "Set monthly budget to 7500")
  if (/\b(set|update|change|reduce|increase)\b.*\bbudget\b/i.test(lower)) {
    const amount = parseAmountFromText(cleanText);
    const category = parseCategoryFromText(cleanText);
    if (!amount) {
      return {
        reply: category
          ? `What amount would you like to set for your monthly ${category} budget?`
          : 'What total monthly budget amount should I set?',
        source: 'rule-based',
        pendingClarification: {
          kind: 'missing_budget_amount',
          category: category || undefined,
          originalInput: cleanText,
        },
      };
    }
    return executeSafeAction(
      'set_budget',
      { amount, category: category || undefined },
      ctx,
      dbState
    );
  }

  // 9. Friends & Splits management
  if (/\b(add|new)\s+friend\b/i.test(lower)) {
    const upiMatch = cleanText.match(/([a-zA-Z0-9._-]+@[a-zA-Z0-9._-]+)/);
    const namePart = cleanText
      .replace(/^(?:add|new)\s+friend\s+/i, '')
      .replace(/(?:with\s+upi|upi)\s*[a-zA-Z0-9._-]+@[a-zA-Z0-9._-]+/i, '')
      .trim();
    return executeSafeAction(
      'add_friend',
      { name: namePart, upi_id: upiMatch?.[1] || '' },
      ctx,
      dbState
    );
  }
  if (
    !/^(open|go to|navigate to|launch|view)\b/i.test(lower) &&
    /\b(who owes me|split balance|friends split|split summary|show friends)\b/i.test(lower)
  ) {
    return executeSafeAction('list_friends_splits', {}, ctx, dbState);
  }

  // 10. Add income commands
  if (
    /\b(add|record|log|received|earned|got|plus|credit)\b.*\b(income|allowance|stipend|salary|freelance|scholarship|refund)\b/i.test(
      lower
    )
  ) {
    const amount = parseAmountFromText(cleanText);
    if (!amount) {
      return {
        reply: 'How much income would you like me to record?',
        source: 'rule-based',
      };
    }
    return executeSafeAction(
      'add_income',
      {
        amount,
        source: parseIncomeSourceFromText(cleanText),
        description: buildSmartDescription(cleanText, 'Other'),
        payment_method: parsePaymentMethodFromText(cleanText),
        date: parseDateFromText(cleanText),
      },
      ctx,
      dbState
    );
  }

  // 11. Add expense commands ("Add 200 rupees for food", "I spent two hundred on pizza", "Record 500 travel")
  if (/^(?:i\s+)?(?:add|record|log|spend|spent|paid|bought|put|enter|plus)\b/i.test(lower)) {
    const amount = parseAmountFromText(cleanText);
    const category = parseCategoryFromText(cleanText);
    if (!amount) {
      return {
        reply: category
          ? `Sure — how much did you spend on ${category}?`
          : 'Please include the expense amount and category, for example: "Add 200 rupees for food".',
        source: 'rule-based',
        pendingClarification: {
          kind: 'missing_expense_amount',
          category: category || 'Other',
          description: buildSmartDescription(cleanText, category || 'Other'),
          originalInput: cleanText,
        },
      };
    }

    const resolvedCategory = category || 'Other';
    return executeSafeAction(
      'add_expense',
      {
        amount,
        category: resolvedCategory,
        description: buildSmartDescription(cleanText, resolvedCategory),
        payment_method: parsePaymentMethodFromText(cleanText),
        date: parseDateFromText(cleanText),
      },
      ctx,
      dbState
    );
  }

  // 12. Search transactions
  if (/^(search|find|filter|lookup|look up)\b/i.test(lower) || /\bsearch expenses\b/i.test(lower)) {
    const dateFilter = /\b(last week|past week|7 days|this week)\b/i.test(lower)
      ? 'last_7_days'
      : /\bthis month\b/i.test(lower)
      ? 'this_month'
      : /\bthis year\b/i.test(lower)
      ? 'this_year'
      : '';
    const category = parseCategoryFromText(cleanText);
    const cleanedQuery = cleanText
      .replace(
        /^(search|find|filter|look up|lookup)\s*(for\s*)?(my\s*)?(expenses|transactions)?\s*(from\s*)?/i,
        ''
      )
      .replace(/\b(from\s+)?(last week|past week|this week|this month|this year|last 7 days)\b/gi, '')
      .trim();

    return executeSafeAction(
      'search_transactions',
      {
        query: category && cleanedQuery.toLowerCase() === category.toLowerCase() ? '' : cleanedQuery,
        category: category || '',
        dateFilter,
      },
      ctx,
      dbState
    );
  }

  // 13. Full Website Navigation Commands (All Pages)
  if (/^(open|go to|navigate to|launch|view|show)\b/i.test(lower)) {
    if (lower.includes('dashboard') || lower.includes('home')) {
      return executeSafeAction('navigate_to_dashboard', {}, ctx, dbState);
    }
    if (lower.includes('analytic') || lower.includes('chart')) {
      return executeSafeAction('navigate_to_analytics', {}, ctx, dbState);
    }
    if (lower.includes('budget')) {
      return executeSafeAction('navigate_to_budget', {}, ctx, dbState);
    }
    if (lower.includes('friend') || lower.includes('split')) {
      return executeSafeAction('navigate_to_splits', {}, ctx, dbState);
    }
    if (lower.includes('ai chat') || lower.includes('assistant page') || lower.includes('chat page')) {
      return executeSafeAction('navigate_to_chat', {}, ctx, dbState);
    }
    if (lower.includes('download') || lower.includes('deploy') || lower.includes('vercel')) {
      return executeSafeAction('navigate_to_download', {}, ctx, dbState);
    }
    if (lower.includes('transaction') || lower.includes('expense list') || lower.includes('history') || lower === 'open expenses' || lower === 'show expenses') {
      return executeSafeAction('navigate_to_transactions', {}, ctx, dbState);
    }
    if (lower.includes('report') || lower.includes('statement')) {
      return executeSafeAction('generate_report', {}, ctx, dbState);
    }
    if (lower.includes('setting') || lower.includes('profile')) {
      return executeSafeAction('navigate_to_settings', {}, ctx, dbState);
    }
  }

  if (/\b(generate|open|download|create)\b.*\b(report|statement|pdf)\b/i.test(lower) && !lower.includes('summary')) {
    return executeSafeAction('generate_report', {}, ctx, dbState);
  }

  // 14. Deterministic verified financial answers & insights
  const deterministicResult = answerDeterministicFinancialQueries(cleanText, dbState);
  if (deterministicResult) {
    return deterministicResult;
  }

  // 15. Secure Supabase Edge Function for open-ended natural conversation & intent classification
  if (isSupabaseConfigured()) {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (session) {
        const { data, error } = await supabase.functions.invoke('gemini-ai', {
          body: {
            action: 'jarvis-intent',
            payload: {
              message: cleanText,
              history: ctx.history.slice(-6).map((m) => ({
                role: m.role,
                content: m.content,
              })),
            },
          },
        });

        if (!error && data?.result) {
          try {
            let rawJson = String(data.result).trim();
            if (rawJson.startsWith('```')) {
              rawJson = rawJson.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
            }
            const parsed = JSON.parse(rawJson) as {
              reply?: string;
              intent?: string;
              args?: Record<string, unknown>;
              explanation?: string;
            };

            const WHITELISTED_INTENTS: JarvisActionName[] = [
              'navigate_to_dashboard',
              'navigate_to_transactions',
              'navigate_to_analytics',
              'navigate_to_budget',
              'navigate_to_reports',
              'navigate_to_splits',
              'navigate_to_chat',
              'navigate_to_settings',
              'navigate_to_download',
              'open_add_expense_modal',
              'open_add_income_modal',
              'add_expense',
              'add_income',
              'reduce_expense',
              'edit_last_expense',
              'search_transactions',
              'set_budget',
              'delete_last_transaction',
              'generate_report',
              'export_transactions_csv',
              'export_pdf_report',
              'add_friend',
              'list_friends_splits',
              'change_theme',
              'change_hero_theme',
              'sign_out',
              'minimize_assistant',
              'stop_speaking',
            ];

            if (
              parsed.intent &&
              WHITELISTED_INTENTS.includes(parsed.intent as JarvisActionName)
            ) {
              return executeSafeAction(
                parsed.intent as JarvisActionName,
                parsed.args || {},
                ctx,
                dbState
              );
            }

            if (parsed.reply) {
              return {
                reply: String(parsed.reply).trim(),
                explanation: parsed.explanation ? String(parsed.explanation) : undefined,
                source: 'gemini',
              };
            }
          } catch {
            return {
              reply: String(data.result).trim(),
              source: 'gemini',
            };
          }
        }
      }
    } catch {
      // Fall back gracefully
    }
  }

  // 16. Conversational Rule-Based Fallback
  if (lower.length < 3) {
    return {
      reply:
        'Could you clarify what you need? Try "Add 200 rupees for food", "Less 50 from last expense", "Open friends split", or "Export CSV".',
      source: 'rule-based',
    };
  }

  return {
    reply: answerQuestionFromSnapshot(cleanText, dbState.snapshot),
    explanation:
      'Generated using PocketPilot deterministic financial intelligence from your verified ledger records.',
    source: 'rule-based',
  };
}
