# PocketPilot

> **AI-Powered Smart Expense, Budget, Receipt Vault & J.A.R.V.I.S. Voice Financial Management System**

PocketPilot helps college students and individuals track expenses and income, manage category budgets and savings goals, monitor recurring bills, securely attach digital receipts, analyze spending with interactive charts, export filter-matched PDF/CSV reports, and control their dashboard by voice or natural language — powered by **Supabase** and built for seamless deployment via **GitHub + Vercel**.

---

## Core Features

- **Customizable Executive Dashboard**: Total Balance, Income, Expenses, Monthly Savings, safe daily spending pace, Student Allowance Mode essentials breakdown (`Hostel & Bills`, `Mess & Food`, `Campus Travel`, `Books & Study`), Savings Goals snapshot, Upcoming Bills reminders, Recent Activity Timeline, and persistent Dashboard Widget customization.
- **Digital Bill & Receipt Vault**: Attach `JPG`, `PNG`, or `PDF` bills (`≤ 5 MB`) with mobile camera capture, live pre-upload preview, private Supabase Storage (`expense-receipts`), signed-URL preview with image zoom/download/replace/delete controls, and automatic storage cleanup when expenses are deleted.
- **Transaction Ledger (`Transactions`)**: Unified searchable expense and income table with category, payment method (`UPI`, `Cash`, `Card`), and custom date filters, pagination, edit/delete confirmation dialogs, inline receipt viewer access, and formula-escaped CSV export.
- **Savings Goals & Recurring Bills (`Goals & Bills`)**: Set goal targets and dates, record contributions, forecast completion dates from real monthly net savings, track subscriptions/recurring bills with normalized monthly commitments, pause/resume schedules, and log due payments in one click.
- **Smart Budget Planner**: Monthly allowance limits, category caps, `80%` / `90%` / `100%` alerts, planned-vs-actual bar charts, and historical comparisons.
- **Advanced Analytics & Reports**: Weekly, monthly, and yearly analytics, savings trends, top categories, highest/lowest spending days, filter-matched PDF reports, CSV exports, and print-ready summaries.
- **J.A.R.V.I.S. Voice-Controlled Co-Pilot & AI Assistant**: Interactive HUD visualizer with Web Speech API voice recognition, speech synthesis, natural language expense/budget/navigation actions with confirmation safeguards, and remote Gemini intelligence via Supabase Edge Functions (`gemini-ai`) with deterministic offline fallback.
- **Data Portability & Safe Deletion**: Full JSON account backup export (`Profile`, `Expenses`, `Incomes`, `Budgets`, `Goals`, `Recurring`, `Splits`, and `Receipt Metadata`) plus typed-confirmation (`DELETE`) personal data purge.

---

## Technology Stack

- **Core Web & Build**: HTML5, CSS3, TypeScript / JavaScript, React 18, Vite 6, Tailwind CSS, React Router (`HashRouter`), Recharts, Lucide Icons
- **Voice Interface**: Browser Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition` & `window.speechSynthesis`)
- **Backend & Security**: Supabase (PostgreSQL, Row Level Security, Private Storage with Signed URLs, GoTrue Authentication, Deno Edge Functions)
- **Hosting & CI/CD**: GitHub + Vercel (`dist/` static CDN deployment)

---

## Project Structure

```text
pocketpilot/
├── public/
│   ├── logo.svg                              # App icon served cleanly at /logo.svg
│   └── pocketpilot-single-standalone.html    # Self-contained single-file HTML export
├── src/
│   ├── components/
│   │   ├── auth/ProtectedRoute.tsx           # Authenticated route guard
│   │   ├── common/                           # Modals, ReceiptViewerModal, ConfirmDialog, ConfigBanner
│   │   ├── dashboard/                        # SmartAddCard & memoized charts
│   │   ├── jarvis/JarvisAssistant.tsx        # J.A.R.V.I.S. orb & HUD voice panel
│   │   └── layout/                           # Sidebar, Navbar, MobileNav
│   ├── context/                              # AuthContext, ThemeContext, ToastContext
│   ├── lib/supabase.ts                       # Supabase browser client (publishable/anon key)
│   ├── pages/                                # Landing, Auth, Dashboard, Expenses, Analytics,
│   │                                         # Budget, GoalsAndRecurring, AiChat, Reports,
│   │                                         # FriendsSplit, Settings, Download
│   ├── services/                             # expenseService, incomeService, receiptService,
│   │                                         # goalsService, recurringService, budgetService,
│   │                                         # friendService, analyticsEngine, jarvisEngine,
│   │                                         # voiceService, aiService, aiFinancialEngine
│   ├── types/index.ts                        # Domain TypeScript types & category constants
│   ├── utils/                                # formatters.ts, pdfReport.ts
│   ├── App.tsx                               # Lazy-loaded HashRouter routes
│   ├── index.css                             # Tailwind styles, hero themes & JARVIS animations
│   └── main.tsx                              # React root entrypoint
├── supabase/
│   ├── config.toml                           # Supabase CLI & Edge Function configuration
│   ├── schema.sql                            # Full idempotent SQL schema, RLS & Storage policies
│   ├── migrations/                           # Ordered PostgreSQL & Storage migrations
│   └── functions/gemini-ai/index.ts          # Server-side Gemini Edge Function (JWT verified)
├── .env.example                              # Template environment variables (safe to commit)
├── .gitignore                                # Excludes .env, .vercel, dist/, node_modules/
├── index.html                                # Vite root HTML entrypoint
├── package.json                              # Dependencies & npm scripts
├── vercel.json                               # Vercel Vite framework & SPA fallback rewrite config
├── vite.config.ts                            # Production static build configuration (dist/)
└── vite.config.singlefile.ts                 # Optional single-file inline HTML build config
```

---

## Supabase Setup Instructions

### 1. Database Schema, RLS & Private Receipt Storage
1. Create a project in the [Supabase Dashboard](https://supabase.com/dashboard).
2. Apply [`supabase/schema.sql`](supabase/schema.sql) (or run the SQL migrations in [`supabase/migrations/`](supabase/migrations/) via Supabase CLI).
3. This provisions:
   - **10 RLS-protected user tables**: `profiles`, `expenses`, `incomes`, `category_budgets`, `monthly_budgets`, `friends`, `split_expenses`, `expense_receipts`, `savings_goals`, and `recurring_expenses` (every policy scopes `(select auth.uid()) = user_id` or `id` on `profiles`, revoking `anon` grants).
   - **Private Storage bucket `expense-receipts`**: `5 MB` file cap, MIME restrictions (`image/jpeg`, `image/png`, `application/pdf`), and user-folder-scoped `storage.objects` policies requiring signed URLs (`createSignedUrl`) for preview/download.

### 2. Supabase Edge Functions (Required Server-Side Features)
1. **`gemini-ai` (`supabase/functions/gemini-ai/index.ts`)**:
   - Required to keep `GEMINI_API_KEY` completely server-side while powering remote natural-language responses (`smart-add`, `chat`, `weekly-insights`, `jarvis-intent`).
   - Set the secret and deploy on Supabase:
     ```bash
     npx supabase secrets set GEMINI_API_KEY="your-google-gemini-api-key"
     npx supabase functions deploy gemini-ai
     ```
2. **Optional Admin Auth Deletion (`auth.users`)**:
   - The in-app **Safe Account Data Deletion** workflow clears all database rows, Storage receipt files, and browser caches via authenticated RLS and signs the user out. Permanently deleting the `auth.users` authentication record itself requires a server-side Edge Function using `SUPABASE_SERVICE_ROLE_KEY` (intentionally excluded from browser/Vercel client bundles).

### 3. Supabase Authentication Redirect URLs
After deploying on Vercel, configure **Authentication → URL Configuration** in your Supabase Dashboard:
- **Site URL**: `https://your-project.vercel.app`
- **Additional Redirect URLs**:
  - `https://your-project.vercel.app`
  - `https://your-project.vercel.app/#/`
  - `https://*-your-scope.vercel.app` *(optional wildcard for Vercel Preview branches)*
  - `http://localhost:5173/` *(for local development)*

