import type { Expense, Income, CategoryBudget, ExpenseCategory } from '../types';
import { CATEGORIES, CATEGORY_DETAILS } from '../types';
import { parseLocalDate, toLocalDateString } from '../utils/formatters';

export type AnalyticsDatePreset =
  | 'current_week'
  | 'current_month'
  | 'previous_month'
  | 'current_year'
  | 'custom';

export interface AnalyticsFilters {
  datePreset: AnalyticsDatePreset;
  category: 'All' | ExpenseCategory;
  customStartDate?: string;
  customEndDate?: string;
}

export interface AnalyticsSummary {
  periodLabel: string;
  startDateStr: string;
  endDateStr: string;
  daySpan: number;
  filteredExpenses: Expense[];
  filteredIncomes: Income[];
  totalExpenses: number;
  totalIncome: number;
  netSavings: number;
  savingsRatePercent: number;
  averageDailyExpenditure: number;
  highestSpendingDay: { date: string; amount: number; count: number } | null;
  lowestSpendingDay: { date: string; amount: number; count: number } | null;
  // Weekly, Monthly, Yearly totals (respecting category filter)
  currentWeekTotal: number;
  previousWeekTotal: number;
  currentMonthTotal: number;
  previousMonthTotal: number;
  currentYearTotal: number;
  monthOverMonthDelta: number;
  monthOverMonthPercent: number | null;
  // Chart & breakdown series (reactive to filters)
  timelineSeries: Array<{
    label: string;
    expenses: number;
    income: number;
    savings: number;
  }>;
  categoryBreakdown: Array<{
    category: ExpenseCategory;
    amount: number;
    count: number;
    sharePercent: number;
    budgetLimit: number;
    color: string;
  }>;
  topFiveCategories: Array<{
    category: ExpenseCategory;
    amount: number;
    count: number;
    sharePercent: number;
    color: string;
  }>;
  monthlyComparisonByCategory: Array<{
    category: ExpenseCategory;
    currentPeriod: number;
    previousMonth: number;
  }>;
  yearlyMonthlySeries: Array<{
    month: string;
    expenses: number;
    income: number;
    savings: number;
  }>;
}

export function resolveDateBounds(filters: AnalyticsFilters): {
  startDateStr: string;
  endDateStr: string;
  periodLabel: string;
  daySpan: number;
} {
  const now = new Date();
  const todayStr = toLocalDateString(now);

  if (filters.datePreset === 'current_week') {
    // Monday-start current week up to today
    const dayOfWeek = now.getDay(); // 0=Sun..6=Sat
    const diffToMon = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - diffToMon);
    const startStr = toLocalDateString(monday);
    const span = Math.max(1, diffToMon + 1);
    return {
      startDateStr: startStr,
      endDateStr: todayStr,
      periodLabel: `Current Week (${startStr} to ${todayStr})`,
      daySpan: span,
    };
  }

  if (filters.datePreset === 'previous_month') {
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const end = new Date(now.getFullYear(), now.getMonth(), 0);
    return {
      startDateStr: toLocalDateString(start),
      endDateStr: toLocalDateString(end),
      periodLabel: start.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
      daySpan: end.getDate(),
    };
  }

  if (filters.datePreset === 'current_year') {
    const start = new Date(now.getFullYear(), 0, 1);
    const startStr = toLocalDateString(start);
    const diffDays =
      Math.floor(
        (new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() -
          start.getTime()) /
          86400000
      ) + 1;
    return {
      startDateStr: startStr,
      endDateStr: todayStr,
      periodLabel: `Year ${now.getFullYear()}`,
      daySpan: Math.max(1, diffDays),
    };
  }

  if (filters.datePreset === 'custom') {
    const s = filters.customStartDate || toLocalDateString(new Date(now.getFullYear(), now.getMonth(), 1));
    const e = filters.customEndDate || todayStr;
    const sDate = parseLocalDate(s);
    const eDate = parseLocalDate(e);
    const rawDiff =
      !isNaN(sDate.getTime()) && !isNaN(eDate.getTime())
        ? Math.floor((eDate.getTime() - sDate.getTime()) / 86400000) + 1
        : 1;
    return {
      startDateStr: s,
      endDateStr: e,
      periodLabel: `${s} to ${e}`,
      daySpan: Math.max(1, rawDiff),
    };
  }

  // Default: current_month
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  return {
    startDateStr: toLocalDateString(start),
    endDateStr: todayStr,
    periodLabel: now.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
    daySpan: Math.max(1, now.getDate()),
  };
}

