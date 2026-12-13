-- Global server-side Gemini Free Tier rate gate.
-- One shared slot across all users, browsers, and devices.
create table if not exists public.office_ai_rate_gate (
  gate_key text primary key,
  next_allowed_at timestamptz not null default '-infinity'::timestamptz,
  updated_at timestamptz not null default now()
);

insert into public.office_ai_rate_gate (gate_key)
values ('global')
on conflict (gate_key) do nothing;

alter table public.office_ai_rate_gate enable row level security;

create or replace function public.office_ai_acquire_slot(
  p_min_interval_seconds integer default 13
)
returns table (
  allowed boolean,
  retry_after_seconds integer,
  next_allowed_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_next timestamptz;
begin
  update public.office_ai_rate_gate
     set next_allowed_at = clock_timestamp()
                            + make_interval(secs => greatest(1, least(p_min_interval_seconds, 60))),
         updated_at = clock_timestamp()
   where gate_key = 'global'
     and next_allowed_at <= clock_timestamp()
   returning office_ai_rate_gate.next_allowed_at into v_next;

  if found then
    return query select true, 0, v_next;
    return;
  end if;

  select g.next_allowed_at
    into v_next
    from public.office_ai_rate_gate g
   where g.gate_key = 'global';

  return query
  select false,
         greatest(1, ceil(extract(epoch from (v_next - clock_timestamp())))::integer),
         v_next;
end;
$$;

revoke all on function public.office_ai_acquire_slot(integer) from public, anon, authenticated;
grant execute on function public.office_ai_acquire_slot(integer) to service_role;
