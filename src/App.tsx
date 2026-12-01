import React, { Suspense, lazy, useState } from 'react';
import { HashRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { Sidebar } from './components/layout/Sidebar';
import { Navbar } from './components/layout/Navbar';
import { MobileNav } from './components/layout/MobileNav';
import { ConfigBanner } from './components/common/ConfigBanner';
import { AddExpenseModal } from './components/common/AddExpenseModal';
import { AddIncomeModal } from './components/common/AddIncomeModal';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { SuperheroCharacterBackground } from './components/common/SuperheroCharacterBackground';

// Keep initial public landing & auth eager; code-split heavy dashboard/chart/feature routes
import { LandingPage } from './pages/LandingPage';
import { AuthPage } from './pages/AuthPage';

const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const ExpensesPage = lazy(() =>
  import('./pages/ExpensesPage').then((m) => ({ default: m.ExpensesPage }))
);
const AnalyticsPage = lazy(() =>
  import('./pages/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage }))
);
const BudgetPage = lazy(() =>
  import('./pages/BudgetPage').then((m) => ({ default: m.BudgetPage }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const AiChatPage = lazy(() =>
  import('./pages/AiChatPage').then((m) => ({ default: m.AiChatPage }))
);
const FriendsSplitPage = lazy(() =>
  import('./pages/FriendsSplitPage').then((m) => ({ default: m.FriendsSplitPage }))
);
const GoalsAndRecurringPage = lazy(() =>
  import('./pages/GoalsAndRecurringPage').then((m) => ({ default: m.GoalsAndRecurringPage }))
);
const ReportsPage = lazy(() =>
  import('./pages/ReportsPage').then((m) => ({ default: m.ReportsPage }))
);
const DownloadPage = lazy(() =>
  import('./pages/DownloadPage').then((m) => ({ default: m.DownloadPage }))
);
const JarvisAssistant = lazy(() =>
  import('./components/jarvis/JarvisAssistant').then((m) => ({
    default: m.JarvisAssistant,
  }))
);

const RouteSkeleton: React.FC = () => (
  <div className="space-y-6 animate-pulse pb-12">
    <div className="h-14 rounded-2xl bg-slate-200/70 dark:bg-slate-800/50" />
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {[1, 2, 3, 4].map((n) => (
        <div key={n} className="h-28 rounded-2xl bg-slate-200/70 dark:bg-slate-800/50" />
      ))}
    </div>
    <div className="h-72 rounded-2xl bg-slate-200/70 dark:bg-slate-800/50" />
  </div>
);

export const AppContent: React.FC = () => {
  const { user } = useAuth();
  const location = useLocation();
  const [isAddExpenseOpen, setIsAddExpenseOpen] = useState(false);
  const [isAddIncomeOpen, setIsAddIncomeOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const handleOpenAddExpense = () => setIsAddExpenseOpen(true);
  const handleCloseAddExpense = () => setIsAddExpenseOpen(false);

  const handleOpenAddIncome = () => setIsAddIncomeOpen(true);
  const handleCloseAddIncome = () => setIsAddIncomeOpen(false);

  const handleTransactionSaved = () => {
    setRefreshKey((prev) => prev + 1);
  };

  return (
    <div className="min-h-screen flex relative transition-colors duration-200 overflow-x-hidden">
      <SuperheroCharacterBackground />

      <div
        key={`glow-${location.pathname}`}
        className="fixed top-0 left-0 right-0 h-[2.5px] bg-gradient-to-r from-brand-500 via-accent-400 to-brand-600 z-50 pointer-events-none animate-route-glow"
      />

      {user && (
        <Sidebar
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
          isMobileOpen={isMobileDrawerOpen}
          onCloseMobile={() => setIsMobileDrawerOpen(false)}
        />
      )}

      <div className="flex-1 flex flex-col min-w-0 relative z-10">
        <ConfigBanner />
        <Navbar
          onOpenAddExpense={handleOpenAddExpense}
          onOpenAddIncome={handleOpenAddIncome}
          onOpenMobileDrawer={() => setIsMobileDrawerOpen(true)}
        />

        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-12">
          <div key={location.pathname} className="animate-page-enter w-full">
            <Suspense fallback={<RouteSkeleton />}>
              <Routes location={location}>
                {/* Public Routes */}
                <Route path="/" element={<LandingPage />} />
                <Route path="/auth" element={<AuthPage />} />
                <Route path="/download" element={<DownloadPage />} />

                {/* Protected Routes */}
                <Route
                  path="/dashboard"
                  element={
                    <ProtectedRoute>
                      <DashboardPage
                        key={refreshKey}
                        onOpenAddExpense={handleOpenAddExpense}
                        onOpenAddIncome={handleOpenAddIncome}
                      />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/expenses"
                  element={
                    <ProtectedRoute>
                      <ExpensesPage
                        key={refreshKey}
                        onOpenAddExpense={handleOpenAddExpense}
                        onOpenAddIncome={handleOpenAddIncome}
                      />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/transactions"
                  element={
                    <ProtectedRoute>
                      <ExpensesPage
                        key={refreshKey}
                        onOpenAddExpense={handleOpenAddExpense}
                        onOpenAddIncome={handleOpenAddIncome}
                      />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/analytics"
                  element={
                    <ProtectedRoute>
                      <AnalyticsPage key={refreshKey} />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/chat"
                  element={
                    <ProtectedRoute>
                      <AiChatPage key={refreshKey} />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/reports"
                  element={
                    <ProtectedRoute>
                      <ReportsPage key={refreshKey} />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/splits"
                  element={
                    <ProtectedRoute>
                      <FriendsSplitPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/budget"
                  element={
                    <ProtectedRoute>
                      <BudgetPage key={refreshKey} />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/goals"
                  element={
                    <ProtectedRoute>
                      <GoalsAndRecurringPage key={refreshKey} />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/settings"
                  element={
                    <ProtectedRoute>
                      <SettingsPage />
                    </ProtectedRoute>
                  }
                />

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </div>
        </main>

        <MobileNav
          onOpenAddExpense={handleOpenAddExpense}
          onOpenAddIncome={handleOpenAddIncome}
          onOpenMobileDrawer={() => setIsMobileDrawerOpen(true)}
        />
      </div>

      <AddExpenseModal
        isOpen={isAddExpenseOpen}
        onClose={handleCloseAddExpense}
        onSuccess={handleTransactionSaved}
      />
      <AddIncomeModal
        isOpen={isAddIncomeOpen}
        onClose={handleCloseAddIncome}
        onSuccess={handleTransactionSaved}
      />

      {user && (
        <Suspense fallback={null}>
          <JarvisAssistant
            onDataMutated={handleTransactionSaved}
            onOpenAddExpenseModal={handleOpenAddExpense}
            onOpenAddIncomeModal={handleOpenAddIncome}
          />
        </Suspense>
      )}
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <HashRouter>
            <AppContent />
          </HashRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
};

export default App;
