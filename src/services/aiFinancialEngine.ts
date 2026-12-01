import type { Expense, Income, CategoryBudget, ExpenseCategory } from '../types';
import { CATEGORIES } from '../types';
import {
  formatCurrency,
  formatDate,
  getDaysElapsedInMonthSafe,
  getDaysLeftInMonth,
  parseLocalDate,
  toLocalDateString,
} from '../utils/formatters';

export interface CategoryAnalysisItem {
  category: ExpenseCategory;
  thisMonth: number;
  lastMonth: number;
  sharePercent: number;
  limit: number;
  limitUsedPercent: number;
  momDelta: number;
  momDeltaPercent: number | null;
}

export interface UnusualSpendAlert {
  id: string;
  title: string;
  reason: string;
  amount: number;
  date: string;
  category: string;
  severity: 'high' | 'medium';
}

export interface FinancialAnalysisSnapshot {
  currency: string;
  monthlyBudget: number;
  thisMonthLabel: string;
  lastMonthLabel: string;
  daysElapsed: number;
  daysLeftInMonth: number;
  // Monthly totals
  totalSpentThisMonth: number;
  totalSpentLastMonth: number;
  transactionCountThisMonth: number;
  transactionCountLastMonth: number;
  momDelta: number;
  momDeltaPercent: number | null;
  // Income & savings
  incomeThisMonth: number;
  savingsThisMonth: number;
  savingsRatePercent: number;
  // Budget & daily pacing
  remainingBudget: number;
  isOverBudget: boolean;
  overBudgetBy: number;
  budgetUsedPercent: number;
  averageDailySpending: number;
  safeDailySpend: number;
  projectedMonthEndSpend: number;
  // Weekly
  spentLast7Days: number;
  spentPrev7Days: number;
  weeklyDeltaPercent: number | null;
  topWeeklyCategory: string;
  // Category & Top 5
  highestCategory: { category: string; amount: number; sharePercent: number } | null;
  categoryAnalysis: CategoryAnalysisItem[];
  topFiveExpenses: Array<{
    id: string;
    description: string;
    amount: number;
    category: ExpenseCategory;
    date: string;
    payment_method: string;
  }>;
  // Alerts & recommendations
  unusualSpends: UnusualSpendAlert[];
  budgetRecommendations: string[];
  savingsSuggestions: string[];
}

