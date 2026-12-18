-- Davy AI Office v6 core workspace
-- Applied to Supabase project nvqetzkpbgjnxroibroc on 2026-12-17.
-- RLS: users can only access their own tasks and audit events.

create table if not exists public.office_agents (
  id uuid primary key default gen_random_uuid(),
  agent_key text not null unique,
  display_name text not null,
  department text not null,
  description text not null default '',
  is_enabled boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.office_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 200),
  agent_key text not null default 'manager',
  notes text not null default '',
  status text not null default 'Belum dimulai'
    check (status in ('Belum dimulai','Dalam proses','Menunggu persetujuan','Selesai','Gagal')),
  execution_status text not null default 'Belum dijalankan'
    check (execution_status in ('Belum dijalankan','Queued','Running','Waiting approval','Completed','Failed')),
  execution_result text,
  priority text not null default 'normal'
    check (priority in ('low','normal','high','urgent')),
  approval_status text not null default 'not_required'
    check (approval_status in ('not_required','pending','approved','rejected')),
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  executed_at timestamptz
);

create index if not exists office_tasks_user_created_idx
  on public.office_tasks(user_id, created_at desc);
create index if not exists office_tasks_user_status_idx
  on public.office_tasks(user_id, status, execution_status);

create table if not exists public.office_audit_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  task_id uuid references public.office_tasks(id) on delete set null,
  event_type text not null,
  event_detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists office_audit_user_created_idx
  on public.office_audit_events(user_id, created_at desc);

alter table public.office_agents enable row level security;
alter table public.office_tasks enable row level security;
alter table public.office_audit_events enable row level security;

drop policy if exists "Authenticated users can read enabled office agents" on public.office_agents;
create policy "Authenticated users can read enabled office agents"
  on public.office_agents for select to authenticated
  using (is_enabled = true);

drop policy if exists "Users can read own office tasks" on public.office_tasks;
create policy "Users can read own office tasks"
  on public.office_tasks for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can create own office tasks" on public.office_tasks;
create policy "Users can create own office tasks"
  on public.office_tasks for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own office tasks" on public.office_tasks;
create policy "Users can update own office tasks"
  on public.office_tasks for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own office tasks" on public.office_tasks;
create policy "Users can delete own office tasks"
  on public.office_tasks for delete to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can read own office audit events" on public.office_audit_events;
create policy "Users can read own office audit events"
  on public.office_audit_events for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can create own office audit events" on public.office_audit_events;
create policy "Users can create own office audit events"
  on public.office_audit_events for insert to authenticated
  with check (auth.uid() = user_id);

insert into public.office_agents (agent_key, display_name, department, description)
values
 ('manager','Davy AI Manager','Executive Office','Koordinasi misi, prioritas, dan persetujuan manusia.'),
 ('secretary','AI Secretary','Administration','Administrasi, penjadwalan, dan dokumentasi.'),
 ('marketing','AI Marketing','Marketing','Strategi komunikasi dan pemasaran.'),
 ('sales','AI Sales','Business Development','Dukungan pipeline dan pengembangan bisnis.'),
 ('researcher','AI Researcher','Research','Riset, sintesis literatur, dan analisis bukti.'),
 ('analyst','AI Data Analyst','Data & Analytics','Analisis data, statistik, dan visualisasi.')
on conflict (agent_key) do update set
 display_name = excluded.display_name,
 department = excluded.department,
 description = excluded.description;
