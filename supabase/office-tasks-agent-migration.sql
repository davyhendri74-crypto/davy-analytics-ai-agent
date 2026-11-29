-- Davy AI Task Center: add execution fields to existing office_tasks table
-- Safe additive migration; preserves existing tasks and columns.
alter table public.office_tasks
  add column if not exists execution_status text not null default 'Belum dijalankan'
    check (execution_status in ('Belum dijalankan','Dalam antrean','Berjalan','Selesai','Gagal')),
  add column if not exists execution_result text not null default '',
  add column if not exists executed_at timestamptz;

create index if not exists office_tasks_user_execution_idx
  on public.office_tasks(user_id, execution_status, created_at desc);

-- Existing RLS policies continue to protect user-owned rows.
