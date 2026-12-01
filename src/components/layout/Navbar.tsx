import React, { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Sun,
  Moon,
  Sparkles,
  Plus,
  TrendingUp,
  Palette,
  Menu,
  Bell,
  Download,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { ThemeSelectorModal } from '../common/ThemeSelectorModal';

interface NavbarProps {
  onOpenAddExpense: () => void;
  onOpenAddIncome: () => void;
  onOpenMobileDrawer: () => void;
}

const ROUTE_TITLES: Record<string, string> = {
  '/dashboard': 'Financial Overview',
  '/expenses': 'Transactions',
  '/transactions': 'Transactions',
  '/analytics': 'Analytics & Insights',
  '/budget': 'Budget Planner',
  '/goals': 'Savings Goals & Bills',
  '/chat': 'AI Financial Assistant',
  '/reports': 'Financial Reports',
  '/splits': 'Friends & Splits',
  '/settings': 'Account & Settings',
  '/download': 'Deploy & Export',
};

export const Navbar: React.FC<NavbarProps> = ({
  onOpenAddExpense,
  onOpenAddIncome,
  onOpenMobileDrawer,
}) => {
  const { user, profile } = useAuth();
  const { theme, toggleTheme, currentHeroMeta } = useTheme();
  const [isThemeModalOpen, setIsThemeModalOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const pageTitle = ROUTE_TITLES[location.pathname] || 'PocketPilot';

  const handleNotificationsJump = () => {
    if (location.pathname !== '/dashboard') {
      navigate('/dashboard');
      setTimeout(() => {
        document.getElementById('notifications-panel')?.scrollIntoView({ behavior: 'smooth' });
      }, 250);
    } else {
      document.getElementById('notifications-panel')?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <header
      className="sticky top-0 z-30 w-full border-b backdrop-blur-xl transition-colors"
      style={{
        backgroundColor: 'var(--card-bg)',
        borderColor: 'var(--card-border)',
      }}
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-2 h-16">
          {/* Left: Hamburger + Context Title (Authenticated) OR Brand Logo (Public) */}
          {user ? (
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={onOpenMobileDrawer}
                aria-label="Open navigation menu"
                className="lg:hidden p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
              >
                <Menu className="w-5 h-5" />
              </button>

              <NavLink to="/dashboard" className="lg:hidden flex items-center gap-2 shrink-0">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-brand-600 to-accent-500 flex items-center justify-center shadow-sm">
                  <Sparkles className="w-4 h-4 text-white" />
                </div>
              </NavLink>

              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                  {pageTitle}
                </h2>
                <p className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  PocketPilot SaaS Workspace
                </p>
              </div>
            </div>
          ) : (
            <NavLink to="/" className="flex items-center gap-2.5 group shrink-0">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-brand-600 to-accent-500 flex items-center justify-center shadow-md shadow-brand-500/20 group-hover:scale-105 transition-transform">
                <Sparkles className="w-5 h-5 text-white" />
              </div>
              <div>
                <span className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                  PocketPilot
                </span>
                <span className="hidden sm:inline-block ml-2 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 dark:bg-brand-950/70 dark:text-brand-300 border border-brand-200 dark:border-brand-800">
                  Fintech Pro
                </span>
              </div>
            </NavLink>
          )}

          {/* Right Quick Actions & Utilities */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {user && (
              <>
                <button
                  type="button"
                  onClick={onOpenAddIncome}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 active:scale-95 transition-all whitespace-nowrap"
                >
                  <TrendingUp className="w-3.5 h-3.5" />
                  <span>Add Income</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenAddExpense}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-brand-600 to-accent-600 hover:from-brand-500 hover:to-accent-500 shadow-sm shadow-brand-500/25 active:scale-95 transition-all whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>Add Expense</span>
                </button>

                <button
                  type="button"
                  onClick={handleNotificationsJump}
                  className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-brand-600 dark:hover:text-brand-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors relative"
                  title="View Alerts & Notifications"
                  aria-label="View Notifications"
                >
                  <Bell className="w-4 h-4 sm:w-5 sm:h-5" />
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-brand-500" />
                </button>
              </>
            )}

            {!user && (
              <NavLink
                to="/download"
                className={({ isActive }) =>
                  `p-2 rounded-xl transition-colors flex items-center shrink-0 ${
                    isActive
                      ? 'text-brand-600 dark:text-brand-300 bg-brand-50 dark:bg-brand-950/60'
                      : 'text-slate-500 dark:text-slate-400 hover:text-brand-600 dark:hover:text-brand-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`
                }
                title="Export HTML & Vercel Deploy Guide"
                aria-label="Export HTML & Vercel Deploy Guide"
              >
                <Download className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-500" />
              </NavLink>
            )}

            {/* Theme Palette Modal Trigger */}
            <button
              type="button"
              onClick={() => setIsThemeModalOpen(true)}
              className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-brand-600 dark:hover:text-brand-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center gap-1.5 shrink-0"
              title={`Theme Palette: ${currentHeroMeta.name}`}
              aria-label="Choose Theme Palette"
            >
              <Palette className="w-4 h-4 sm:w-5 sm:h-5 text-brand-500" />
              <span
                className="hidden md:inline-block w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: currentHeroMeta.primaryColor }}
              />
            </button>

            {/* Light / Dark Mode Switch */}
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
              aria-label="Toggle Light/Dark Mode"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 sm:w-5 sm:h-5" />
              )}
            </button>

            {user ? (
              <NavLink
                to="/settings"
                className="hidden sm:flex items-center gap-2 pl-2 border-l border-slate-200 dark:border-slate-800 hover:opacity-85 transition-opacity shrink-0"
                title="Account Settings"
              >
                <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-brand-600 to-accent-500 text-white font-bold text-xs flex items-center justify-center uppercase shadow-sm">
                  {profile?.name ? profile.name.slice(0, 2) : 'PP'}
                </div>
              </NavLink>
            ) : (
              <div className="flex items-center gap-1.5 shrink-0">
                <NavLink
                  to="/auth"
                  className="px-3 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all whitespace-nowrap"
                >
                  Log In
                </NavLink>
                <NavLink
                  to="/auth?tab=signup"
                  className="px-3.5 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-white bg-gradient-to-r from-brand-600 to-accent-600 hover:from-brand-500 hover:to-accent-500 rounded-xl shadow-sm transition-all whitespace-nowrap"
                >
                  Get Started
                </NavLink>
              </div>
            )}
          </div>
        </div>
      </div>

      <ThemeSelectorModal
        isOpen={isThemeModalOpen}
        onClose={() => setIsThemeModalOpen(false)}
      />
    </header>
  );
};
