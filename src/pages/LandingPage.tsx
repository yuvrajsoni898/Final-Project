import React from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles,
  Zap,
  ArrowRight,
  Compass,
  CheckCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const LandingPage: React.FC = () => {
  const { user } = useAuth();

  return (
    <div className="min-h-screen flex flex-col justify-between overflow-x-hidden">
      {/* Background decoration glows */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-96 bg-gradient-to-b from-brand-500/15 via-accent-500/10 to-transparent blur-3xl pointer-events-none -z-10" />

      {/* Hero Section */}
      <section className="pt-16 pb-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto text-center">
        {/* Student Badge */}
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-brand-50 dark:bg-brand-950/60 border border-brand-200 dark:border-brand-800 text-brand-700 dark:text-brand-300 text-xs sm:text-sm font-semibold mb-8 animate-fade-in">
          <Sparkles className="w-4 h-4 text-brand-600 dark:text-brand-400" />
          <span>Built for Hostel & PG College Students in India</span>
        </div>

        {/* Hero Title */}
        <h1 className="text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight text-slate-900 dark:text-white max-w-4xl mx-auto leading-tight sm:leading-tight">
          Never Go Broke Before the{' '}
          <span className="bg-gradient-to-r from-brand-600 via-indigo-500 to-accent-500 bg-clip-text text-transparent">
            Month Ends
          </span>
          .
        </h1>

        {/* One-line Problem Statement */}
        <p className="mt-6 text-lg sm:text-xl text-slate-600 dark:text-slate-300 max-w-2xl mx-auto leading-relaxed">
          Tired of running out of your monthly pocket allowance by the 20th? PocketPilot tracks your UPI & hostel spends, calculates your daily safe burn limit, and uses AI to keep you flying smooth until next month’s credit.
        </p>

        {/* CTA Buttons */}
        <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
          {user ? (
            <Link
              to="/dashboard"
              className="w-full sm:w-auto px-8 py-3.5 rounded-xl font-bold text-white bg-gradient-to-r from-brand-600 to-accent-600 hover:from-brand-500 hover:to-accent-500 shadow-lg shadow-brand-500/30 flex items-center justify-center gap-2 transition-all hover:scale-[1.02] active:scale-95"
            >
              <span>Go to Your Dashboard</span>
              <ArrowRight className="w-5 h-5" />
            </Link>
          ) : (
            <>
              <Link
                to="/auth?tab=signup"
                className="w-full sm:w-auto px-8 py-3.5 rounded-xl font-bold text-white bg-gradient-to-r from-brand-600 to-accent-600 hover:from-brand-500 hover:to-accent-500 shadow-lg shadow-brand-500/30 flex items-center justify-center gap-2 transition-all hover:scale-[1.02] active:scale-95"
              >
                <span>Start Free in 30 Seconds</span>
                <ArrowRight className="w-5 h-5" />
              </Link>
              <Link
                to="/auth?tab=login"
                className="w-full sm:w-auto px-8 py-3.5 rounded-xl font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800/80 hover:bg-slate-50 dark:hover:bg-slate-700/80 border border-slate-200 dark:border-slate-700 shadow-sm transition-all"
              >
                Sign In to Existing Account
              </Link>
            </>
          )}
        </div>

        {/* Trust Points */}
        <div className="mt-12 flex flex-wrap items-center justify-center gap-6 sm:gap-10 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-emerald-500" />
            <span>Zero Complex Spreadsheets</span>
          </div>
          <div className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-emerald-500" />
            <span>Tailored for Indian UPI Spends</span>
          </div>
          <div className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-emerald-500" />
            <span>100% Private Supabase Postgres RLS</span>
          </div>
        </div>
      </section>

      {/* Feature Highlights Section */}
      <section className="py-16 bg-slate-100/60 dark:bg-slate-900/40 border-y border-slate-200/80 dark:border-slate-800/80 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-14">
            <h2 className="text-xs font-bold text-brand-600 dark:text-brand-400 tracking-wider uppercase mb-2">
              Why Indian College Students Love PocketPilot
            </h2>
            <h3 className="text-3xl font-extrabold text-slate-900 dark:text-white">
              Engineered for the Hostel & PG Reality
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {/* Feature 1 */}
            <div className="glass-panel rounded-2xl p-8 relative overflow-hidden group hover:border-brand-500/50 transition-all hover:shadow-xl">
              <div className="w-12 h-12 rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-400 flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                <Compass className="w-6 h-6" />
              </div>
              <h4 className="text-xl font-bold text-slate-900 dark:text-white mb-3">
                1. Safe-to-Spend Daily Limit
              </h4>
              <p className="text-slate-600 dark:text-slate-400 text-sm leading-relaxed">
                No more mental math. PocketPilot recalculates your exact daily spending ceiling based on days remaining in the month and unspent allowance. Spend today knowing tomorrow is covered.
              </p>
              <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 text-xs font-semibold text-brand-600 dark:text-brand-400">
                Prevents the infamous 20th-day crunch →
              </div>
            </div>

            {/* Feature 2 */}
            <div className="glass-panel rounded-2xl p-8 relative overflow-hidden group hover:border-accent-500/50 transition-all hover:shadow-xl">
              <div className="w-12 h-12 rounded-xl bg-accent-500/10 text-accent-600 dark:text-accent-400 flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                <Zap className="w-6 h-6" />
              </div>
              <h4 className="text-xl font-bold text-slate-900 dark:text-white mb-3">
                2. UPI & Micro-Spend Control
              </h4>
              <p className="text-slate-600 dark:text-slate-400 text-sm leading-relaxed">
                ₹20 tea here, ₹40 shared auto there. Micro-transactions silently bleed student allowances. Quick presets for hostel food, mess treats, photocopies and mobile recharge keep every rupee accounted for.
              </p>
              <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 text-xs font-semibold text-accent-600 dark:text-accent-400">
                Log quick canteen spends in 3 taps →
              </div>
            </div>

            {/* Feature 3 */}
            <div className="glass-panel rounded-2xl p-8 relative overflow-hidden group hover:border-indigo-500/50 transition-all hover:shadow-xl">
              <div className="w-12 h-12 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                <Sparkles className="w-6 h-6" />
              </div>
              <h4 className="text-xl font-bold text-slate-900 dark:text-white mb-3">
                3. AI Hostel Budget Advisor
              </h4>
              <p className="text-slate-600 dark:text-slate-400 text-sm leading-relaxed">
                Smart financial guidance tuned for Indian campus life. Detects when food or online orders are eating up too much budget, suggests roommate sharing hacks, and warns you before you enter the pauper phase.
              </p>
              <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                Actionable hostel survival tips →
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Student Hostel Snapshot Banner */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto w-full">
        <div className="rounded-3xl bg-gradient-to-r from-brand-900 via-indigo-950 to-slate-900 border border-brand-800/60 p-8 sm:p-12 text-white shadow-2xl relative overflow-hidden">
          <div className="relative z-10 flex flex-col md:flex-row items-center justify-between gap-8">
            <div className="text-left">
              <span className="text-xs uppercase tracking-widest font-bold text-accent-400">
                Monthly Allowance Pilot
              </span>
              <h3 className="text-2xl sm:text-3xl font-extrabold mt-2 mb-3">
                Ready to take command of your pocket money?
              </h3>
              <p className="text-slate-300 text-sm max-w-lg">
                Join students managing their mess bills, chai expenses, and semester budgets without stress.
              </p>
            </div>
            <Link
              to="/auth?tab=signup"
              className="shrink-0 px-6 py-3.5 rounded-xl font-bold text-slate-900 bg-white hover:bg-slate-100 shadow-md transition-all active:scale-95"
            >
              Get Started Now
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 py-8 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
        <p>© {new Date().getFullYear()} PocketPilot • Built for Indian college & hostel students.</p>
      </footer>
    </div>
  );
};
