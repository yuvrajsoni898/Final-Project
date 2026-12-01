import React from 'react';
import { AlertTriangle, ArrowRight } from 'lucide-react';
import { isSupabaseConfigured } from '../../lib/supabase';

export const ConfigBanner: React.FC = () => {
  const configured = isSupabaseConfigured();
  if (configured) return null;

  return (
    <div className="bg-amber-500/10 dark:bg-amber-500/15 border-b border-amber-500/30 text-amber-900 dark:text-amber-200 px-4 py-3 text-xs sm:text-sm">
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-medium">
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <span>
            <strong>Supabase Setup Required:</strong> Add your project URL and Anon key in <code className="bg-amber-200/50 dark:bg-amber-950/60 px-1 py-0.5 rounded font-mono text-xs">.env</code> to connect live authentication and database.
          </span>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <a
            href="https://supabase.com/dashboard"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300 hover:underline"
          >
            Open Supabase <ArrowRight className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
};
