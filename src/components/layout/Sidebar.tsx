import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  ArrowLeftRight,
  BarChart3,
  PiggyBank,
  Target,
  Sparkles,
  FileBarChart2,
  Settings,
  Users,
  Download,
  LogOut,
  ChevronLeft,
  ChevronRight,
  X,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface SidebarProps {
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
}

const PRIMARY_NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/expenses', label: 'Transactions', icon: ArrowLeftRight },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/budget', label: 'Budget Planner', icon: PiggyBank },
  { to: '/goals', label: 'Goals & Bills', icon: Target },
  { to: '/chat', label: 'AI Assistant', icon: Sparkles },
  { to: '/reports', label: 'Reports', icon: FileBarChart2 },
  { to: '/settings', label: 'Settings', icon: Settings },
];

const WORKSPACE_NAV = [
  { to: '/splits', label: 'Friends & Splits', icon: Users },
  { to: '/download', label: 'Deploy & Export', icon: Download },
];

export const Sidebar: React.FC<SidebarProps> = ({
  isCollapsed,
  onToggleCollapse,
  isMobileOpen,
  onCloseMobile,
}) => {
  const { user, profile, signOut, isConfigured } = useAuth();
  if (!user) return null;

  const renderLinks = (collapsed: boolean, onClickItem?: () => void) => (
    <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
      <div>
        {!collapsed && (
          <p className="px-3 mb-2 text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">
            Finance Suite
          </p>
        )}
        <nav className="space-y-1" aria-label="Main Navigation">
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={onClickItem}
                title={collapsed ? item.label : undefined}
                className={({ isActive }) =>
                  `group flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-gradient-to-r from-brand-600/20 to-accent-600/10 text-brand-700 dark:text-brand-300 border border-brand-500/30 shadow-sm font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800/50 border border-transparent'
                  } ${collapsed ? 'justify-center px-2' : ''}`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className={`w-4 h-4 shrink-0 transition-transform group-hover:scale-105 ${
                        isActive ? 'text-brand-600 dark:text-brand-400' : ''
                      }`}
                    />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div>
        {!collapsed && (
          <p className="px-3 mb-2 text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">
            Workspace
          </p>
        )}
        <nav className="space-y-1" aria-label="Workspace Navigation">
          {WORKSPACE_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={onClickItem}
                title={collapsed ? item.label : undefined}
                className={({ isActive }) =>
                  `group flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-gradient-to-r from-brand-600/20 to-accent-600/10 text-brand-700 dark:text-brand-300 border border-brand-500/30 shadow-sm font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800/50 border border-transparent'
                  } ${collapsed ? 'justify-center px-2' : ''}`
                }
              >
                <Icon className="w-4 h-4 shrink-0 transition-transform group-hover:scale-105" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>
      </div>
    </div>
  );

  const renderFooter = (collapsed: boolean, onClickItem?: () => void) => (
    <div className="p-3 border-t border-slate-200/80 dark:border-slate-800/80 space-y-2">
      {!collapsed && (
        <div className="px-3 py-2 rounded-xl bg-slate-100/70 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800 flex items-center gap-2.5">
          <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 truncate">
              {isConfigured ? 'Supabase RLS Active' : 'Local Sandbox Mode'}
            </p>
            <p className="text-[10px] text-slate-400 truncate">
              {profile?.currency || 'INR'} Ledger Encrypted
            </p>
          </div>
        </div>
      )}

      <div
        className={`flex items-center gap-2.5 p-2 rounded-xl bg-slate-50/70 dark:bg-slate-900/50 border border-slate-200/60 dark:border-slate-800/80 ${
          collapsed ? 'justify-center' : 'justify-between'
        }`}
      >
        <NavLink
          to="/settings"
          onClick={onClickItem}
          className="flex items-center gap-2.5 min-w-0 hover:opacity-85 transition-opacity"
          title="Profile & Settings"
        >
          <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-brand-600 to-accent-500 text-white font-bold text-xs flex items-center justify-center uppercase shrink-0 shadow-sm">
            {profile?.name ? profile.name.slice(0, 2) : 'PP'}
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                {profile?.name || user.email?.split('@')[0] || 'Student Pilot'}
              </p>
              <p className="text-[10px] text-slate-400 truncate">{user.email}</p>
            </div>
          )}
        </NavLink>

        {!collapsed && (
          <button
            type="button"
            onClick={() => {
              onClickItem?.();
              signOut();
            }}
            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors shrink-0"
            title="Sign Out"
            aria-label="Sign Out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 sticky top-0 h-screen border-r backdrop-blur-xl transition-all duration-300 z-30 ${
          isCollapsed ? 'w-20' : 'w-64'
        }`}
        style={{
          backgroundColor: 'var(--card-bg)',
          borderColor: 'var(--card-border)',
        }}
      >
        {/* Brand Header */}
        <div
          className={`h-16 px-4 border-b border-slate-200/70 dark:border-slate-800/80 flex items-center ${
            isCollapsed ? 'justify-center' : 'justify-between'
          }`}
        >
          <NavLink to="/" className="flex items-center gap-2.5 min-w-0 group">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-brand-600 to-accent-500 flex items-center justify-center shadow-md shadow-brand-500/25 shrink-0 group-hover:scale-105 transition-transform">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            {!isCollapsed && (
              <div className="min-w-0">
                <span className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white block leading-none">
                  PocketPilot
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-brand-600 dark:text-brand-400">
                  Finance Cloud
                </span>
              </div>
            )}
          </NavLink>

          {!isCollapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              title="Collapse Sidebar"
              aria-label="Collapse Sidebar"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
        </div>

        {isCollapsed && (
          <div className="flex justify-center pt-3">
            <button
              type="button"
              onClick={onToggleCollapse}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              title="Expand Sidebar"
              aria-label="Expand Sidebar"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {renderLinks(isCollapsed)}
        {renderFooter(isCollapsed)}
      </aside>

      {/* Mobile / Tablet Slide-Over Navigation Drawer */}
      {isMobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm animate-fade-in"
            onClick={onCloseMobile}
          />
          <aside
            className="relative w-72 max-w-[85vw] h-full flex flex-col border-r shadow-2xl z-10 animate-section-slide"
            style={{
              backgroundColor: 'var(--app-bg)',
              borderColor: 'var(--card-border)',
            }}
          >
            <div className="h-16 px-4 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
              <NavLink
                to="/"
                onClick={onCloseMobile}
                className="flex items-center gap-2.5"
              >
                <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-brand-600 to-accent-500 flex items-center justify-center shadow-md">
                  <Sparkles className="w-5 h-5 text-white" />
                </div>
                <div>
                  <span className="text-lg font-extrabold text-slate-900 dark:text-white block leading-none">
                    PocketPilot
                  </span>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-brand-600 dark:text-brand-400">
                    Finance Cloud
                  </span>
                </div>
              </NavLink>

              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {renderLinks(false, onCloseMobile)}
            {renderFooter(false, onCloseMobile)}
          </aside>
        </div>
      )}
    </>
  );
};
