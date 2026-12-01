import type { Expense, CategoryBudget, ExpenseCategory } from '../types';
import { getCurrencySymbol, getDaysLeftInMonth, parseLocalDate } from '../utils/formatters';

export interface AIAdvice {
  headline: string;
  summary: string;
  status: 'optimal' | 'warning' | 'danger';
  tips: string[];
  hostelHack: string;
}

export function generateStudentAIAdvice(
  monthlyBudget: number,
  expenses: Expense[],
  _categoryBudgets: CategoryBudget[],
  currency = 'INR'
): AIAdvice {
  const symbol = getCurrencySymbol(currency);
  const daysLeft = getDaysLeftInMonth();

  // Current month expenses
  const now = new Date();
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();

  const currentMonthExpenses = expenses.filter((e) => {
    const d = parseLocalDate(e.date);
    return d.getMonth() === currentMonth && d.getFullYear() === currentYear;
  });

  const totalSpent = currentMonthExpenses.reduce((sum, e) => sum + Number(e.amount), 0);
  const remaining = Math.max(0, monthlyBudget - totalSpent);
  const safeDaily = Math.floor(remaining / daysLeft);
  const spentPercentage = monthlyBudget > 0 ? (totalSpent / monthlyBudget) * 100 : 0;

  // Category breakdown
  const categoryTotals: Record<string, number> = {};
  currentMonthExpenses.forEach((e) => {
    categoryTotals[e.category] = (categoryTotals[e.category] || 0) + Number(e.amount);
  });

  let biggestCategory: ExpenseCategory = 'Food';
  let biggestAmount = 0;
  for (const [cat, amt] of Object.entries(categoryTotals)) {
    if (amt > biggestAmount) {
      biggestAmount = amt;
      biggestCategory = cat as ExpenseCategory;
    }
  }

  // UPI impulse count
  const upiCount = currentMonthExpenses.filter((e) => e.payment_method === 'UPI').length;
  const upiPercentage = currentMonthExpenses.length > 0
    ? Math.round((upiCount / currentMonthExpenses.length) * 100)
    : 0;

  // Food spending percentage
  const foodSpent = categoryTotals['Food'] || 0;
  const foodRatio = totalSpent > 0 ? Math.round((foodSpent / totalSpent) * 100) : 0;

  // AI Logic based on student allowance pacing
  if (spentPercentage >= 90 || remaining <= 0) {
    return {
      status: 'danger',
      headline: 'Emergency Month-End Protocol Activated! 🚨',
      summary: `You have spent ${Math.round(spentPercentage)}% of your monthly allowance with ${daysLeft} days remaining. Safe daily spend is down to ${symbol}${safeDaily}.`,
      tips: [
        'Stick strictly to the hostel mess menu; avoid Swiggy, Zomato, or cafe hangouts until allowance credit.',
        'Walk or take shared autos with wingmates instead of booking private cabs.',
        'Borrow course notes and ask seniors for photocopy PDFs rather than fresh prints.',
      ],
      hostelHack: 'Wingmate Meal Share: Buy basic groceries or eggs in bulk with roommates to cut dinner costs by 65%.',
    };
  }

  if (spentPercentage >= 70) {
    return {
      status: 'warning',
      headline: 'Caution: Allowance Burning Faster Than Days! ⚠️',
      summary: `You have ${symbol}${remaining.toLocaleString()} left for ${daysLeft} days. Your safe burn limit is ${symbol}${safeDaily} per day.`,
      tips: [
        biggestCategory === 'Food'
          ? `Food is taking ${foodRatio}% of your spends. Limit daily canteen snacks and evening Maggi bills.`
          : `${biggestCategory} has taken ${symbol}${biggestAmount.toLocaleString()} this month. Pause non-essential purchases.`,
        upiPercentage > 60
          ? `${upiPercentage}% of expenses are via UPI micro-scans. Keep a ₹100 cash note for the day to avoid impulsive QR scans.`
          : 'Plan weekend hangout budgets in advance before stepping out.',
      ],
      hostelHack: 'Hostel Hot Water Kettle Trick: Make tea/oats in your room for late-night study sessions instead of ordering midnight delivery.',
    };
  }

  return {
    status: 'optimal',
    headline: 'Smooth Flying, Pilot! Your Budget is on Track 🚀',
    summary: `You have used only ${Math.round(spentPercentage)}% of your monthly allowance. You can comfortably spend up to ${symbol}${safeDaily}/day for the remaining ${daysLeft} days.`,
    tips: [
      `Your biggest category is ${biggestCategory} (${symbol}${biggestAmount.toLocaleString()}). Keeping this balanced will help you save.`,
      remaining > monthlyBudget * 0.3
        ? 'You are on course for an end-of-month surplus! Consider keeping it in a campus emergency fund.'
        : 'Maintain your current pacing to finish the month stress-free.',
    ],
    hostelHack: 'Campus Semester Library Hack: Return books on time and use university Wi-Fi to download large study materials to save mobile data recharges.',
  };
}
