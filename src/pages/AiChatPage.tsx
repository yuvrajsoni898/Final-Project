import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Sparkles,
  Send,
  User,
  Bot,
  Trash2,
  Lightbulb,
  AlertCircle,
  TrendingUp,
  AlertTriangle,
  PieChart,
  PiggyBank,
  Calendar,
  RefreshCw,
  ShieldCheck,
  MessageSquare,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { expenseService } from '../services/expenseService';
import { incomeService } from '../services/incomeService';
import { aiService, ChatMessage } from '../services/aiService';
import { computeFinancialSnapshot } from '../services/aiFinancialEngine';
import type { Expense, Income, CategoryBudget } from '../types';
import { CATEGORY_DETAILS } from '../types';
import { formatCurrency } from '../utils/formatters';
import { ConfirmDialog } from '../components/common/ConfirmDialog';

const SUGGESTED_QUESTIONS = [
  'How much did I spend this month?',
  'Which category has the highest expenses?',
  'What are my top five expenses?',
  'Compare this month with the previous month.',
  'How much budget is remaining?',
  'What is my average daily spending?',
];

export const AiChatPage: React.FC = () => {
  const { user, profile, isConfigured } = useAuth();
  const { showToast } = useToast();

  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [incomes, setIncomes] = useState<Income[]>([]);
  const [categoryBudgets, setCategoryBudgets] = useState<CategoryBudget[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);

  const [mobileTab, setMobileTab] = useState<'chat' | 'insights'>('chat');
  const [inputMessage, setInputMessage] = useState('');
  const [isAiResponding, setIsAiResponding] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);

  const chatStorageKey = `pocketpilot_chat_history_${user?.id || 'guest'}`;

  const createWelcomeMessage = (): ChatMessage => ({
    id: 'welcome-1',
    role: 'assistant',
    content: `Hello ${profile?.name || 'Pilot'}! I analyze your verified PocketPilot records to answer spending questions, compare months, detect unusual expenses, and recommend savings. Ask a question or tap one of the suggestions above.`,
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    source: isConfigured ? 'gemini' : 'rule-based',
  });

  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    const saved = sessionStorage.getItem(chatStorageKey);
    if (saved) {
      try {
        const parsed = JSON.parse(saved) as ChatMessage[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch {
        // ignore invalid JSON
      }
    }
    return [createWelcomeMessage()];
  });

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const currency = profile?.currency || 'INR';
  const monthlyBudget = Number(profile?.monthly_budget) || 6000;

  // Reload chat history when user switches
  useEffect(() => {
    const saved = sessionStorage.getItem(chatStorageKey);
    if (saved) {
      try {
        const parsed = JSON.parse(saved) as ChatMessage[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed);
          return;
        }
      } catch {
        // ignore
      }
    }
    setMessages([createWelcomeMessage()]);
  }, [chatStorageKey]);

  const loadFinancialRecords = async () => {
    if (!user) return;
    setDataLoading(true);
    setDataError(null);
    try {
      const [expRes, incRes, catRes] = await Promise.all([
        expenseService.getExpenses(user.id),
        incomeService.getIncomes(user.id),
        expenseService.getCategoryBudgets(user.id),
      ]);

      if (expRes.error) throw expRes.error;
      if (incRes.error) throw incRes.error;

      setExpenses(expRes.data || []);
      setIncomes(incRes.data || []);
      setCategoryBudgets(catRes.data || []);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load financial records';
      setDataError(msg);
    } finally {
      setDataLoading(false);
    }
  };

  useEffect(() => {
    loadFinancialRecords();
  }, [user]);

  useEffect(() => {
    sessionStorage.setItem(chatStorageKey, JSON.stringify(messages));
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isAiResponding, chatStorageKey]);

  const snapshot = useMemo(
    () =>
      computeFinancialSnapshot({
        expenses,
        incomes,
        categoryBudgets,
        monthlyBudget,
        currency,
      }),
    [expenses, incomes, categoryBudgets, monthlyBudget, currency]
  );

  const handleSendMessage = async (textToSend?: string) => {
    const text = (textToSend !== undefined ? textToSend : inputMessage).trim();
    if (!text || isAiResponding) return;
    if (!user) {
      showToast('Please sign in to access your financial assistant', 'error');
      return;
    }

    setMobileTab('chat');

    const userMsg: ChatMessage = {
      id: Math.random().toString(36).substring(2, 9),
      role: 'user',
      content: text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputMessage('');
    setIsAiResponding(true);
    setApiError(null);

    try {
      const { reply, source } = await aiService.sendChatMessage(text, messages, snapshot);

      const assistantMsg: ChatMessage = {
        id: Math.random().toString(36).substring(2, 9),
        role: 'assistant',
        content: reply,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        source,
      };

      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'AI service temporarily unavailable';
      setApiError(msg);
      const fallbackMsg: ChatMessage = {
        id: Math.random().toString(36).substring(2, 9),
        role: 'assistant',
        content:
          'Unable to complete that request right now. Check your connection and try again.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        source: 'rule-based',
      };
      setMessages((prev) => [...prev, fallbackMsg]);
    } finally {
      setIsAiResponding(false);
    }
  };

  const handleConfirmClearChat = () => {
    setMessages([
      {
        id: 'welcome-reset-' + Date.now(),
        role: 'assistant',
        content:
          'Chat history cleared. Ask me anything about your expenses, budget, top spends, or savings.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        source: isConfigured ? 'gemini' : 'rule-based',
      },
    ]);
    setIsClearConfirmOpen(false);
    showToast('Chat history cleared', 'info');
  };

  return (
    <div className="space-y-4 pb-6 animate-fade-in">
      {/* Top Workspace Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-brand-600 to-accent-500 text-white flex items-center justify-center shadow-md shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center flex-wrap gap-2">
              <h1 className="font-extrabold text-slate-900 dark:text-white text-lg sm:text-xl">
                AI Financial Assistant
              </h1>
              <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-accent-50 dark:bg-accent-950/70 text-accent-700 dark:text-accent-300 border border-accent-300 dark:border-accent-800 whitespace-nowrap">
                {isConfigured ? 'Gemini Server Edge' : 'Rule-Based Engine'}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Grounded strictly in your authenticated database records • PII redacted
            </p>
          </div>
        </div>

        {/* Mobile View Toggle (Chat vs AI Insights) */}
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <div className="lg:hidden inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setMobileTab('chat')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                mobileTab === 'chat'
                  ? 'bg-brand-600 text-white'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Chat</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('insights')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                mobileTab === 'insights'
                  ? 'bg-brand-600 text-white'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <PieChart className="w-3.5 h-3.5" />
              <span>AI Insights</span>
            </button>
          </div>

          <button
            type="button"
            onClick={loadFinancialRecords}
            disabled={dataLoading}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1424] text-slate-500 hover:text-brand-500 transition-colors"
            title="Refresh financial data"
            aria-label="Refresh financial data"
          >
            <RefreshCw className={`w-4 h-4 ${dataLoading ? 'animate-spin text-brand-500' : ''}`} />
          </button>
        </div>
      </div>

      {/* Data Load Error Banner */}
      {dataError && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{dataError}</span>
          </div>
          <button
            type="button"
            onClick={loadFinancialRecords}
            className="px-3 py-1 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-500 shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Main Responsive Split Grid: Chat (7 cols) + Live AI Insights (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT: Interactive Chat Panel */}
        <div
          className={`lg:col-span-7 glass-panel rounded-2xl p-4 sm:p-5 flex flex-col h-[48dvh] min-h-[300px] lg:h-[calc(100dvh-11rem)] ${
            mobileTab === 'chat' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {/* Chat Top Bar + Clear */}
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/70 dark:border-slate-800 shrink-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 min-w-0">
              <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
              <span className="truncate">
                {snapshot.transactionCountThisMonth} monthly expenses •{' '}
                {formatCurrency(snapshot.totalSpentThisMonth, currency)} spent
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsClearConfirmOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-500 hover:text-rose-500 hover:bg-rose-500/10 transition-colors shrink-0"
              title="Clear chat history"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          </div>

          {/* Suggested Questions */}
          <div className="py-2.5 border-b border-slate-200/50 dark:border-slate-800/70 shrink-0">
            <div className="flex lg:flex-wrap items-center gap-1.5 overflow-x-auto pb-0.5">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1 mr-1 shrink-0">
                <Lightbulb className="w-3 h-3 text-amber-500" /> Ask:
              </span>
              {SUGGESTED_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => handleSendMessage(q)}
                  disabled={isAiResponding || dataLoading}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800/90 hover:bg-brand-50 dark:hover:bg-brand-950/60 text-slate-700 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-300 border border-slate-200/80 dark:border-slate-700/80 text-[11px] font-medium transition-all active:scale-95 text-left whitespace-nowrap shrink-0"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          {/* Messages Scroll Area */}
          <div className="flex-1 overflow-y-auto py-4 space-y-4 pr-1">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';

              return (
                <div
                  key={msg.id}
                  className={`flex items-start gap-2.5 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
                >
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 text-xs font-bold shadow-sm ${
                      isUser
                        ? 'bg-brand-600 text-white'
                        : 'bg-gradient-to-tr from-brand-600 to-accent-600 text-white'
                    }`}
                  >
                    {isUser ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                  </div>

                  <div className="max-w-[85%] sm:max-w-[78%] space-y-1">
                    <div
                      className={`p-3.5 rounded-2xl text-xs sm:text-sm leading-relaxed ${
                        isUser
                          ? 'bg-gradient-to-r from-brand-600 to-accent-600 text-white rounded-tr-none shadow-md shadow-brand-500/20'
                          : 'bg-white dark:bg-[#0b1120] border border-slate-200/80 dark:border-slate-800 text-slate-800 dark:text-slate-200 rounded-tl-none shadow-sm'
                      }`}
                    >
                      <p className="whitespace-pre-line">{msg.content}</p>
                    </div>
                    <div
                      className={`flex items-center gap-2 text-[10px] text-slate-400 px-1 ${
                        isUser ? 'justify-end' : 'justify-start'
                      }`}
                    >
                      <span>{msg.timestamp}</span>
                      {!isUser && msg.source && (
                        <span className="px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-medium">
                          {msg.source === 'gemini' ? 'Gemini AI' : 'Verified Rule Engine'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Typing Indicator */}
            {isAiResponding && (
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-brand-600 to-accent-600 text-white flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4" />
                </div>
                <div className="bg-white dark:bg-[#0b1120] border border-slate-200/80 dark:border-slate-800 p-3.5 rounded-2xl rounded-tl-none shadow-sm flex items-center gap-2">
                  <span className="w-2.5 h-2.5 bg-brand-500 rounded-full animate-bounce [animation-delay:-0.3s]" />
                  <span className="w-2.5 h-2.5 bg-accent-500 rounded-full animate-bounce [animation-delay:-0.15s]" />
                  <span className="w-2.5 h-2.5 bg-indigo-500 rounded-full animate-bounce" />
                  <span className="text-xs text-slate-400 font-medium ml-1">
                    Analyzing your database records...
                  </span>
                </div>
              </div>
            )}

            {apiError && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{apiError}</span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Chat Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className="pt-2 border-t border-slate-200/70 dark:border-slate-800 shrink-0"
          >
            <div className="relative flex items-center">
              <input
                type="text"
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                placeholder="Ask about monthly spend, top 5 expenses, budget left, or savings..."
                disabled={isAiResponding}
                maxLength={500}
                className="w-full pl-4 pr-12 py-3 bg-slate-50 dark:bg-[#0b1120] border border-slate-200 dark:border-slate-700 rounded-2xl text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
              <button
                type="submit"
                disabled={isAiResponding || !inputMessage.trim()}
                aria-label="Send message"
                className="absolute right-2 p-2 rounded-xl bg-gradient-to-r from-brand-600 to-accent-600 text-white hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </form>
        </div>

        {/* RIGHT: Live AI Financial Summaries, Category Analysis & Alerts */}
        <div
          className={`lg:col-span-5 space-y-4 lg:max-h-[calc(100dvh-11rem)] lg:overflow-y-auto pr-0.5 ${
            mobileTab === 'insights' ? 'block' : 'hidden lg:block'
          }`}
        >
          {/* 1. Monthly Financial Summary + Weekly Snapshot */}
          <div className="glass-panel rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-brand-500" />
                <h2 className="font-bold text-sm text-slate-900 dark:text-white">
                  Monthly Summary ({snapshot.thisMonthLabel})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => handleSendMessage('Compare this month with the previous month.')}
                className="text-[11px] font-semibold text-brand-600 dark:text-brand-400 hover:underline"
              >
                Ask AI →
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50/70 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800">
                <span className="text-slate-400 block text-[11px]">Spent This Month</span>
                <span className="text-base font-extrabold text-slate-900 dark:text-white tabular-nums">
                  {formatCurrency(snapshot.totalSpentThisMonth, currency)}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50/70 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800">
                <span className="text-slate-400 block text-[11px]">Budget Remaining</span>
                <span
                  className={`text-base font-extrabold tabular-nums ${
                    snapshot.isOverBudget
                      ? 'text-rose-500'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {formatCurrency(snapshot.remainingBudget, currency)}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50/70 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800">
                <span className="text-slate-400 block text-[11px]">Avg Daily Spend</span>
                <span className="text-base font-extrabold text-slate-900 dark:text-white tabular-nums">
                  {formatCurrency(snapshot.averageDailySpending, currency)}/d
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50/70 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800">
                <span className="text-slate-400 block text-[11px]">Last 7 Days</span>
                <span className="text-base font-extrabold text-slate-900 dark:text-white tabular-nums">
                  {formatCurrency(snapshot.spentLast7Days, currency)}
                </span>
              </div>
            </div>
          </div>

          {/* 2. Category-Wise Analysis */}
          <div className="glass-panel rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <PieChart className="w-4 h-4 text-accent-500" />
                <h2 className="font-bold text-sm text-slate-900 dark:text-white">
                  Category-Wise Analysis
                </h2>
              </div>
              <button
                type="button"
                onClick={() => handleSendMessage('Which category has the highest expenses?')}
                className="text-[11px] font-semibold text-brand-600 dark:text-brand-400 hover:underline"
              >
                Ask AI →
              </button>
            </div>

            {snapshot.categoryAnalysis.some((c) => c.thisMonth > 0) ? (
              <div className="space-y-2.5">
                {snapshot.categoryAnalysis
                  .filter((c) => c.thisMonth > 0)
                  .slice(0, 5)
                  .map((c) => {
                    const color = CATEGORY_DETAILS[c.category]?.color || '#7c3aed';
                    return (
                      <div key={c.category} className="space-y-1 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {c.category}
                          </span>
                          <span className="text-slate-600 dark:text-slate-300 font-bold tabular-nums">
                            {formatCurrency(c.thisMonth, currency)}{' '}
                            <span className="text-slate-400 font-normal">({c.sharePercent}%)</span>
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${c.sharePercent}%`, backgroundColor: color }}
                          />
                        </div>
                      </div>
                    );
                  })}
              </div>
            ) : (
              <p className="text-xs text-slate-400 py-2">
                No expenses recorded this month yet.
              </p>
            )}
          </div>

          {/* 3. Unusual Spending Notifications */}
          <div className="glass-panel rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                <h2 className="font-bold text-sm text-slate-900 dark:text-white">
                  Unusual Spending Alerts
                </h2>
              </div>
              <button
                type="button"
                onClick={() => handleSendMessage('Are there any unusual spending alerts?')}
                className="text-[11px] font-semibold text-brand-600 dark:text-brand-400 hover:underline"
              >
                Explain →
              </button>
            </div>

            {snapshot.unusualSpends.length > 0 ? (
              <div className="space-y-2">
                {snapshot.unusualSpends.map((alert) => (
                  <div
                    key={alert.id}
                    className={`p-3 rounded-xl border text-xs ${
                      alert.severity === 'high'
                        ? 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-200'
                        : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-200'
                    }`}
                  >
                    <div className="flex items-center justify-between font-bold">
                      <span>{alert.title}</span>
                      <span className="tabular-nums">{formatCurrency(alert.amount, currency)}</span>
                    </div>
                    <p className="text-[11px] opacity-90 mt-0.5">{alert.reason}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                No unusual spikes or category overruns detected this month.
              </p>
            )}
          </div>

          {/* 4. Budget Recommendations & Savings Suggestions */}
          <div className="glass-panel rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <PiggyBank className="w-4 h-4 text-emerald-500" />
                <h2 className="font-bold text-sm text-slate-900 dark:text-white">
                  Budget &amp; Savings Suggestions
                </h2>
              </div>
              <button
                type="button"
                onClick={() => handleSendMessage('Give me savings and budget recommendations.')}
                className="text-[11px] font-semibold text-brand-600 dark:text-brand-400 hover:underline"
              >
                Deep Dive →
              </button>
            </div>

            <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
              {snapshot.budgetRecommendations.map((rec, i) => (
                <li key={`rec-${i}`} className="flex items-start gap-2 leading-relaxed">
                  <TrendingUp className="w-3.5 h-3.5 text-brand-500 shrink-0 mt-0.5" />
                  <span>{rec}</span>
                </li>
              ))}
              {snapshot.savingsSuggestions.map((tip, i) => (
                <li key={`sav-${i}`} className="flex items-start gap-2 leading-relaxed">
                  <Lightbulb className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Clear Chat Confirmation Dialog */}
      <ConfirmDialog
        isOpen={isClearConfirmOpen}
        title="Clear Conversation?"
        message="This will remove the current AI chat message history for this session."
        confirmLabel="Clear Chat"
        variant="warning"
        onConfirm={handleConfirmClearChat}
        onCancel={() => setIsClearConfirmOpen(false)}
      />
    </div>
  );
};
