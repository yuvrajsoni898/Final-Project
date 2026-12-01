import React, { useState } from 'react';
import {
  Download,
  FileCode,
  GitBranch,
  ExternalLink,
  CheckCircle2,
  Sparkles,
  Globe,
  Copy,
  Check,
} from 'lucide-react';
import { useToast } from '../context/ToastContext';

export const DownloadPage: React.FC = () => {
  const { showToast } = useToast();
  const [copiedCommand, setCopiedCommand] = useState(false);

  // Trigger standalone HTML download directly from subpath-safe single-file bundle
  const handleDownloadHtml = async () => {
    try {
      const base = import.meta.env.BASE_URL || './';
      const targetUrl = `${base.endsWith('/') ? base : `${base}/`}pocketpilot-single-standalone.html`;
      const response = await fetch(targetUrl);
      let htmlText = '';
      if (response.ok) {
        htmlText = await response.text();
      } else {
        htmlText = document.documentElement.outerHTML;
      }

      const blob = new Blob([htmlText], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'index.html';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      showToast('Standalone index.html downloaded! (All JS & CSS inlined) 📄', 'success');
    } catch {
      showToast('Failed to download HTML file', 'error');
    }
  };

  const handleCopyBuildCmd = () => {
    navigator.clipboard.writeText('npm run build');
    setCopiedCommand(true);
    showToast('Copied Vercel build command!', 'success');
    setTimeout(() => setCopiedCommand(false), 2500);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-16 animate-fade-in relative z-10">
      {/* Header */}
      <div className="text-center space-y-3">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-brand-500/30 bg-brand-500/10 text-brand-600 dark:text-brand-400 text-xs font-semibold">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Vercel Hosting &amp; Standalone Static Export</span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">
          Deploy PocketPilot on Vercel
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 max-w-xl mx-auto">
          Push to GitHub and deploy globally on Vercel&apos;s edge CDN, or export a self-contained single-file HTML bundle for zero-build static hosting.
        </p>
      </div>

      {/* Main Action Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Card 1: Standalone HTML File */}
        <div
          className="p-6 rounded-3xl border backdrop-blur-md shadow-md flex flex-col justify-between transition-all hover:border-brand-500/50"
          style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--card-border)' }}
        >
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-accent-600 to-teal-500 text-white flex items-center justify-center shadow-md shadow-accent-500/25">
                <FileCode className="w-6 h-6" />
              </div>
              <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/30">
                Single HTML File
              </span>
            </div>

            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              Standalone HTML File (index.html)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
              A 100% self-contained single-file <strong>index.html</strong> with all React code, Lucide icons, styles, and themes embedded inline for offline use or zero-build static hosting.
            </p>

            <ul className="mt-4 space-y-2 text-xs text-slate-600 dark:text-slate-300">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>Zero external JS/CSS path dependencies</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>Zero server-side build step required</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>Connects safely to Supabase via public publishable key</span>
              </li>
            </ul>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            <button
              type="button"
              onClick={handleDownloadHtml}
              className="w-full py-3 px-4 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-brand-600 to-accent-600 hover:from-brand-500 hover:to-accent-500 shadow-md shadow-brand-500/25 active:scale-95 transition-all flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              <span>Download index.html</span>
            </button>
          </div>
        </div>

        {/* Card 2: Vercel + GitHub Integration */}
        <div
          className="p-6 rounded-3xl border backdrop-blur-md shadow-md flex flex-col justify-between transition-all hover:border-brand-500/50"
          style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--card-border)' }}
        >
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-brand-600 to-accent-600 text-white flex items-center justify-center shadow-md shadow-brand-500/25">
                <GitBranch className="w-6 h-6" />
              </div>
              <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                Recommended
              </span>
            </div>

            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              Vercel + GitHub Continuous Deploy
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
              Pre-configured with <code>vercel.json</code> SPA rewrites and static CDN delivery of <code>dist/</code> with automatic HTTPS and preview deployments per pull request.
            </p>

            <ul className="mt-4 space-y-2 text-xs text-slate-600 dark:text-slate-300">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>Zero-config Vite detection + SPA fallback rewrites</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>Global static CDN without Node runtime overhead</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>Zero private API keys or .env secrets exposed</span>
              </li>
            </ul>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            <a
              href="https://vercel.com/docs/frameworks/vite"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-3 px-4 rounded-xl text-sm font-semibold text-slate-800 dark:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-95 transition-all flex items-center justify-center gap-2 border border-slate-200 dark:border-slate-700"
            >
              <span>Vercel Vite Docs</span>
              <ExternalLink className="w-4 h-4 text-brand-500" />
            </a>
          </div>
        </div>
      </div>

      {/* Step-by-Step Vercel Deployment Guide */}
      <div
        className="p-6 sm:p-8 rounded-3xl border backdrop-blur-md shadow-sm"
        style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--card-border)' }}
      >
        <div className="flex items-center gap-2.5 mb-6">
          <Globe className="w-5 h-5 text-brand-500" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            How to Deploy on Vercel via GitHub in 3 Simple Steps
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-2xl bg-white/60 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800/80 space-y-2">
            <div className="w-7 h-7 rounded-lg bg-brand-500 text-white font-bold text-xs flex items-center justify-center">
              1
            </div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">Push to GitHub</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Push your repository to GitHub (verify <code>.env</code> stays untracked via <code>.gitignore</code>).
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-white/60 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800/80 space-y-2">
            <div className="w-7 h-7 rounded-lg bg-brand-500 text-white font-bold text-xs flex items-center justify-center">
              2
            </div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">Import into Vercel</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> in Vercel Environment Variables and deploy (Output: <code>dist</code>).
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-white/60 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800/80 space-y-2">
            <div className="w-7 h-7 rounded-lg bg-brand-500 text-white font-bold text-xs flex items-center justify-center">
              3
            </div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">Configure Auth Redirects</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Add your live <code>https://your-project.vercel.app/</code> URL to Supabase <strong>Authentication → URL Configuration</strong>.
            </p>
          </div>
        </div>

        <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>Production Build Command:</span>
            <code className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-[11px]">
              npm run build
            </code>
            <button
              type="button"
              onClick={handleCopyBuildCmd}
              className="p-1 hover:text-brand-500"
              title="Copy command"
              aria-label="Copy build command"
            >
              {copiedCommand ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>

          <a
            href="https://github.com/new"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-brand-600 dark:text-brand-400 hover:bg-brand-50 dark:hover:bg-brand-950/40 border border-brand-500/30 transition-colors"
          >
            <span>Open GitHub in New Tab</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
};
