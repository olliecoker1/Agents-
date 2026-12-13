-- UK Trade & Project Cost Estimator: initial schema.
-- Tables: topic_queue (work queue), cost_guides (published pages), system_logs (worker audit trail).

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Shared enums (kept as CHECK constraints so they are easy to extend later)
-- ---------------------------------------------------------------------------

-- Trade categories. Keep in sync with src/lib/categories.ts.
create or replace function public.is_valid_category(c text)
returns boolean
language sql
immutable
as $$
  select c in (
    'Plumbing', 'Electrical', 'Roofing', 'Extensions', 'Landscaping',
    'Heating', 'Kitchens', 'Bathrooms', 'Flooring', 'Decorating',
    'Windows & Doors', 'Structural & Damp'
  );
$$;

-- ---------------------------------------------------------------------------
-- topic_queue
-- ---------------------------------------------------------------------------
create table if not exists public.topic_queue (
  id             uuid primary key default gen_random_uuid(),
  slug           text not null unique
                   check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 80),
  project_title  text not null check (char_length(project_title) between 5 and 120),
  category       text not null check (public.is_valid_category(category)),
  status         text not null default 'pending'
                   check (status in ('pending', 'processing', 'published', 'failed')),
  retry_count    smallint not null default 0 check (retry_count between 0 and 2),
  last_error     text,
  locked_at      timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index if not exists topic_queue_status_created_idx
  on public.topic_queue (status, created_at);

-- ---------------------------------------------------------------------------
-- cost_guides
-- base_cost_min / base_cost_max are GBP per unit_type, EXCLUDING VAT,
-- at the Standard material tier and the UK national-average regional multiplier (1.00).
-- ---------------------------------------------------------------------------
create table if not exists public.cost_guides (
  id                         uuid primary key default gen_random_uuid(),
  slug                       text not null unique
                               check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title                      text not null,
  meta_description           text not null check (char_length(meta_description) between 50 and 170),
  category                   text not null check (public.is_valid_category(category)),
  base_cost_min              numeric(12, 2) not null check (base_cost_min > 0),
  base_cost_max              numeric(12, 2) not null,
  unit_type                  text not null check (unit_type in (
                               'per sqm', 'per job', 'per linear metre', 'per room', 'per unit', 'per day'
                             )),
  intro                      text not null default '',
  breakdown_json             jsonb not null,
  regional_multipliers_json  jsonb not null,
  checklist_json             jsonb not null,
  faqs_json                  jsonb not null,
  model                      text,
  published_at               timestamptz not null default now(),
  updated_at                 timestamptz not null default now(),
  constraint cost_guides_range_chk check (base_cost_max >= base_cost_min),
  constraint cost_guides_breakdown_is_object check (jsonb_typeof(breakdown_json) = 'object'),
  constraint cost_guides_regions_is_array check (jsonb_typeof(regional_multipliers_json) = 'array'),
  constraint cost_guides_checklist_is_object check (jsonb_typeof(checklist_json) = 'object'),
  constraint cost_guides_faqs_is_array check (jsonb_typeof(faqs_json) = 'array')
);

create index if not exists cost_guides_category_idx on public.cost_guides (category);
create index if not exists cost_guides_published_at_idx on public.cost_guides (published_at desc);

-- ---------------------------------------------------------------------------
-- system_logs
-- ---------------------------------------------------------------------------
create table if not exists public.system_logs (
  id             bigint generated always as identity primary key,
  worker_name    text not null check (worker_name in ('scout', 'builder')),
  status         text not null check (status in ('success', 'failure', 'skipped')),
  tokens_used    integer not null default 0 check (tokens_used >= 0),
  topic_slug     text,
  error_message  text,
  created_at     timestamptz not null default now()
);

create index if not exists system_logs_worker_created_idx
  on public.system_logs (worker_name, created_at desc);

-- ---------------------------------------------------------------------------
-- updated_at maintenance
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists topic_queue_touch on public.topic_queue;
create trigger topic_queue_touch
  before update on public.topic_queue
  for each row execute function public.touch_updated_at();

drop trigger if exists cost_guides_touch on public.cost_guides;
create trigger cost_guides_touch
  before update on public.cost_guides
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Atomic queue claim.
-- Returns up to p_limit pending topics (retry_count < 2), marking them 'processing'.
-- FOR UPDATE SKIP LOCKED makes two overlapping cron invocations claim disjoint rows.
-- Rows stuck in 'processing' for longer than p_stale_minutes (a crashed run) are
-- returned to the queue with one retry consumed, or failed if retries are exhausted.
-- ---------------------------------------------------------------------------
create or replace function public.claim_pending_topics(p_limit integer, p_stale_minutes integer default 30)
returns setof public.topic_queue
language plpgsql
security definer
set search_path = public
as $$
declare
  v_published integer;
  v_inflight  integer;
  v_limit     integer;
begin
  if p_limit is null or p_limit < 1 then
    return;
  end if;

  -- Serialise claims so concurrent invocations cannot both pass the daily cap check.
  perform pg_advisory_xact_lock(hashtext('public.claim_pending_topics'));

  update public.topic_queue
     set status = case when retry_count + 1 >= 2 then 'failed' else 'pending' end,
         retry_count = least(retry_count + 1, 2),
         last_error = 'Recovered from stale processing lock',
         locked_at = null
   where status = 'processing'
     and locked_at < now() - make_interval(mins => p_stale_minutes);

  -- Hard daily cap (MAX_DAILY_PAGES = 3), enforced in the database as well as in app code:
  -- guides already published today (UTC) plus topics currently in flight count against it.
  select count(*) into v_published
    from public.cost_guides
   where published_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc';
  select count(*) into v_inflight
    from public.topic_queue
   where status = 'processing';

  v_limit := least(p_limit, 3, 3 - v_published - v_inflight);
  if v_limit <= 0 then
    return;
  end if;

  return query
  with picked as (
    select q.id
      from public.topic_queue q
     where q.status = 'pending'
       and q.retry_count < 2
     order by q.created_at asc, q.slug asc
     limit v_limit
     for update skip locked
  )
  update public.topic_queue t
     set status = 'processing',
         locked_at = now()
    from picked
   where t.id = picked.id
  returning t.*;
end;
$$;

-- Record a failed attempt: consume a retry; after the 2nd failure the topic is parked as 'failed'.
create or replace function public.fail_topic(p_id uuid, p_error text)
returns public.topic_queue
language sql
security definer
set search_path = public
as $$
  update public.topic_queue
     set retry_count = least(retry_count + 1, 2),
         status = case when retry_count + 1 >= 2 then 'failed' else 'pending' end,
         last_error = left(p_error, 2000),
         locked_at = null
   where id = p_id
  returning *;
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security.
-- Workers use the service role (bypasses RLS). Anonymous clients may only read
-- published guides; the queue and logs are private.
-- ---------------------------------------------------------------------------
alter table public.topic_queue enable row level security;
alter table public.cost_guides enable row level security;
alter table public.system_logs enable row level security;

drop policy if exists "Public read cost guides" on public.cost_guides;
create policy "Public read cost guides"
  on public.cost_guides
  for select
  to anon, authenticated
  using (true);

revoke execute on function public.claim_pending_topics(integer, integer) from public, anon, authenticated;
revoke execute on function public.fail_topic(uuid, text) from public, anon, authenticated;
