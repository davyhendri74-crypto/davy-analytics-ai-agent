-- Davy AI Task Center: additive execution metadata for existing office_tasks.
-- Existing task rows are preserved.
alter table public.office_tasks
  add column if not exists execution_status text not null default 'Belum dijalankan',
  add column if not exists execution_result text not null default '',
  add column if not exists executed_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'office_tasks_execution_status_check'
      and conrelid = 'public.office_tasks'::regclass
  ) then
    alter table public.office_tasks
      add constraint office_tasks_execution_status_check
      check (execution_status in ('Belum dijalankan','Dalam antrean','Berjalan','Selesai','Gagal'));
  end if;
end $$;

create index if not exists office_tasks_user_execution_idx
  on public.office_tasks(user_id, execution_status, created_at desc);
