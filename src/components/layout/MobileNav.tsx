import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  ArrowLeftRight,
  Plus,
  BarChart3,
  Menu,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface MobileNavProps {
  onOpenAddExpense: () => void;
  onOpenAddIncome: () => void;
  onOpenMobileDrawer: () => void;
}

export const MobileNav: React.FC<MobileNavProps> = ({
  onOpenAddExpense,
  onOpenAddIncome,
  onOpenMobileDrawer,
}) => {
  const { user } = useAuth();
  const [isQuickMenuOpen, setIsQuickMenuOpen] = useState(false);

  if (!user) return null;

  const itemClass = ({ isActive }: { isActive: boolean }) =>
    `flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl text-[10px] leading-tight font-medium transition-colors min-w-0 ${
      isActive
        ? 'text-brand-600 dark:text-brand-400 font-semibold'
        : 'text-slate-500 dark:text-slate-400'
    }`;

  return (
    <>
      {isQuickMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 z-30 bg-slate-950/40 backdrop-blur-[1px]"
          onClick={() => setIsQuickMenuOpen(false)}
        />
      )}

      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 backdrop-blur-xl border-t px-2 py-1.5 shadow-xl transition-colors"
        style={{
          backgroundColor: 'var(--card-bg)',
          borderColor: 'var(--card-border)',
        }}
      >
        {/* Quick Dual Action Sheet */}
        {isQuickMenuOpen && (
          <div className="absolute bottom-20 left-1/2 -translate-x-1/2 flex items-center gap-2.5 p-2 rounded-2xl bg-white dark:bg-[#0d1424] border border-slate-200 dark:border-slate-700 shadow-2xl animate-fade-in">
            <button
              type="button"
              onClick={() => {
                setIsQuickMenuOpen(false);
                onOpenAddExpense();
              }}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-brand-600 to-accent-600 shadow-sm whitespace-nowrap"
            >
              <TrendingDown className="w-3.5 h-3.5" />
              <span>Add Expense</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsQuickMenuOpen(false);
                onOpenAddIncome();
              }}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-white bg-emerald-600 shadow-sm whitespace-nowrap"
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Add Income</span>
            </button>
          </div>
        )}

        <div className="grid grid-cols-5 items-center max-w-lg mx-auto">
          <NavLink to="/dashboard" className={itemClass} onClick={() => setIsQuickMenuOpen(false)}>
            <LayoutDashboard className="w-4 h-4 shrink-0" />
            <span className="truncate">Dashboard</span>
          </NavLink>

          <NavLink to="/expenses" className={itemClass} onClick={() => setIsQuickMenuOpen(false)}>
            <ArrowLeftRight className="w-4 h-4 shrink-0" />
            <span className="truncate">Transactions</span>
          </NavLink>

          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={() => setIsQuickMenuOpen((prev) => !prev)}
              className={`-mt-4 w-11 h-11 rounded-full bg-gradient-to-r from-brand-600 to-accent-600 text-white flex items-center justify-center shadow-lg shadow-brand-500/30 active:scale-95 transition-transform shrink-0 ${
                isQuickMenuOpen ? 'rotate-45' : ''
              }`}
              aria-label="Quick Add Transaction"
            >
              <Plus className="w-5 h-5 stroke-[2.5]" />
            </button>
          </div>

          <NavLink to="/analytics" className={itemClass} onClick={() => setIsQuickMenuOpen(false)}>
            <BarChart3 className="w-4 h-4 shrink-0" />
            <span className="truncate">Analytics</span>
          </NavLink>

          <button
            type="button"
            onClick={() => {
              setIsQuickMenuOpen(false);
              onOpenMobileDrawer();
            }}
            className="flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl text-[10px] leading-tight font-medium text-slate-500 dark:text-slate-400 hover:text-brand-500 transition-colors"
          >
            <Menu className="w-4 h-4 shrink-0" />
            <span className="truncate">More</span>
          </button>
        </div>
      </nav>
    </>
  );
};