export function computeFinancialSnapshot(params: {
  expenses: Expense[];
  incomes: Income[];
  categoryBudgets: CategoryBudget[];
  monthlyBudget: number;
  currency?: string;
}): FinancialAnalysisSnapshot {
  const { expenses, incomes, categoryBudgets, monthlyBudget, currency = 'INR' } = params;
  const now = new Date();
  const currM = now.getMonth();
  const currY = now.getFullYear();
  const prevMonthDate = new Date(currY, currM - 1, 1);
  const prevM = prevMonthDate.getMonth();
  const prevY = prevMonthDate.getFullYear();

  const thisMonthLabel = now.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  const lastMonthLabel = prevMonthDate.toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });

  const daysElapsed = getDaysElapsedInMonthSafe();
  const daysLeftInMonth = getDaysLeftInMonth();
  const totalDaysInMonth = new Date(currY, currM + 1, 0).getDate();

  const thisMonthExpenses = expenses.filter((e) => {
    const d = parseLocalDate(e.date);
    return d.getMonth() === currM && d.getFullYear() === currY;
  });

  const lastMonthExpenses = expenses.filter((e) => {
    const d = parseLocalDate(e.date);
    return d.getMonth() === prevM && d.getFullYear() === prevY;
  });

  const thisMonthIncomes = incomes.filter((i) => {
    const d = parseLocalDate(i.date);
    return d.getMonth() === currM && d.getFullYear() === currY;
  });

  const totalSpentThisMonth = thisMonthExpenses.reduce((s, e) => s + Number(e.amount), 0);
  const totalSpentLastMonth = lastMonthExpenses.reduce((s, e) => s + Number(e.amount), 0);
  const incomeThisMonth = thisMonthIncomes.reduce((s, i) => s + Number(i.amount), 0);
  const savingsThisMonth = incomeThisMonth - totalSpentThisMonth;
  const savingsRatePercent =
    incomeThisMonth > 0 ? Math.round((savingsThisMonth / incomeThisMonth) * 100) : 0;

  const momDelta = totalSpentThisMonth - totalSpentLastMonth;
  const momDeltaPercent =
    totalSpentLastMonth > 0 ? Math.round((momDelta / totalSpentLastMonth) * 100) : null;

  const remainingBudget = Math.max(0, monthlyBudget - totalSpentThisMonth);
  const isOverBudget = monthlyBudget > 0 && totalSpentThisMonth > monthlyBudget;
  const overBudgetBy = Math.max(0, totalSpentThisMonth - monthlyBudget);
  const budgetUsedPercent =
    monthlyBudget > 0 ? Math.round((totalSpentThisMonth / monthlyBudget) * 100) : 0;

  const averageDailySpending = Math.round(totalSpentThisMonth / Math.max(1, daysElapsed));
  const safeDailySpend = Math.floor(remainingBudget / Math.max(1, daysLeftInMonth));
  const projectedMonthEndSpend = Math.round(
    (totalSpentThisMonth / Math.max(1, daysElapsed)) * totalDaysInMonth
  );

  // Weekly calculation (last 7 days vs prior 7 days)
  const sevenDaysAgoStr = toLocalDateString(
    new Date(currY, currM, now.getDate() - 6)
  );
  const fourteenDaysAgoStr = toLocalDateString(
    new Date(currY, currM, now.getDate() - 13)
  );
  const last7DaysExpenses = expenses.filter((e) => e.date >= sevenDaysAgoStr);
  const prev7DaysExpenses = expenses.filter(
    (e) => e.date >= fourteenDaysAgoStr && e.date < sevenDaysAgoStr
  );

  const spentLast7Days = last7DaysExpenses.reduce((s, e) => s + Number(e.amount), 0);
  const spentPrev7Days = prev7DaysExpenses.reduce((s, e) => s + Number(e.amount), 0);
  const weeklyDeltaPercent =
    spentPrev7Days > 0
      ? Math.round(((spentLast7Days - spentPrev7Days) / spentPrev7Days) * 100)
      : null;

  const weeklyCatTotals: Record<string, number> = {};
  last7DaysExpenses.forEach((e) => {
    weeklyCatTotals[e.category] = (weeklyCatTotals[e.category] || 0) + Number(e.amount);
  });
  let topWeeklyCategory = 'None';
  let topWeeklyAmt = 0;
  for (const [cat, amt] of Object.entries(weeklyCatTotals)) {
    if (amt > topWeeklyAmt) {
      topWeeklyAmt = amt;
      topWeeklyCategory = cat;
    }
  }

  // Category analysis
  const thisMonthCatMap: Record<string, number> = {};
  thisMonthExpenses.forEach((e) => {
    thisMonthCatMap[e.category] = (thisMonthCatMap[e.category] || 0) + Number(e.amount);
  });

  const lastMonthCatMap: Record<string, number> = {};
  lastMonthExpenses.forEach((e) => {
    lastMonthCatMap[e.category] = (lastMonthCatMap[e.category] || 0) + Number(e.amount);
  });

  const categoryAnalysis: CategoryAnalysisItem[] = CATEGORIES.map((cat) => {
    const thisAmt = thisMonthCatMap[cat] || 0;
    const lastAmt = lastMonthCatMap[cat] || 0;
    const budgetRow = categoryBudgets.find((b) => b.category === cat);
    const limit = budgetRow ? Number(budgetRow.limit_amount) : 0;
    const delta = thisAmt - lastAmt;
    return {
      category: cat,
      thisMonth: thisAmt,
      lastMonth: lastAmt,
      sharePercent:
        totalSpentThisMonth > 0 ? Math.round((thisAmt / totalSpentThisMonth) * 100) : 0,
      limit,
      limitUsedPercent: limit > 0 ? Math.round((thisAmt / limit) * 100) : 0,
      momDelta: delta,
      momDeltaPercent: lastAmt > 0 ? Math.round((delta / lastAmt) * 100) : null,
    };
  }).sort((a, b) => b.thisMonth - a.thisMonth);

  const topCatItem = categoryAnalysis[0];
  const highestCategory =
    topCatItem && topCatItem.thisMonth > 0
      ? {
          category: topCatItem.category,
          amount: topCatItem.thisMonth,
          sharePercent: topCatItem.sharePercent,
        }
      : null;

  // Top 5 expenses this month
  const topFiveExpenses = [...thisMonthExpenses]
    .sort((a, b) => Number(b.amount) - Number(a.amount))
    .slice(0, 5)
    .map((e) => ({
      id: e.id,
      description: e.description,
      amount: Number(e.amount),
      category: e.category,
      date: e.date,
      payment_method: e.payment_method,
    }));

  // Unusual spending detection
  const unusualSpends: UnusualSpendAlert[] = [];
  const avgTxAmount =
    thisMonthExpenses.length > 0 ? totalSpentThisMonth / thisMonthExpenses.length : 0;

  thisMonthExpenses.forEach((e) => {
    const amt = Number(e.amount);
    const isLargeSpike =
      thisMonthExpenses.length >= 3 && avgTxAmount > 0 && amt >= avgTxAmount * 2.2;
    const isHighBudgetShare = monthlyBudget > 0 && amt >= monthlyBudget * 0.25;

    if (isLargeSpike || isHighBudgetShare) {
      unusualSpends.push({
        id: `tx-${e.id}`,
        title: e.description,
        reason: isHighBudgetShare
          ? `Single transaction consumed ${Math.round((amt / monthlyBudget) * 100)}% of your monthly budget.`
          : `More than 2.2x your average transaction (${formatCurrency(Math.round(avgTxAmount), currency)}).`,
        amount: amt,
        date: e.date,
        category: e.category,
        severity: isHighBudgetShare ? 'high' : 'medium',
      });
    }
  });

  // Also flag categories exceeding limit
  categoryAnalysis.forEach((c) => {
    if (c.limit > 0 && c.thisMonth > c.limit) {
      unusualSpends.push({
        id: `cat-${c.category}`,
        title: `${c.category} category overspend`,
        reason: `Exceeded ${formatCurrency(c.limit, currency)} limit by ${formatCurrency(c.thisMonth - c.limit, currency)} (${c.limitUsedPercent}% used).`,
        amount: c.thisMonth,
        date: toLocalDateString(now),
        category: c.category,
        severity: 'high',
      });
    }
  });

  // Budget recommendations grounded in real numbers
  const budgetRecommendations: string[] = [];
  if (isOverBudget) {
    budgetRecommendations.push(
      `Your spending (${formatCurrency(totalSpentThisMonth, currency)}) exceeded your ${formatCurrency(monthlyBudget, currency)} budget by ${formatCurrency(overBudgetBy, currency)}. Freeze discretionary spends until next cycle.`
    );
  } else if (projectedMonthEndSpend > monthlyBudget && monthlyBudget > 0) {
    budgetRecommendations.push(
      `At ${formatCurrency(averageDailySpending, currency)}/day, you are projected to finish the month at ${formatCurrency(projectedMonthEndSpend, currency)}. Cap daily spending at ${formatCurrency(safeDailySpend, currency)}/day to stay within ${formatCurrency(monthlyBudget, currency)}.`
    );
  } else {
    budgetRecommendations.push(
      `Your pacing is healthy at ${formatCurrency(averageDailySpending, currency)}/day with ${formatCurrency(remainingBudget, currency)} remaining (${formatCurrency(safeDailySpend, currency)}/day safe limit).`
    );
  }

  const exceededCategories = categoryAnalysis.filter((c) => c.limit > 0 && c.thisMonth > c.limit);
  if (exceededCategories.length > 0) {
    const names = exceededCategories.map((c) => c.category).join(', ');
    budgetRecommendations.push(
      `Rebalance category limits in Budget Planner for: ${names}, which exceeded their monthly caps.`
    );
  } else if (highestCategory) {
    budgetRecommendations.push(
      `${highestCategory.category} accounts for ${highestCategory.sharePercent}% (${formatCurrency(highestCategory.amount, currency)}) of your monthly spending—set a strict weekly sub-cap here.`
    );
  }

  // Savings suggestions grounded in real numbers
  const savingsSuggestions: string[] = [];
  if (highestCategory && highestCategory.amount > 0) {
    const tenPctSave = Math.round(highestCategory.amount * 0.15);
    savingsSuggestions.push(
      `Trimming ${highestCategory.category} spending by 15% would immediately save ${formatCurrency(tenPctSave, currency)} this month.`
    );
  }
  const upiSmallSpends = thisMonthExpenses.filter(
    (e) => e.payment_method === 'UPI' && Number(e.amount) <= 100
  );
  if (upiSmallSpends.length >= 3) {
    const smallTotal = upiSmallSpends.reduce((s, e) => s + Number(e.amount), 0);
    savingsSuggestions.push(
      `You logged ${upiSmallSpends.length} UPI micro-spends (under ${formatCurrency(100, currency)}) totaling ${formatCurrency(smallTotal, currency)}. Batching or capping daily impulse UPI scans can recover ~${formatCurrency(Math.round(smallTotal * 0.3), currency)}/month.`
    );
  }
  if (incomeThisMonth > 0 && savingsThisMonth > 0) {
    savingsSuggestions.push(
      `Transfer ${formatCurrency(Math.round(savingsThisMonth * 0.5), currency)} of your current ${formatCurrency(savingsThisMonth, currency)} monthly surplus into a dedicated emergency reserve.`
    );
  } else if (incomeThisMonth === 0) {
    savingsSuggestions.push(
      `Record your monthly allowance or stipend via "Quick Add Income" so your net savings rate can be tracked automatically.`
    );
  }

  return {
    currency,
    monthlyBudget,
    thisMonthLabel,
    lastMonthLabel,
    daysElapsed,
    daysLeftInMonth,
    totalSpentThisMonth,
    totalSpentLastMonth,
    transactionCountThisMonth: thisMonthExpenses.length,
    transactionCountLastMonth: lastMonthExpenses.length,
    momDelta,
    momDeltaPercent,
    incomeThisMonth,
    savingsThisMonth,
    savingsRatePercent,
    remainingBudget,
    isOverBudget,
    overBudgetBy,
    budgetUsedPercent,
    averageDailySpending,
    safeDailySpend,
    projectedMonthEndSpend,
    spentLast7Days,
    spentPrev7Days,
    weeklyDeltaPercent,
    topWeeklyCategory,
    highestCategory,
    categoryAnalysis,
    topFiveExpenses,
    unusualSpends: unusualSpends.slice(0, 5),
    budgetRecommendations,
    savingsSuggestions,
  };
}

