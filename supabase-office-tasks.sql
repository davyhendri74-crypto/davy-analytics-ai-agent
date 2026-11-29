-- Davy AI Office Task Center
-- Run in Supabase SQL Editor for project mfdbaavnikrdqalqqwgj.
create table if not exists public.office_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  title text not null check (char_length(trim(title)) between 1 and 160),
  agent text not null default 'Davy AI Manager',
  status text not null default 'Belum dimulai'
    check (status in ('Belum dimulai','Dalam proses','Selesai')),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.office_tasks enable row level security;
grant select, insert, update, delete on public.office_tasks to authenticated;
drop policy if exists "Users read own office tasks" on public.office_tasks;
create policy "Users read own office tasks" on public.office_tasks
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users create own office tasks" on public.office_tasks;
create policy "Users create own office tasks" on public.office_tasks
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Users update own office tasks" on public.office_tasks;
create policy "Users update own office tasks" on public.office_tasks
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists "Users delete own office tasks" on public.office_tasks;
create policy "Users delete own office tasks" on public.office_tasks
  for delete to authenticated using ((select auth.uid()) = user_id);
create index if not exists office_tasks_user_created_idx
  on public.office_tasks(user_id, created_at desc);