---

## Local Development

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and set your public Supabase client keys (never commit `.env`):
   ```env
   VITE_SUPABASE_URL=https://your-project-id.supabase.co
   VITE_SUPABASE_ANON_KEY=your-supabase-publishable-or-anon-key
   VITE_LOOKER_URL=https://lookerstudio.google.com/embed/reporting/...
   ```
3. Run the local dev server:
   ```bash
   npm run dev
   ```
   Visit `http://localhost:5173/`.

---

## Vercel & GitHub Deployment

> **Static Output Note**: PocketPilot's source under `src/` uses React + TypeScript + Tailwind CSS, which Vite compiles cleanly into static HTML, CSS, and JavaScript (`dist/`) with **no Node.js runtime server**. On Vercel, you can either let Vercel auto-build from GitHub or upload a pre-built static bundle (`dist/` or standalone `index.html`) directly without a build step.

### Option A: Automated GitHub + Vercel Deployment (Recommended)
1. Push your repository to GitHub (confirm `.env` is ignored by `.gitignore`).
2. Import the repository at [vercel.com/new](https://vercel.com/new). Vercel automatically reads [`vercel.json`](vercel.json) (`framework: vite`, `buildCommand: npm run build`, `outputDirectory: dist`, SPA rewrite `/(.*) -> /index.html`).
3. Add **Environment Variables** in **Vercel → Project Settings → Environment Variables**:
   - `VITE_SUPABASE_URL` → your Supabase Project URL
   - `VITE_SUPABASE_ANON_KEY` → your Supabase Publishable / Anon Key
   - `VITE_LOOKER_URL` *(optional)*
4. Deploy and update your **Supabase Authentication Redirect URLs** using the checklist above.

### Option B: Zero-Build Static Upload (No Build Step on Host)
- **Full compiled static folder**: Run `npm run build` locally and deploy the static `dist/` folder directly via Vercel CLI (`vercel --prod dist`) or any static CDN.
- **Single-file zero-build HTML**: Open **`Deploy & Export`** (`/download`) inside PocketPilot to download a self-contained `index.html` (`dist-single/index.html`) with inline JS & CSS ready for instant static upload.

---

## Security Practices

- **Client Env Hygiene**: Only `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (publishable key), and optional `VITE_LOOKER_URL` are embedded in frontend builds. Never expose `SUPABASE_SERVICE_ROLE_KEY` or `GEMINI_API_KEY` in `VITE_*` variables or `.env` commits.
- **Database & Storage Isolation**: All 10 PostgreSQL tables enforce RLS (`(select auth.uid()) = user_id`), and private Storage receipts (`expense-receipts`) use short-lived signed URLs rather than public object URLs.
- **XSS & Formula Guards**: No HTML injection sinks, receipt MIME & size enforcement (`5 MB`), and CSV formula-injection neutralization.
