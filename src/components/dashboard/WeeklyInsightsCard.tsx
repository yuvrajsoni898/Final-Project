import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  TrendingUp,
  AlertTriangle,
  Lightbulb,
  RefreshCw,
  Clock,
} from 'lucide-react';
import { aiService, WeeklyInsights } from '../../services/aiService';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import type { Expense } from '../../types';

interface WeeklyInsightsCardProps {
  expenses: Expense[];
  monthlyBudget: number;
}

export const WeeklyInsightsCard: React.FC<WeeklyInsightsCardProps> = ({
  expenses,
  monthlyBudget,
}) => {
  const { user, profile } = useAuth();
  const { showToast } = useToast();

  const [insights, setInsights] = useState<WeeklyInsights | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const currency = profile?.currency || 'INR';

  const fetchInsights = async (forceRefresh = false) => {
    if (!user) return;
    setLoading(true);
    setErrorMsg(null);

    try {
      const data = await aiService.getWeeklyInsights(
        user.id,
        expenses,
        monthlyBudget,
        currency,
        forceRefresh
      );
      setInsights(data);
      if (forceRefresh) {
        showToast('Weekly insights refreshed! 📈', 'success');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not generate weekly insights';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInsights(false);
  }, [user, expenses.length, monthlyBudget]);

  const getTimeAgo = (dateStr?: string) => {
    if (!dateStr) return 'Just now';
    const diffHours = Math.floor((Date.now() - new Date(dateStr).getTime()) / (1000 * 60 * 60));
    if (diffHours < 1) return 'Just now (cached for 24h)';
    return `${diffHours}h ago (cached for 24h)`;
  };

  return (
    <div className="glass-panel rounded-3xl p-6 sm:p-7 relative overflow-hidden border border-indigo-500/20 shadow-md">
      {/* Background Accent */}
      <div className="absolute top-0 right-0 w-72 h-44 bg-gradient-to-bl from-indigo-500/10 via-purple-500/10 to-transparent blur-3xl pointer-events-none" />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 relative z-10">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-indigo-600 to-purple-600 text-white flex items-center justify-center shadow-sm">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-slate-900 dark:text-white text-base sm:text-lg">
                Weekly AI Financial Insights
              </h3>
              <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30">
                Gemini 30-Day Audit
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              3 key analytical takeaways from your recent campus spending patterns
            </p>
          </div>
        </div>

        {/* Refresh and Cache Status */}
        <div className="flex items-center gap-2 self-start sm:self-auto">
          {insights && (
            <span className="text-[11px] text-slate-400 flex items-center gap-1">
              <Clock className="w-3 h-3" />
              <span>{getTimeAgo(insights.generatedAt)}</span>
            </span>
          )}
          <button
            onClick={() => fetchInsights(true)}
            disabled={loading}
            className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors disabled:opacity-50"
            title="Force refresh analysis"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-brand-500' : ''}`} />
          </button>
        </div>
      </div>

      {/* Loading State */}
      {loading && (
        <div className="py-8 flex flex-col items-center justify-center gap-2.5 text-center">
          <div className="w-7 h-7 border-3 border-indigo-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Gemini is auditing your last 30 days of campus spends...
          </p>
        </div>
      )}

      {/* Error Fallback State */}
      {!loading && errorMsg && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-200 text-xs flex items-center justify-between gap-3">
          <span>{errorMsg}</span>
          <button
            onClick={() => fetchInsights(true)}
            className="px-3 py-1 bg-amber-600 text-white rounded-lg font-semibold hover:bg-amber-500 transition-colors shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* 3 Core Insights Grid */}
      {!loading && insights && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 relative z-10">
          {/* 1. Biggest Spending Pattern */}
          <div className="p-4 rounded-2xl bg-white/70 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800/80 hover:border-indigo-400/50 transition-all shadow-xs">
            <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 text-xs font-bold uppercase tracking-wider mb-2">
              <div className="w-6 h-6 rounded-lg bg-indigo-500/10 flex items-center justify-center">
                <TrendingUp className="w-3.5 h-3.5" />
              </div>
              <span>Spending Pattern</span>
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed font-medium">
              {insights.pattern}
            </p>
          </div>

          {/* 2. One Critical Warning */}
          <div className="p-4 rounded-2xl bg-white/70 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800/80 hover:border-amber-400/50 transition-all shadow-xs">
            <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 text-xs font-bold uppercase tracking-wider mb-2">
              <div className="w-6 h-6 rounded-lg bg-amber-500/10 flex items-center justify-center">
                <AlertTriangle className="w-3.5 h-3.5" />
              </div>
              <span>Critical Warning</span>
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed font-medium">
              {insights.warning}
            </p>
          </div>

          {/* 3. One Practical Saving Tip */}
          <div className="p-4 rounded-2xl bg-white/70 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800/80 hover:border-emerald-400/50 transition-all shadow-xs">
            <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 text-xs font-bold uppercase tracking-wider mb-2">
              <div className="w-6 h-6 rounded-lg bg-emerald-500/10 flex items-center justify-center">
                <Lightbulb className="w-3.5 h-3.5" />
              </div>
              <span>Saving Tip</span>
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed font-medium">
              {insights.savingTip}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
