-- Davy AI Office Operations v2
-- Apply in Supabase SQL Editor only after reviewing the current project schema.
begin;

alter table public.office_tasks
  add column if not exists priority text not null default 'normal'
    check (priority in ('low','normal','high','critical')),
  add column if not exists accepted_at timestamptz,
  add column if not exists assigned_by text not null default 'human',
  add column if not exists approval_required boolean not null default false,
  add column if not exists approval_status text not null default 'not_required'
    check (approval_status in ('not_required','pending','approved','rejected')),
  add column if not exists approved_by uuid references auth.users(id) on delete set null,
  add column if not exists approved_at timestamptz,
  add column if not exists approval_note text not null default '',
  add column if not exists error_message text not null default '',
  add column if not exists execution_attempt integer not null default 0
    check (execution_attempt >= 0),
  add column if not exists completed_at timestamptz;

create table if not exists public.office_activity_logs (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  task_id uuid references public.office_tasks(id) on delete set null,
  agent text not null default 'Davy AI Manager',
  event_type text not null,
  event_status text not null default 'info',
  message text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists office_activity_user_time_idx
  on public.office_activity_logs(user_id, created_at desc);
create index if not exists office_activity_task_time_idx
  on public.office_activity_logs(task_id, created_at desc);

create table if not exists public.office_meetings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  title text not null check (char_length(trim(title)) between 1 and 180),
  agenda text not null default '',
  status text not null default 'scheduled'
    check (status in ('scheduled','in_progress','completed','cancelled')),
  participants text[] not null default '{}',
  summary text not null default '',
  decisions jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  ended_at timestamptz
);
create index if not exists office_meetings_user_time_idx
  on public.office_meetings(user_id, created_at desc);

create table if not exists public.office_approvals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  task_id uuid not null references public.office_tasks(id) on delete cascade,
  action_type text not null,
  description text not null,
  status text not null default 'pending'
    check (status in ('pending','approved','rejected')),
  requested_by text not null default 'Davy AI Manager',
  decided_by uuid references auth.users(id) on delete set null,
  decision_note text not null default '',
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index if not exists office_approvals_user_status_idx
  on public.office_approvals(user_id, status, created_at desc);

alter table public.office_activity_logs enable row level security;
alter table public.office_meetings enable row level security;
alter table public.office_approvals enable row level security;

grant select, insert on public.office_activity_logs to authenticated;
grant select, insert, update on public.office_meetings to authenticated;
grant select, insert, update on public.office_approvals to authenticated;

drop policy if exists "Users read own office activity" on public.office_activity_logs;
create policy "Users read own office activity" on public.office_activity_logs
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users add own office activity" on public.office_activity_logs;
create policy "Users add own office activity" on public.office_activity_logs
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "Users manage own office meetings" on public.office_meetings;
create policy "Users manage own office meetings" on public.office_meetings
  for all to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users read own office approvals" on public.office_approvals;
create policy "Users read own office approvals" on public.office_approvals
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users request own office approvals" on public.office_approvals;
create policy "Users request own office approvals" on public.office_approvals
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Users decide own office approvals" on public.office_approvals;
create policy "Users decide own office approvals" on public.office_approvals
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create or replace function public.office_log_task_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor uuid;
  ev text;
  msg text;
  payload jsonb;
begin
  actor := coalesce(new.user_id, old.user_id, auth.uid());
  if tg_op = 'INSERT' then
    ev := 'task_created';
    msg := 'Tugas dibuat';
    payload := jsonb_build_object('title', new.title, 'agent', new.agent, 'status', new.status);
  else
    ev := 'task_updated';
    msg := 'Data atau status tugas diperbarui';
    payload := jsonb_build_object(
      'old_status', old.status, 'new_status', new.status,
      'old_execution_status', old.execution_status, 'new_execution_status', new.execution_status,
      'old_agent', old.agent, 'new_agent', new.agent,
      'approval_status', new.approval_status
    );
  end if;
  insert into public.office_activity_logs(user_id, task_id, agent, event_type, event_status, message, details)
  values (actor, coalesce(new.id, old.id), coalesce(new.agent, old.agent, 'Davy AI Manager'), ev, 'info', msg, payload);
  return coalesce(new, old);
end;
$$;

drop trigger if exists office_tasks_audit_trigger on public.office_tasks;
create trigger office_tasks_audit_trigger
after insert or update on public.office_tasks
for each row execute function public.office_log_task_changes();

commit;