/**
 * Rule-based grounded response generator used when AI Edge Function is unavailable
 * or in local/sandbox mode. Never invents figures—uses exact snapshot metrics only.
 */
export function answerQuestionFromSnapshot(
  question: string,
  snap: FinancialAnalysisSnapshot
): string {
  const q = question.toLowerCase();
  const c = snap.currency;

  // 1. Top five expenses
  if (q.includes('top five') || q.includes('top 5') || q.includes('biggest expense')) {
    if (snap.topFiveExpenses.length === 0) {
      return `You have no recorded expenses for ${snap.thisMonthLabel} yet.`;
    }
    const lines = snap.topFiveExpenses.map(
      (e, idx) =>
        `${idx + 1}. ${e.description} — ${formatCurrency(e.amount, c)} (${e.category}, ${formatDate(e.date)})`
    );
    return `Here are your top ${snap.topFiveExpenses.length} expenses in ${snap.thisMonthLabel}:\n${lines.join('\n')}`;
  }

  // 2. Compare this month with previous month
  if (
    q.includes('compare') ||
    q.includes('previous month') ||
    q.includes('last month') ||
    q.includes('month over month')
  ) {
    if (snap.totalSpentLastMonth === 0 && snap.totalSpentThisMonth === 0) {
      return `No expenses are recorded in either ${snap.thisMonthLabel} or ${snap.lastMonthLabel}.`;
    }
    const direction =
      snap.momDelta > 0 ? 'more' : snap.momDelta < 0 ? 'less' : 'the same';
    const pctText =
      snap.momDeltaPercent !== null ? ` (${Math.abs(snap.momDeltaPercent)}% ${snap.momDelta >= 0 ? 'increase' : 'decrease'})` : '';
    return `In ${snap.thisMonthLabel}, you spent ${formatCurrency(snap.totalSpentThisMonth, c)} across ${snap.transactionCountThisMonth} transactions, compared to ${formatCurrency(snap.totalSpentLastMonth, c)} across ${snap.transactionCountLastMonth} transactions in ${snap.lastMonthLabel}. You have spent ${formatCurrency(Math.abs(snap.momDelta), c)} ${direction} so far${pctText}.`;
  }

  // 3. Highest expense category
  if (
    q.includes('highest') ||
    q.includes('biggest category') ||
    q.includes('most on') ||
    q.includes('top category')
  ) {
    if (!snap.highestCategory) {
      return `No expenses are recorded yet for ${snap.thisMonthLabel}, so there is no highest spending category.`;
    }
    const second = snap.categoryAnalysis[1];
    const runnerUp =
      second && second.thisMonth > 0
        ? ` Followed by ${second.category} at ${formatCurrency(second.thisMonth, c)} (${second.sharePercent}%).`
        : '';
    return `Your highest expense category in ${snap.thisMonthLabel} is ${snap.highestCategory.category} with ${formatCurrency(snap.highestCategory.amount, c)} (${snap.highestCategory.sharePercent}% of your monthly spending).${runnerUp}`;
  }

  // 4. Average daily spending
  if (q.includes('average daily') || q.includes('daily spend') || q.includes('per day')) {
    return `Your average daily spending in ${snap.thisMonthLabel} is ${formatCurrency(snap.averageDailySpending, c)}/day (based on ${formatCurrency(snap.totalSpentThisMonth, c)} spent over ${snap.daysElapsed} elapsed days). Your safe daily limit for the remaining ${snap.daysLeftInMonth} days is ${formatCurrency(snap.safeDailySpend, c)}/day.`;
  }

  // 5. Budget remaining
  if (q.includes('remaining') || q.includes('budget left') || q.includes('how much budget')) {
    if (snap.isOverBudget) {
      return `You have exceeded your ${formatCurrency(snap.monthlyBudget, c)} budget for ${snap.thisMonthLabel} by ${formatCurrency(snap.overBudgetBy, c)} (total spent: ${formatCurrency(snap.totalSpentThisMonth, c)}). Remaining budget is ${formatCurrency(0, c)}.`;
    }
    return `You have ${formatCurrency(snap.remainingBudget, c)} remaining out of your ${formatCurrency(snap.monthlyBudget, c)} budget for ${snap.thisMonthLabel} (${snap.budgetUsedPercent}% used), leaving ${formatCurrency(snap.safeDailySpend, c)}/day for the next ${snap.daysLeftInMonth} days.`;
  }

  // 6. How much spent this month (or category-specific spend)
  const matchedCategory = CATEGORIES.find((cat) => q.includes(cat.toLowerCase()));
  if (matchedCategory) {
    const catItem = snap.categoryAnalysis.find((item) => item.category === matchedCategory);
    const amt = catItem?.thisMonth || 0;
    const pct = catItem?.sharePercent || 0;
    const limitNote =
      catItem && catItem.limit > 0
        ? ` Your ${matchedCategory} budget limit is ${formatCurrency(catItem.limit, c)} (${catItem.limitUsedPercent}% used).`
        : '';
    return `You spent ${formatCurrency(amt, c)} on ${matchedCategory} in ${snap.thisMonthLabel} (${pct}% of monthly expenses).${limitNote}`;
  }

  if (
    q.includes('this month') ||
    q.includes('total spend') ||
    q.includes('spent') ||
    q.includes('summary')
  ) {
    return `In ${snap.thisMonthLabel}, you have spent ${formatCurrency(snap.totalSpentThisMonth, c)} across ${snap.transactionCountThisMonth} transactions against a ${formatCurrency(snap.monthlyBudget, c)} budget (${snap.budgetUsedPercent}% used). Average daily spend is ${formatCurrency(snap.averageDailySpending, c)}/day, and remaining budget is ${formatCurrency(snap.remainingBudget, c)}.`;
  }

  // 7. Weekly insights
  if (q.includes('week') || q.includes('7 day')) {
    const trendNote =
      snap.weeklyDeltaPercent !== null
        ? ` (${snap.weeklyDeltaPercent >= 0 ? '+' : ''}${snap.weeklyDeltaPercent}% vs the prior 7 days)`
        : '';
    return `Over the last 7 days, you spent ${formatCurrency(snap.spentLast7Days, c)}${trendNote}. Your top spending category this week is ${snap.topWeeklyCategory}.`;
  }

  // 8. Unusual spending
  if (q.includes('unusual') || q.includes('anomal') || q.includes('alert') || q.includes('spike')) {
    if (snap.unusualSpends.length === 0) {
      return `No unusual spending spikes or category overages were detected in ${snap.thisMonthLabel}.`;
    }
    const items = snap.unusualSpends
      .map((u) => `• ${u.title} (${formatCurrency(u.amount, c)}): ${u.reason}`)
      .join('\n');
    return `Here are the unusual spending alerts detected in your records:\n${items}`;
  }

  // 9. Affordability check
  const affordMatch = q.match(/(?:afford|buy|purchase)\s*(?:a|an|for)?\s*[₹$€£]?\s*(\d+(?:,\d+)*(?:\.\d+)?)/);
  if (affordMatch || q.includes('afford')) {
    const purchaseAmt = affordMatch
      ? parseFloat(affordMatch[1].replace(/,/g, ''))
      : 0;
    if (purchaseAmt <= 0) {
      return `You currently have ${formatCurrency(snap.remainingBudget, c)} remaining in your monthly budget (${formatCurrency(snap.safeDailySpend, c)}/day safe limit). Include a specific amount (e.g. "Can I afford ₹1,500?") to calculate the exact impact.`;
    }
    const afterPurchase = snap.remainingBudget - purchaseAmt;
    if (afterPurchase < 0) {
      return `That ${formatCurrency(purchaseAmt, c)} purchase exceeds your remaining budget (${formatCurrency(snap.remainingBudget, c)}) by ${formatCurrency(Math.abs(afterPurchase), c)}. Holding off protects your essential month-end expenses.`;
    }
    const newSafeDaily = Math.floor(afterPurchase / Math.max(1, snap.daysLeftInMonth));
    return `You have ${formatCurrency(snap.remainingBudget, c)} remaining. After spending ${formatCurrency(purchaseAmt, c)}, you would have ${formatCurrency(afterPurchase, c)} left (${formatCurrency(newSafeDaily, c)}/day for the remaining ${snap.daysLeftInMonth} days).`;
  }

  // 10. Savings & budget recommendations
  if (q.includes('save') || q.includes('saving') || q.includes('recommend') || q.includes('cut')) {
    const combined = [...snap.budgetRecommendations, ...snap.savingsSuggestions].slice(0, 3);
    return combined.join('\n• ').replace(/^/, '• ');
  }

  // Default concise overview grounded strictly in real figures
  return `In ${snap.thisMonthLabel}: Total spent is ${formatCurrency(snap.totalSpentThisMonth, c)} (${snap.transactionCountThisMonth} expenses), budget remaining is ${formatCurrency(snap.remainingBudget, c)} of ${formatCurrency(snap.monthlyBudget, c)}, average daily spend is ${formatCurrency(snap.averageDailySpending, c)}/day, and your top category is ${snap.highestCategory ? `${snap.highestCategory.category} (${formatCurrency(snap.highestCategory.amount, c)})` : 'None yet'}.`;
}
