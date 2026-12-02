-- Roster reads run as background jobs so a dropped phone connection doesn't lose them.
create table if not exists public.roster_jobs(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'working' check (status in ('working','done','error')),
  http int, result jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.roster_jobs enable row level security;
revoke all on public.roster_jobs from anon, authenticated;
create index if not exists roster_jobs_user on public.roster_jobs(user_id, created_at desc);

create or replace function public.roster_job_get(p_id uuid)
returns jsonb language sql security definer set search_path to 'public' stable as $$
  select case
    when j.id is null then null
    when j.status = 'working' and j.created_at < now() - interval '6 minutes'
      then jsonb_build_object('status','error','http',504,'result',jsonb_build_object('error','timeout'))
    else jsonb_build_object('status', j.status, 'http', j.http, 'result', j.result) end
  from (select 1) x left join roster_jobs j on j.id = p_id and j.user_id = auth.uid();
$$;
revoke all on function public.roster_job_get(uuid) from public, anon;
grant execute on function public.roster_job_get(uuid) to authenticated;
