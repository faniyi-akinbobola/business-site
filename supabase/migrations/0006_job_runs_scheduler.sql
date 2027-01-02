-- Scheduler execution history and per-job overlap protection.
-- The scheduler is external (cron-job.org); this migration deliberately does
-- not install pg_cron/pg_net. Job endpoints claim a run row before doing work
-- and finish it with counts/failures so execution history lives in Supabase,
-- independent of the external scheduler's short retention window.

alter table job_runs
  add column if not exists lease_expires_at timestamptz,
  add column if not exists processed_count int not null default 0,
  add column if not exists failure_count int not null default 0,
  add column if not exists error text;

-- A job may legitimately run more than once in the same minute (manual retry,
-- recovery after a failure), so window_key is descriptive, not unique.
alter table job_runs drop constraint if exists job_runs_job_name_window_key_key;

alter table job_runs drop constraint if exists job_runs_status_check;
alter table job_runs add constraint job_runs_status_check
  check (status in ('running','succeeded','partial','failed','skipped'));

create index if not exists job_runs_job_started_idx
  on job_runs (job_name, started_at desc);
create index if not exists job_runs_running_lease_idx
  on job_runs (job_name, lease_expires_at)
  where status = 'running';

-- Claim one execution slot for a job. Returns the inserted job_runs row, or
-- no row when another unexpired execution of the same job is already running.
-- Independent jobs use different advisory-lock keys and do not block each
-- other. Stale running rows are closed as failed so a crashed/timed-out
-- invocation cannot block recovery forever.
create or replace function public.claim_job_run(
  p_job_name text,
  p_window_key text,
  p_lease_seconds int default 45
) returns setof job_runs
language plpgsql as $$
begin
  perform pg_advisory_xact_lock(hashtext('job_run:' || p_job_name));

  update job_runs
     set status = 'failed',
         finished_at = now(),
         error = coalesce(error, 'lease_expired'),
         detail = detail || jsonb_build_object('recovered_stale_run', true)
   where job_name = p_job_name
     and status = 'running'
     and lease_expires_at is not null
     and lease_expires_at <= now();

  if exists (
    select 1 from job_runs
     where job_name = p_job_name
       and status = 'running'
       and (lease_expires_at is null or lease_expires_at > now())
  ) then
    return;
  end if;

  return query
  insert into job_runs (job_name, window_key, status, lease_expires_at)
  values (
    p_job_name,
    p_window_key,
    'running',
    now() + make_interval(secs => greatest(p_lease_seconds, 1))
  )
  returning *;
end $$;

create or replace function public.finish_job_run(
  p_id uuid,
  p_status text,
  p_processed_count int default 0,
  p_failure_count int default 0,
  p_detail jsonb default '{}'::jsonb,
  p_error text default null
) returns boolean
language plpgsql as $$
declare v_rows int;
begin
  if p_status not in ('succeeded','partial','failed','skipped') then
    raise exception 'invalid job run status: %', p_status;
  end if;

  update job_runs
     set status = p_status,
         processed_count = greatest(coalesce(p_processed_count, 0), 0),
         failure_count = greatest(coalesce(p_failure_count, 0), 0),
         detail = coalesce(p_detail, '{}'::jsonb),
         error = p_error,
         finished_at = now(),
         lease_expires_at = null
   where id = p_id and status = 'running';

  get diagnostics v_rows = row_count;
  return v_rows = 1;
end $$;
