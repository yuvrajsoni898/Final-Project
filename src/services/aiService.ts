import { supabase, isSupabaseConfigured } from '../lib/supabase';
import type { Expense, ExpenseCategory, PaymentMethod } from '../types';
import { CATEGORIES } from '../types';
import { getCurrencySymbol, parseLocalDate, toLocalDateString } from '../utils/formatters';
import {
  answerQuestionFromSnapshot,
  FinancialAnalysisSnapshot,
} from './aiFinancialEngine';

export interface ParsedExpense {
  amount: number;
  description: string;
  category: ExpenseCategory;
  date: string;
  payment_method: PaymentMethod;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  source?: 'gemini' | 'rule-based';
}

export interface WeeklyInsights {
  pattern: string;
  warning: string;
  savingTip: string;
  generatedAt: string;
}

function extractJsonFromText(raw: string): Record<string, unknown> {
  let cleaned = raw.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  }
  return JSON.parse(cleaned) as Record<string, unknown>;
}

function parseExpenseFallback(text: string): ParsedExpense {
  const lower = text.toLowerCase();

  let amount = 0;
  const amountMatch = lower.match(
    /(?:(?:rs\.?|inr|₹|bucks)\s*(\d+(?:\.\d+)?))|(?:(?:spent|paid|for|gave)\s*(\d+(?:\.\d+)?))|(\d+(?:\.\d+)?)\s*(?:rs|rupees|bucks|inr)?/
  );
  if (amountMatch) {
    const rawVal = amountMatch[1] || amountMatch[2] || amountMatch[3];
    amount = parseFloat(rawVal) || 0;
  }

  const today = new Date();
  const dateObj = new Date();
  if (lower.includes('day before yesterday')) {
    dateObj.setDate(today.getDate() - 2);
  } else if (lower.includes('yesterday')) {
    dateObj.setDate(today.getDate() - 1);
  }
  const date = toLocalDateString(dateObj);

  let payment_method: PaymentMethod = 'UPI';
  if (lower.includes('cash') || lower.includes('atm')) {
    payment_method = 'Cash';
  } else if (lower.includes('card') || lower.includes('credit') || lower.includes('debit')) {
    payment_method = 'Card';
  }

  let category: ExpenseCategory = 'Other';
  let description = text.trim();

  if (
    /\b(pizza|burger|mess|canteen|chai|tea|coffee|maggi|lunch|dinner|breakfast|swiggy|zomato|thali|biryani|shawarma|snack|roll)\b/i.test(
      lower
    )
  ) {
    category = 'Food';
    description = description.replace(/^(spent|paid)\s+/i, '');
  } else if (
    /\b(auto|uber|ola|cab|rapido|metro|bus|train|petrol|diesel|rickshaw|fare|ticket)\b/i.test(
      lower
    )
  ) {
    category = 'Travel';
  } else if (
    /\b(xerox|photocopy|printout|print|book|pen|notebook|stationery|exam|course|notes)\b/i.test(
      lower
    )
  ) {
    category = 'Study';
  } else if (
    /\b(movie|cinema|netflix|spotify|prime|game|gaming|fest|party|club|concert)\b/i.test(
      lower
    )
  ) {
    category = 'Entertainment';
  } else if (
    /\b(shoe|shoes|cloth|clothes|shirt|pant|tshirt|amazon|flipkart|myntra|soap|shampoo|toothbrush)\b/i.test(
      lower
    )
  ) {
    category = 'Shopping';
  } else if (
    /\b(recharge|wifi|broadband|electricity|bill|rent|maintenance|jio|airtel)\b/i.test(lower)
  ) {
    category = 'Bills';
  } else if (
    /\b(medicine|meds|doctor|clinic|pharmacy|protein|gym|fever|tablet|syrup)\b/i.test(lower)
  ) {
    category = 'Health';
  }

  description = description
    .replace(/(?:yesterday|today|last night|tomorrow)/gi, '')
    .replace(/(?:using|via|through|by)\s*(?:upi|cash|card)/gi, '')
    .replace(/(?:rs\.?|inr|₹|rupees|bucks)\s*\d+(?:\.\d+)?/gi, '')
    .replace(/\b\d+(?:\.\d+)?\b/gi, '')
    .trim();

  if (!description || description.length < 2) {
    description = `${category} expense`;
  } else {
    description = description.charAt(0).toUpperCase() + description.slice(1);
  }

  return {
    amount: amount || 50,
    description,
    category,
    date,
    payment_method,
  };
}

