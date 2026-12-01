import React from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, PieChart as PieChartIcon } from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { formatCurrency } from '../../utils/formatters';

interface OverviewPoint {
  label: string;
  expenses: number;
  income: number;
}

interface CategoryItem {
  name: string;
  value: number;
  color: string;
}

interface DashboardOverviewChartsProps {
  overviewChartData: OverviewPoint[];
  categorySpending: CategoryItem[];
  chartRange: '7d' | '30d' | '6m';
  onChangeChartRange: (range: '7d' | '30d' | '6m') => void;
  currency: string;
  currencySymbol: string;
  onOpenAddExpense: () => void;
}

export const DashboardOverviewCharts: React.FC<DashboardOverviewChartsProps> = React.memo(
  ({
    overviewChartData,
    categorySpending,
    chartRange,
    onChangeChartRange,
    currency,
    currencySymbol,
    onOpenAddExpense,
  }) => {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Interactive Expense & Cashflow Overview Chart */}
        <div className="lg:col-span-2 glass-panel rounded-2xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <div>
              <div className="flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-brand-500" />
                <h3 className="font-bold text-slate-900 dark:text-white text-base">
                  Expense &amp; Cashflow Overview
                </h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Interactive comparison of income vs expenses across your selected window
              </p>
            </div>

            <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 self-start sm:self-auto">
              {(
                [
                  { id: '7d', label: '7D' },
                  { id: '30d', label: '30D' },
                  { id: '6m', label: '6M' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onChangeChartRange(tab.id)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                    chartRange === tab.id
                      ? 'bg-brand-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="w-full h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={overviewChartData}>
                <defs>
                  <linearGradient id="expenseGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="incomeGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#334155" opacity={0.2} />
                <XAxis
                  dataKey="label"
                  stroke="#94a3b8"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  stroke="#94a3b8"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(val) => `${currencySymbol}${val}`}
                />
                <Tooltip
                  formatter={(val: number, name: string) => [
                    formatCurrency(val, currency),
                    name === 'expenses' ? 'Expenses' : 'Income',
                  ]}
                  contentStyle={{
                    backgroundColor: '#0b1120',
                    borderColor: '#1e293b',
                    borderRadius: '10px',
                    color: '#fff',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="income"
                  stroke="#10b981"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#incomeGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="expenses"
                  stroke="#8b5cf6"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#expenseGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Category-wise Spending Donut Chart */}
        <div className="glass-panel rounded-2xl p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <PieChartIcon className="w-5 h-5 text-brand-500" />
              <h3 className="font-bold text-slate-900 dark:text-white text-base">
                Category Spending
              </h3>
            </div>
            <Link
              to="/budget"
              className="text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline"
            >
              Limits →
            </Link>
          </div>

          {categorySpending.length > 0 ? (
            <div className="space-y-4">
              <div className="w-full h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categorySpending}
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={72}
                      paddingAngle={3}
                      dataKey="value"
                    >
                      {categorySpending.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: number) => [formatCurrency(val, currency), 'Spent']}
                      contentStyle={{
                        backgroundColor: '#0b1120',
                        borderColor: '#1e293b',
                        borderRadius: '10px',
                        color: '#fff',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                {categorySpending.map((cat) => (
                  <div key={cat.name} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: cat.color }}
                      />
                      <span className="text-slate-700 dark:text-slate-300 font-medium truncate">
                        {cat.name}
                      </span>
                    </div>
                    <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                      {formatCurrency(cat.value, currency)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="h-56 flex flex-col items-center justify-center text-center p-4 text-slate-400 text-xs">
              <PieChartIcon className="w-10 h-10 stroke-1 text-slate-300 dark:text-slate-700 mb-2" />
              <span>No expenses logged this month yet.</span>
              <button
                type="button"
                onClick={onOpenAddExpense}
                className="mt-2 text-brand-600 dark:text-brand-400 font-semibold hover:underline"
              >
                Log first expense
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }
);

DashboardOverviewCharts.displayName = 'DashboardOverviewCharts';
