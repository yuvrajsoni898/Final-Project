-- ==============================================================================
-- PocketPilot Supabase Database Schema
-- Tailored for Indian Hostel/PG College Students Monthly Allowance Tracking
-- ==============================================================================

-- 1. Create PROFILES Table
create table if not exists public.profiles (
  id uuid references auth.users on delete cascade primary key,
  name text check (name is null or char_length(trim(name)) <= 80),
  monthly_budget numeric default 6000.00 check (monthly_budget >= 0 and monthly_budget <= 100000000),
  currency text default 'INR' check (currency in ('INR', 'USD', 'EUR', 'GBP')),
  college text check (college is null or char_length(college) <= 120),
  hostel_or_pg text check (hostel_or_pg is null or char_length(hostel_or_pg) <= 120),
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 2. Create EXPENSES Table
create table if not exists public.expenses (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users on delete cascade not null,
  amount numeric not null check (amount > 0 and amount <= 10000000),
  description text not null check (char_length(trim(description)) > 0 and char_length(description) <= 200),
  category text not null check (category in ('Food', 'Travel', 'Study', 'Entertainment', 'Shopping', 'Bills', 'Health', 'Other')),
  payment_method text not null check (payment_method in ('UPI', 'Cash', 'Card')),
  date date not null default current_date,
  notes text check (notes is null or char_length(notes) <= 300),
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Ensure notes column exists if table was previously created
alter table public.expenses add column if not exists notes text;

-- 3. Create CATEGORY_BUDGETS Table (Month-scoped with Unique constraint)
create table if not exists public.category_budgets (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users on delete cascade not null,
  category text not null check (category in ('Food', 'Travel', 'Study', 'Entertainment', 'Shopping', 'Bills', 'Health', 'Other')),
  month_key text not null default to_char(timezone('utc'::text, now()), 'YYYY-MM') check (month_key ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  limit_amount numeric not null check (limit_amount >= 0 and limit_amount <= 100000000),
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null,
  unique (user_id, category, month_key)
);

-- Safe migration for existing category_budgets tables missing month_key or updated unique constraint
alter table public.category_budgets
  add column if not exists month_key text not null default to_char(timezone('utc'::text, now()), 'YYYY-MM');

do $$
begin
  if exists (
    select 1 from pg_constraint
    where conname = 'category_budgets_user_id_category_key'
      and conrelid = 'public.category_budgets'::regclass
  ) then
    alter table public.category_budgets drop constraint category_budgets_user_id_category_key;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'category_budgets_user_category_month_key'
      and conrelid = 'public.category_budgets'::regclass
  ) then
    alter table public.category_budgets
      add constraint category_budgets_user_category_month_key unique (user_id, category, month_key);
  end if;
end $$;

-- 3b. Create MONTHLY_BUDGETS Table (1 budget plan per user per month)
create table if not exists public.monthly_budgets (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users on delete cascade not null,
  month_key text not null check (month_key ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  total_budget numeric not null check (total_budget >= 0 and total_budget <= 100000000),
  notes text check (notes is null or char_length(notes) <= 300),
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null,
  unique (user_id, month_key)
);

-- 4. Enable Row Level Security (RLS) on all tables
alter table public.profiles enable row level security;
alter table public.expenses enable row level security;
alter table public.category_budgets enable row level security;
alter table public.monthly_budgets enable row level security;

-- 5. RLS Policies for PROFILES
drop policy if exists "Users can view their own profile" on public.profiles;
create policy "Users can view their own profile"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "Users can insert their own profile" on public.profiles;
create policy "Users can insert their own profile"
  on public.profiles for insert
  to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- 6. RLS Policies for EXPENSES
drop policy if exists "Users can view their own expenses" on public.expenses;
create policy "Users can view their own expenses"
  on public.expenses for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own expenses" on public.expenses;
create policy "Users can insert their own expenses"
  on public.expenses for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own expenses" on public.expenses;
create policy "Users can update their own expenses"
  on public.expenses for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own expenses" on public.expenses;
create policy "Users can delete their own expenses"
  on public.expenses for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 7. RLS Policies for CATEGORY_BUDGETS
drop policy if exists "Users can view their own category budgets" on public.category_budgets;
create policy "Users can view their own category budgets"
  on public.category_budgets for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own category budgets" on public.category_budgets;
create policy "Users can insert their own category budgets"
  on public.category_budgets for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own category budgets" on public.category_budgets;
create policy "Users can update their own category budgets"
  on public.category_budgets for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 8. Create FRIENDS Table for Roommate / Campus Split
create table if not exists public.friends (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users on delete cascade not null,
  name text not null,
  upi_id text,
  room_or_pg text,
  avatar_color text default '#6366f1',
  phone text,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 9. Create SPLIT_EXPENSES Table with Receipt / Bill Attachment
create table if not exists public.split_expenses (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users on delete cascade not null,
  title text not null,
  total_amount numeric not null check (total_amount > 0),
  category text not null check (category in ('Food', 'Travel', 'Study', 'Entertainment', 'Shopping', 'Bills', 'Health', 'Other')),
  paid_by text not null,
  paid_by_name text not null,
  date date not null default current_date,
  receipt_url text,
  notes text,
  members jsonb not null default '[]'::jsonb,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 10. Enable RLS on FRIENDS and SPLIT_EXPENSES
alter table public.friends enable row level security;
alter table public.split_expenses enable row level security;

-- 11. RLS Policies for FRIENDS
drop policy if exists "Users can manage their own friends" on public.friends;
create policy "Users can manage their own friends"
  on public.friends for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 12. RLS Policies for SPLIT_EXPENSES
drop policy if exists "Users can manage their own split expenses" on public.split_expenses;
create policy "Users can manage their own split expenses"
  on public.split_expenses for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own category budgets" on public.category_budgets;
create policy "Users can delete their own category budgets"
  on public.category_budgets for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 7b. RLS Policies for MONTHLY_BUDGETS
drop policy if exists "Users can view their own monthly budgets" on public.monthly_budgets;
create policy "Users can view their own monthly budgets"
  on public.monthly_budgets for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own monthly budgets" on public.monthly_budgets;
create policy "Users can insert their own monthly budgets"
  on public.monthly_budgets for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own monthly budgets" on public.monthly_budgets;
create policy "Users can update their own monthly budgets"
  on public.monthly_budgets for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own monthly budgets" on public.monthly_budgets;
create policy "Users can delete their own monthly budgets"
  on public.monthly_budgets for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 13. Create INCOMES Table for Allowance, Stipends, Freelance & Savings Tracking
create table if not exists public.incomes (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users on delete cascade not null,
  amount numeric not null check (amount > 0 and amount <= 10000000),
  description text not null check (char_length(trim(description)) > 0 and char_length(description) <= 200),
  source text not null check (source in ('Allowance', 'Stipend', 'Freelance', 'Part-Time', 'Scholarship', 'Gift', 'Refund', 'Other')),
  payment_method text not null check (payment_method in ('UPI', 'Cash', 'Card')),
  date date not null default current_date,
  notes text check (notes is null or char_length(notes) <= 300),
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.incomes enable row level security;

drop policy if exists "Users can view their own incomes" on public.incomes;
create policy "Users can view their own incomes"
  on public.incomes for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own incomes" on public.incomes;
create policy "Users can insert their own incomes"
  on public.incomes for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own incomes" on public.incomes;
create policy "Users can update their own incomes"
  on public.incomes for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own incomes" on public.incomes;
create policy "Users can delete their own incomes"
  on public.incomes for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 8. Indexes for lightning fast queries
create index if not exists idx_expenses_user_date on public.expenses(user_id, date desc);
create index if not exists idx_expenses_category on public.expenses(user_id, category);
create index if not exists idx_incomes_user_date on public.incomes(user_id, date desc);
create index if not exists idx_category_budgets_user on public.category_budgets(user_id, month_key);
create index if not exists idx_monthly_budgets_user on public.monthly_budgets(user_id, month_key desc);
create index if not exists idx_friends_user on public.friends(user_id);
create index if not exists idx_split_expenses_user_date on public.split_expenses(user_id, date desc);

-- 4b. Explicit Schema & Table Permissions (Defense-in-Depth alongside RLS)
revoke all on public.profiles, public.expenses, public.incomes, public.category_budgets, public.monthly_budgets, public.friends, public.split_expenses from anon;
grant select, insert, update, delete on public.profiles, public.expenses, public.incomes, public.category_budgets, public.monthly_budgets, public.friends, public.split_expenses to authenticated;

-- 9. Function and Trigger for Auto-Creating Profile on Signup
create or replace function public.handle_new_user()
returns trigger
set search_path = public
as $$
declare
  raw_user_name text;
  curr_month text;
begin
  curr_month := to_char(timezone('utc'::text, now()), 'YYYY-MM');
  raw_user_name := coalesce(
    new.raw_user_meta_data->>'name',
    split_part(new.email, '@', 1)
  );

  insert into public.profiles (id, name, monthly_budget, currency)
  values (
    new.id,
    raw_user_name,
    6000.00,
    'INR'
  )
  on conflict (id) do update set
    name = excluded.name;

  insert into public.monthly_budgets (user_id, month_key, total_budget)
  values (new.id, curr_month, 6000.00)
  on conflict (user_id, month_key) do nothing;

  -- Seed initial student-friendly category budgets for current month
  insert into public.category_budgets (user_id, category, month_key, limit_amount)
  values
    (new.id, 'Food', curr_month, 2500.00),
    (new.id, 'Travel', curr_month, 800.00),
    (new.id, 'Study', curr_month, 600.00),
    (new.id, 'Entertainment', curr_month, 600.00),
    (new.id, 'Shopping', curr_month, 500.00),
    (new.id, 'Bills', curr_month, 400.00),
    (new.id, 'Health', curr_month, 300.00),
    (new.id, 'Other', curr_month, 300.00)
  on conflict (user_id, category, month_key) do nothing;

  return new;
end;
$$ language plpgsql security definer;

-- Trigger definition
revoke all on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 14. Digital Receipt Storage Bucket & Metadata Table
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'expense-receipts',
  'expense-receipts',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'application/pdf']
)
on conflict (id) do update set
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'application/pdf'];

drop policy if exists "Users can view their own expense receipts objects" on storage.objects;
create policy "Users can view their own expense receipts objects"
  on storage.objects for select to authenticated
  using (bucket_id = 'expense-receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Users can upload their own expense receipts objects" on storage.objects;
create policy "Users can upload their own expense receipts objects"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'expense-receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Users can update their own expense receipts objects" on storage.objects;
create policy "Users can update their own expense receipts objects"
  on storage.objects for update to authenticated
  using (bucket_id = 'expense-receipts' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'expense-receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Users can delete their own expense receipts objects" on storage.objects;
create policy "Users can delete their own expense receipts objects"
  on storage.objects for delete to authenticated
  using (bucket_id = 'expense-receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);

create table if not exists public.expense_receipts (
  id uuid default gen_random_uuid() primary key,
  expense_id uuid references public.expenses(id) on delete cascade not null,
  user_id uuid references auth.users on delete cascade not null,
  storage_path text not null unique,
  original_filename text not null check (char_length(trim(original_filename)) > 0 and char_length(original_filename) <= 255),
  file_type text not null check (file_type in ('image/jpeg', 'image/png', 'application/pdf')),
  file_size bigint not null default 0 check (file_size >= 0 and file_size <= 5242880),
  description text check (description is null or char_length(description) <= 200),
  uploaded_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.expense_receipts enable row level security;
drop policy if exists "Users can view their own expense receipts" on public.expense_receipts;
create policy "Users can view their own expense receipts" on public.expense_receipts for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users can insert their own expense receipts" on public.expense_receipts;
create policy "Users can insert their own expense receipts" on public.expense_receipts for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Users can update their own expense receipts" on public.expense_receipts;
create policy "Users can update their own expense receipts" on public.expense_receipts for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "Users can delete their own expense receipts" on public.expense_receipts;
create policy "Users can delete their own expense receipts" on public.expense_receipts for delete to authenticated using ((select auth.uid()) = user_id);
create index if not exists idx_expense_receipts_user_expense on public.expense_receipts(user_id, expense_id);
create index if not exists idx_expense_receipts_expense_id on public.expense_receipts(expense_id);

-- 15. Student Savings Goals & Recurring Expenses
create table if not exists public.savings_goals (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users on delete cascade not null,
  title text not null check (char_length(trim(title)) > 0 and char_length(title) <= 100),
  category text not null default 'Emergency Fund',
  target_amount numeric not null check (target_amount > 0 and target_amount <= 100000000),
  current_amount numeric not null default 0 check (current_amount >= 0 and current_amount <= 100000000),
  target_date date not null,
  notes text check (notes is null or char_length(notes) <= 300),
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.savings_goals enable row level security;
drop policy if exists "Users can view their own savings goals" on public.savings_goals;
create policy "Users can view their own savings goals" on public.savings_goals for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users can insert their own savings goals" on public.savings_goals;
create policy "Users can insert their own savings goals" on public.savings_goals for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Users can update their own savings goals" on public.savings_goals;
create policy "Users can update their own savings goals" on public.savings_goals for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "Users can delete their own savings goals" on public.savings_goals;
create policy "Users can delete their own savings goals" on public.savings_goals for delete to authenticated using ((select auth.uid()) = user_id);
create index if not exists idx_savings_goals_user on public.savings_goals(user_id, target_date asc);

create table if not exists public.recurring_expenses (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users on delete cascade not null,
  description text not null check (char_length(trim(description)) > 0 and char_length(description) <= 200),
  amount numeric not null check (amount > 0 and amount <= 10000000),
  category text not null check (category in ('Food', 'Travel', 'Study', 'Entertainment', 'Shopping', 'Bills', 'Health', 'Other')),
  payment_method text not null check (payment_method in ('UPI', 'Cash', 'Card')),
  frequency text not null check (frequency in ('weekly', 'monthly', 'yearly')),
  next_due_date date not null,
  is_active boolean not null default true,
  notes text check (notes is null or char_length(notes) <= 300),
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.recurring_expenses enable row level security;
drop policy if exists "Users can view their own recurring expenses" on public.recurring_expenses;
create policy "Users can view their own recurring expenses" on public.recurring_expenses for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users can insert their own recurring expenses" on public.recurring_expenses;
create policy "Users can insert their own recurring expenses" on public.recurring_expenses for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Users can update their own recurring expenses" on public.recurring_expenses;
create policy "Users can update their own recurring expenses" on public.recurring_expenses for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "Users can delete their own recurring expenses" on public.recurring_expenses;
create policy "Users can delete their own recurring expenses" on public.recurring_expenses for delete to authenticated using ((select auth.uid()) = user_id);
create index if not exists idx_recurring_expenses_user_due on public.recurring_expenses(user_id, next_due_date asc);

revoke all on public.expense_receipts, public.savings_goals, public.recurring_expenses from anon;
grant select, insert, update, delete on public.expense_receipts, public.savings_goals, public.recurring_expenses to authenticated;