export const aiService = {
  /**
   * FEATURE 1: Smart Add
   */
  async parseSmartAdd(naturalText: string): Promise<ParsedExpense> {
    if (!isSupabaseConfigured()) {
      return parseExpenseFallback(naturalText);
    }

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        return parseExpenseFallback(naturalText);
      }

      const { data, error } = await supabase.functions.invoke('gemini-ai', {
        body: {
          action: 'smart-add',
          payload: {
            text: naturalText,
            currentDate: toLocalDateString(new Date()),
          },
        },
      });

      if (error || !data?.result) {
        return parseExpenseFallback(naturalText);
      }

      const parsed = extractJsonFromText(String(data.result));
      const validCategory = CATEGORIES.includes(parsed.category as ExpenseCategory)
        ? (parsed.category as ExpenseCategory)
        : 'Other';
      const validPayment = ['UPI', 'Cash', 'Card'].includes(String(parsed.payment_method))
        ? (parsed.payment_method as PaymentMethod)
        : 'UPI';

      return {
        amount: parseFloat(String(parsed.amount)) || 0,
        description: String(parsed.description || 'Expense').trim(),
        category: validCategory,
        date: String(parsed.date || toLocalDateString(new Date())),
        payment_method: validPayment,
      };
    } catch {
      return parseExpenseFallback(naturalText);
    }
  },

  /**
   * FEATURE 2: AI Chat Assistant
   * Calls secure Supabase Edge Function (which fetches ONLY the authenticated user's
   * RLS-protected records server-side) when a live Supabase session is active,
   * and falls back cleanly to the deterministic rule-based financial engine otherwise.
   */
  async sendChatMessage(
    message: string,
    history: ChatMessage[],
    snapshot: FinancialAnalysisSnapshot
  ): Promise<{ reply: string; source: 'gemini' | 'rule-based' }> {
    if (!isSupabaseConfigured()) {
      return {
        reply: answerQuestionFromSnapshot(message, snapshot),
        source: 'rule-based',
      };
    }

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        return {
          reply: answerQuestionFromSnapshot(message, snapshot),
          source: 'rule-based',
        };
      }

      const { data, error } = await supabase.functions.invoke('gemini-ai', {
        body: {
          action: 'chat',
          payload: {
            message,
            history: history.slice(-6).map((h) => ({ role: h.role, content: h.content })),
          },
        },
      });

      if (!error && data?.result) {
        return {
          reply: String(data.result).trim(),
          source: 'gemini',
        };
      }

      return {
        reply: answerQuestionFromSnapshot(message, snapshot),
        source: 'rule-based',
      };
    } catch {
      return {
        reply: answerQuestionFromSnapshot(message, snapshot),
        source: 'rule-based',
      };
    }
  },

  /**
   * FEATURE 3: Weekly AI Insights with 24-Hour Cache (User-scoped)
   */
  async getWeeklyInsights(
    userId: string,
    expenses: Expense[],
    monthlyBudget: number,
    currency = 'INR',
    forceRefresh = false
  ): Promise<WeeklyInsights> {
    const cacheKey = `pocketpilot_weekly_insights_${userId || 'guest'}`;

    if (!forceRefresh) {
      try {
        const cachedRaw = localStorage.getItem(cacheKey);
        if (cachedRaw) {
          const cached = JSON.parse(cachedRaw) as WeeklyInsights;
          const cacheAgeMs = Date.now() - new Date(cached.generatedAt).getTime();
          if (cacheAgeMs < 24 * 60 * 60 * 1000 && cached.pattern && cached.warning) {
            return cached;
          }
        }
      } catch {
        // ignore invalid cache
      }
    }

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setHours(0, 0, 0, 0);
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const recentExpenses = expenses.filter((e) => parseLocalDate(e.date) >= thirtyDaysAgo);
    const categoryTotals: Record<string, number> = {};
    let totalSpent30d = 0;

    recentExpenses.forEach((e) => {
      const amt = Number(e.amount);
      totalSpent30d += amt;
      categoryTotals[e.category] = (categoryTotals[e.category] || 0) + amt;
    });

    if (isSupabaseConfigured()) {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (session) {
          const { data, error } = await supabase.functions.invoke('gemini-ai', {
            body: {
              action: 'weekly-insights',
              payload: {},
            },
          });

          if (!error && data?.result) {
            const parsed = extractJsonFromText(String(data.result));
            const insights: WeeklyInsights = {
              pattern: String(
                parsed.pattern || 'Consistent spending observed across daily expenses.'
              ),
              warning: String(
                parsed.warning || 'Monitor frequent micro-transactions toward month end.'
              ),
              savingTip: String(
                parsed.savingTip || 'Review your highest category to trim recurring non-essentials.'
              ),
              generatedAt: new Date().toISOString(),
            };

            localStorage.setItem(cacheKey, JSON.stringify(insights));
            return insights;
          }
        }
      } catch {
        // fall through to deterministic generator
      }
    }

    const fallback = generateInsightsFallback(
      totalSpent30d,
      monthlyBudget,
      categoryTotals,
      currency
    );
    localStorage.setItem(cacheKey, JSON.stringify(fallback));
    return fallback;
  },
};

function generateInsightsFallback(
  totalSpent: number,
  monthlyBudget: number,
  categories: Record<string, number>,
  currency = 'INR'
): WeeklyInsights {
  const sym = getCurrencySymbol(currency);

  let topCat = 'None';
  let topAmt = 0;
  for (const [cat, amt] of Object.entries(categories)) {
    if (amt > topAmt) {
      topAmt = amt;
      topCat = cat;
    }
  }

  const topCatRatio =
    totalSpent > 0 && topAmt > 0 ? Math.round((topAmt / totalSpent) * 100) : 0;
  const burnPercent = monthlyBudget > 0 ? Math.round((totalSpent / monthlyBudget) * 100) : 0;

  return {
    pattern:
      topAmt > 0
        ? `${topCat} is your largest expense category over the past 30 days at ${sym}${topAmt.toLocaleString()} (${topCatRatio}% of spend).`
        : 'No expenses recorded in the past 30 days yet.',
    warning:
      burnPercent > 75
        ? `30-day spending equals ${burnPercent}% of your monthly budget. Pause discretionary transactions to protect month-end reserves.`
        : `30-day average is ${sym}${Math.round(totalSpent / 30).toLocaleString()}/day against your ${sym}${monthlyBudget.toLocaleString()} monthly target.`,
    savingTip:
      topAmt > 0
        ? `Reducing ${topCat} spend by 15% would save ${sym}${Math.round(topAmt * 0.15).toLocaleString()} over the next cycle.`
        : 'Log daily transactions to unlock personalized savings suggestions.',
    generatedAt: new Date().toISOString(),
  };
}