export function computeAnalyticsSummary(params: {
  expenses: Expense[];
  incomes: Income[];
  categoryBudgets: CategoryBudget[];
  filters: AnalyticsFilters;
}): AnalyticsSummary {
  const { expenses, incomes, categoryBudgets, filters } = params;
  const now = new Date();
  const { startDateStr, endDateStr, periodLabel, daySpan } = resolveDateBounds(filters);

  const categoryMatch = (e: Expense) =>
    filters.category === 'All' || e.category === filters.category;

  const filteredExpenses = expenses.filter(
    (e) => categoryMatch(e) && e.date >= startDateStr && e.date <= endDateStr
  );

  const filteredIncomes = incomes.filter(
    (i) => i.date >= startDateStr && i.date <= endDateStr
  );

  const totalExpenses = filteredExpenses.reduce((s, e) => s + Number(e.amount), 0);
  const totalIncome = filteredIncomes.reduce((s, i) => s + Number(i.amount), 0);
  const netSavings = totalIncome - totalExpenses;
  const savingsRatePercent =
    totalIncome > 0 ? Math.round((netSavings / totalIncome) * 100) : 0;

  const averageDailyExpenditure = Math.round(totalExpenses / Math.max(1, daySpan));

  // Highest and lowest spending days (across days with logged spending in filtered period)
  const dayMap: Record<string, { amount: number; count: number }> = {};
  filteredExpenses.forEach((e) => {
    if (!dayMap[e.date]) dayMap[e.date] = { amount: 0, count: 0 };
    dayMap[e.date].amount += Number(e.amount);
    dayMap[e.date].count += 1;
  });

  const dayEntries = Object.entries(dayMap).map(([date, stats]) => ({
    date,
    amount: stats.amount,
    count: stats.count,
  }));

  const sortedDays = [...dayEntries].sort((a, b) => b.amount - a.amount);
  const highestSpendingDay = sortedDays.length > 0 ? sortedDays[0] : null;
  const lowestSpendingDay =
    sortedDays.length > 0 ? sortedDays[sortedDays.length - 1] : null;

  // Weekly, Monthly, Yearly Reference Totals (respecting category filter)
  const dayOfWeek = now.getDay();
  const diffToMon = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
  const currWeekStartStr = toLocalDateString(
    new Date(now.getFullYear(), now.getMonth(), now.getDate() - diffToMon)
  );
  const prevWeekStartStr = toLocalDateString(
    new Date(now.getFullYear(), now.getMonth(), now.getDate() - diffToMon - 7)
  );
  const currMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevMonthPrefix = `${prevMonthDate.getFullYear()}-${String(
    prevMonthDate.getMonth() + 1
  ).padStart(2, '0')}`;
  const currYearPrefix = `${now.getFullYear()}-`;

  const catFilteredAll = expenses.filter(categoryMatch);

  const currentWeekTotal = catFilteredAll
    .filter((e) => e.date >= currWeekStartStr && e.date <= toLocalDateString(now))
    .reduce((s, e) => s + Number(e.amount), 0);

  const previousWeekTotal = catFilteredAll
    .filter((e) => e.date >= prevWeekStartStr && e.date < currWeekStartStr)
    .reduce((s, e) => s + Number(e.amount), 0);

  const currentMonthTotal = catFilteredAll
    .filter((e) => e.date.startsWith(currMonthPrefix))
    .reduce((s, e) => s + Number(e.amount), 0);

  const previousMonthTotal = catFilteredAll
    .filter((e) => e.date.startsWith(prevMonthPrefix))
    .reduce((s, e) => s + Number(e.amount), 0);

  const currentYearTotal = catFilteredAll
    .filter((e) => e.date.startsWith(currYearPrefix))
    .reduce((s, e) => s + Number(e.amount), 0);

  const monthOverMonthDelta = currentMonthTotal - previousMonthTotal;
  const monthOverMonthPercent =
    previousMonthTotal > 0
      ? Math.round((monthOverMonthDelta / previousMonthTotal) * 100)
      : null;

  // Timeline series (Line Chart + Income vs Expense + Savings Trends)
  const timelineSeries: Array<{
    label: string;
    expenses: number;
    income: number;
    savings: number;
  }> = [];

  if (filters.datePreset === 'current_year') {
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    for (let m = 0; m < 12; m++) {
      const mPrefix = `${now.getFullYear()}-${String(m + 1).padStart(2, '0')}`;
      const exp = filteredExpenses
        .filter((e) => e.date.startsWith(mPrefix))
        .reduce((s, e) => s + Number(e.amount), 0);
      const inc = filteredIncomes
        .filter((i) => i.date.startsWith(mPrefix))
        .reduce((s, i) => s + Number(i.amount), 0);
      timelineSeries.push({
        label: monthNames[m],
        expenses: exp,
        income: inc,
        savings: inc - exp,
      });
    }
  } else {
    const startObj = parseLocalDate(startDateStr);
    const endObj = parseLocalDate(endDateStr);
    const totalDays =
      !isNaN(startObj.getTime()) && !isNaN(endObj.getTime())
        ? Math.min(90, Math.max(1, Math.floor((endObj.getTime() - startObj.getTime()) / 86400000) + 1))
        : 1;

    if (
      !isNaN(startObj.getTime()) &&
      !isNaN(endObj.getTime()) &&
      endObj.getTime() - startObj.getTime() > 90 * 86400000
    ) {
      // Group by YYYY-MM when custom span exceeds 90 days
      const monthBuckets = new Map<string, { expenses: number; income: number }>();
      filteredExpenses.forEach((e) => {
        const k = e.date.slice(0, 7);
        const cur = monthBuckets.get(k) || { expenses: 0, income: 0 };
        cur.expenses += Number(e.amount);
        monthBuckets.set(k, cur);
      });
      filteredIncomes.forEach((i) => {
        const k = i.date.slice(0, 7);
        const cur = monthBuckets.get(k) || { expenses: 0, income: 0 };
        cur.income += Number(i.amount);
        monthBuckets.set(k, cur);
      });
      Array.from(monthBuckets.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .forEach(([k, val]) => {
          timelineSeries.push({
            label: k,
            expenses: val.expenses,
            income: val.income,
            savings: val.income - val.expenses,
          });
        });
    } else if (!isNaN(startObj.getTime())) {
      for (let i = 0; i < totalDays; i++) {
        const d = new Date(startObj.getFullYear(), startObj.getMonth(), startObj.getDate() + i);
        const dStr = toLocalDateString(d);
        const exp = filteredExpenses
          .filter((e) => e.date === dStr)
          .reduce((s, e) => s + Number(e.amount), 0);
        const inc = filteredIncomes
          .filter((item) => item.date === dStr)
          .reduce((s, item) => s + Number(item.amount), 0);
        timelineSeries.push({
          label: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
          expenses: exp,
          income: inc,
          savings: inc - exp,
        });
      }
    }
  }

  // Category breakdown (respecting active filters)
  const catAmountMap: Record<string, number> = {};
  const catCountMap: Record<string, number> = {};
  filteredExpenses.forEach((e) => {
    catAmountMap[e.category] = (catAmountMap[e.category] || 0) + Number(e.amount);
    catCountMap[e.category] = (catCountMap[e.category] || 0) + 1;
  });

  const categoryBreakdown = CATEGORIES.map((cat) => {
    const amount = catAmountMap[cat] || 0;
    const count = catCountMap[cat] || 0;
    const budgetRow = categoryBudgets.find((b) => b.category === cat);
    return {
      category: cat,
      amount,
      count,
      sharePercent: totalExpenses > 0 ? Math.round((amount / totalExpenses) * 100) : 0,
      budgetLimit: budgetRow ? Number(budgetRow.limit_amount) : 0,
      color: CATEGORY_DETAILS[cat]?.color || '#7c3aed',
    };
  }).sort((a, b) => b.amount - a.amount);

  const topFiveCategories = categoryBreakdown
    .filter((c) => c.amount > 0)
    .slice(0, 5)
    .map(({ category, amount, count, sharePercent, color }) => ({
      category,
      amount,
      count,
      sharePercent,
      color,
    }));

  // Monthly comparison by category (Current filtered period vs Previous Month)
  const prevMonthExpenses = expenses.filter(
    (e) => categoryMatch(e) && e.date.startsWith(prevMonthPrefix)
  );
  const prevCatMap: Record<string, number> = {};
  prevMonthExpenses.forEach((e) => {
    prevCatMap[e.category] = (prevCatMap[e.category] || 0) + Number(e.amount);
  });

  const categoriesToCompare =
    filters.category === 'All' ? CATEGORIES : [filters.category];
  const monthlyComparisonByCategory = categoriesToCompare.map((cat) => ({
    category: cat,
    currentPeriod: catAmountMap[cat] || 0,
    previousMonth: prevCatMap[cat] || 0,
  }));

  // Full Yearly 12-Month Series (Jan-Dec of current year, respecting category filter)
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const yearlyMonthlySeries = monthNames.map((month, idx) => {
    const prefix = `${now.getFullYear()}-${String(idx + 1).padStart(2, '0')}`;
    const exp = catFilteredAll
      .filter((e) => e.date.startsWith(prefix))
      .reduce((s, e) => s + Number(e.amount), 0);
    const inc = incomes
      .filter((i) => i.date.startsWith(prefix))
      .reduce((s, i) => s + Number(i.amount), 0);
    return {
      month,
      expenses: exp,
      income: inc,
      savings: inc - exp,
    };
  });

  return {
    periodLabel,
    startDateStr,
    endDateStr,
    daySpan,
    filteredExpenses,
    filteredIncomes,
    totalExpenses,
    totalIncome,
    netSavings,
    savingsRatePercent,
    averageDailyExpenditure,
    highestSpendingDay,
    lowestSpendingDay,
    currentWeekTotal,
    previousWeekTotal,
    currentMonthTotal,
    previousMonthTotal,
    currentYearTotal,
    monthOverMonthDelta,
    monthOverMonthPercent,
    timelineSeries,
    categoryBreakdown,
    topFiveCategories,
    monthlyComparisonByCategory,
    yearlyMonthlySeries,
  };
}
