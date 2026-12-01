-- PocketPilot Migration: Digital Receipt Storage & Metadata + Savings Goals + Recurring Expenses

-- 1. Create Private Storage Bucket for Expense Receipts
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

-- Storage Object RLS Policies (Strictly private folder-per-user isolation)
create policy "Users can view their own expense receipts objects"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'expense-receipts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users can upload their own expense receipts objects"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'expense-receipts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users can update their own expense receipts objects"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'expense-receipts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'expense-receipts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users can delete their own expense receipts objects"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'expense-receipts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- 2. Expense Receipts Metadata Table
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

create policy "Users can view their own expense receipts"
  on public.expense_receipts for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can insert their own expense receipts"
  on public.expense_receipts for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own expense receipts"
  on public.expense_receipts for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own expense receipts"
  on public.expense_receipts for delete
  to authenticated
  using ((select auth.uid()) = user_id);

create index if not exists idx_expense_receipts_user_expense
  on public.expense_receipts(user_id, expense_id);

-- 3. Student Savings Goals Table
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

create policy "Users can view their own savings goals"
  on public.savings_goals for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can insert their own savings goals"
  on public.savings_goals for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own savings goals"
  on public.savings_goals for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own savings goals"
  on public.savings_goals for delete
  to authenticated
  using ((select auth.uid()) = user_id);

create index if not exists idx_savings_goals_user
  on public.savings_goals(user_id, target_date asc);

-- 4. Recurring Expenses & Subscriptions Table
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

create policy "Users can view their own recurring expenses"
  on public.recurring_expenses for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can insert their own recurring expenses"
  on public.recurring_expenses for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own recurring expenses"
  on public.recurring_expenses for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own recurring expenses"
  on public.recurring_expenses for delete
  to authenticated
  using ((select auth.uid()) = user_id);

create index if not exists idx_recurring_expenses_user_due
  on public.recurring_expenses(user_id, next_due_date asc);

-- Explicit Defense-in-Depth Table Permissions
revoke all on public.expense_receipts, public.savings_goals, public.recurring_expenses from anon;
grant select, insert, update, delete on public.expense_receipts, public.savings_goals, public.recurring_expenses to authenticated;
