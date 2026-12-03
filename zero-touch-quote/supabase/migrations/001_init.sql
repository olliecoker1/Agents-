-- =============================================================================
-- Zero-Touch Quote & Follow-Up Engine — initial schema
-- =============================================================================
-- Tenancy model:
--   * Each business is owned by one Supabase Auth user (businesses.owner_id).
--   * Dashboard users read their own tenant's data through RLS.
--   * The public intake endpoint, cron processor and webhooks write with the
--     service-role key (which bypasses RLS) after validating input themselves.
--   * The anon role has no policies, so it can read or write nothing.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

-- -----------------------------------------------------------------------------
-- businesses
-- -----------------------------------------------------------------------------
create table public.businesses (
  id                  uuid primary key default gen_random_uuid(),
  owner_id            uuid not null references auth.users (id) on delete cascade,
  name                text not null check (char_length(name) between 1 and 120),
  owner_name          text not null check (char_length(owner_name) between 1 and 120),
  phone               text not null check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  cal_booking_url     text not null check (cal_booking_url ~ '^https://'),
  twilio_from_number  text unique check (twilio_from_number ~ '^\+[1-9][0-9]{7,14}$'),
  -- Per-tenant secret used to verify Cal.com webhook signatures.
  cal_webhook_secret  text not null default encode(extensions.gen_random_bytes(24), 'hex'),
  created_at          timestamptz not null default now()
);

comment on column public.businesses.twilio_from_number is
  'E.164 sender for this tenant. NULL falls back to TWILIO_DEFAULT_FROM / TWILIO_MESSAGING_SERVICE_SID.';

-- -----------------------------------------------------------------------------
-- leads
-- -----------------------------------------------------------------------------
create table public.leads (
  id                     uuid primary key default gen_random_uuid(),
  business_id            uuid not null references public.businesses (id) on delete cascade,
  full_name              text not null check (char_length(full_name) between 1 and 100),
  phone                  text not null check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  postcode               text not null check (char_length(postcode) between 5 and 8),
  job_description        text not null check (char_length(job_description) between 1 and 2000),
  status                 text not null default 'new'
                         check (status in ('new', 'contacted', 'replied', 'booked', 'lost', 'opted_out')),
  qualification_summary  text,
  created_at             timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- messages (full conversation log, including the original web enquiry)
-- -----------------------------------------------------------------------------
create table public.messages (
  id                   uuid primary key default gen_random_uuid(),
  lead_id              uuid not null references public.leads (id) on delete cascade,
  direction            text not null check (direction in ('inbound', 'outbound')),
  channel              text not null check (channel in ('sms', 'whatsapp', 'web')),
  body                 text not null,
  provider_message_id  text unique,
  delivery_status      text not null default 'sent'
                       check (delivery_status in ('received', 'queued', 'sent', 'delivered', 'failed', 'mocked')),
  created_at           timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- follow_ups
-- -----------------------------------------------------------------------------
create table public.follow_ups (
  id             uuid primary key default gen_random_uuid(),
  lead_id        uuid not null references public.leads (id) on delete cascade,
  step_number    smallint not null check (step_number between 1 and 3),
  scheduled_for  timestamptz not null,
  sent_at        timestamptz,
  status         text not null default 'pending'
                 check (status in ('pending', 'processing', 'sent', 'skipped', 'failed')),
  attempts       smallint not null default 0,
  claimed_at     timestamptz,
  last_error     text,
  created_at     timestamptz not null default now(),
  unique (lead_id, step_number)
);

-- -----------------------------------------------------------------------------
-- Indexes
-- -----------------------------------------------------------------------------
create index businesses_owner_id_idx        on public.businesses (owner_id);
create index leads_business_created_idx     on public.leads (business_id, created_at desc);
create index leads_business_status_idx      on public.leads (business_id, status);
create index leads_business_phone_idx       on public.leads (business_id, phone, created_at desc);
create index leads_phone_idx                on public.leads (phone, created_at desc);
create index messages_lead_created_idx      on public.messages (lead_id, created_at);
create index follow_ups_lead_id_idx         on public.follow_ups (lead_id);
create index follow_ups_due_idx             on public.follow_ups (scheduled_for)
  where sent_at is null and status in ('pending', 'processing');

-- -----------------------------------------------------------------------------
-- Ownership helpers (SECURITY DEFINER so policies stay cheap and non-recursive)
-- -----------------------------------------------------------------------------
create or replace function public.owns_business(p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.businesses b
    where b.id = p_business_id and b.owner_id = (select auth.uid())
  );
$$;

create or replace function public.owns_lead(p_lead_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.leads l
    join public.businesses b on b.id = l.business_id
    where l.id = p_lead_id and b.owner_id = (select auth.uid())
  );
$$;

revoke execute on function public.owns_business(uuid) from public, anon;
revoke execute on function public.owns_lead(uuid)     from public, anon;
grant  execute on function public.owns_business(uuid) to authenticated;
grant  execute on function public.owns_lead(uuid)     to authenticated;

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------
alter table public.businesses enable row level security;
alter table public.leads      enable row level security;
alter table public.messages   enable row level security;
alter table public.follow_ups enable row level security;

-- businesses: owners manage their own tenant row.
create policy "owners read their business"
  on public.businesses for select to authenticated
  using (owner_id = (select auth.uid()));

create policy "owners create their business"
  on public.businesses for insert to authenticated
  with check (owner_id = (select auth.uid()));

create policy "owners update their business"
  on public.businesses for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

-- leads: owners read and update (e.g. mark lost) their tenant's leads.
create policy "owners read their leads"
  on public.leads for select to authenticated
  using (public.owns_business(business_id));

create policy "owners update their leads"
  on public.leads for update to authenticated
  using (public.owns_business(business_id))
  with check (public.owns_business(business_id));

-- messages / follow_ups: read-only for owners; writes happen server-side.
create policy "owners read their messages"
  on public.messages for select to authenticated
  using (public.owns_lead(lead_id));

create policy "owners read their follow-ups"
  on public.follow_ups for select to authenticated
  using (public.owns_lead(lead_id));

-- -----------------------------------------------------------------------------
-- Cron claim: atomically hands out due follow-ups so overlapping cron runs
-- never double-send. Rows stuck in 'processing' for 15+ minutes (crashed run)
-- become claimable again.
-- -----------------------------------------------------------------------------
create or replace function public.claim_due_follow_ups(p_limit integer default 50)
returns setof public.follow_ups
language sql
volatile
security definer
set search_path = ''
as $$
  update public.follow_ups f
     set status     = 'processing',
         claimed_at = now(),
         attempts   = f.attempts + 1
   where f.id in (
     select d.id
       from public.follow_ups d
      where d.sent_at is null
        and d.scheduled_for <= now()
        and (
          d.status = 'pending'
          or (d.status = 'processing' and d.claimed_at < now() - interval '15 minutes')
        )
      order by d.scheduled_for
      limit greatest(1, least(p_limit, 200))
      for update skip locked
   )
  returning f.*;
$$;

revoke execute on function public.claim_due_follow_ups(integer) from public, anon, authenticated;
grant  execute on function public.claim_due_follow_ups(integer) to service_role;

-- -----------------------------------------------------------------------------
-- Dashboard stats (SECURITY INVOKER: RLS limits it to the caller's tenant)
-- -----------------------------------------------------------------------------
create or replace function public.dashboard_stats(p_business_id uuid)
returns table (total_leads bigint, booked_calls bigint, follow_ups_queued bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    (select count(*) from public.leads l where l.business_id = p_business_id),
    (select count(*) from public.leads l where l.business_id = p_business_id and l.status = 'booked'),
    (select count(*)
       from public.follow_ups f
       join public.leads l on l.id = f.lead_id
      where l.business_id = p_business_id
        and f.status in ('pending', 'processing'));
$$;

revoke execute on function public.dashboard_stats(uuid) from public, anon;
grant  execute on function public.dashboard_stats(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Realtime: the dashboard listens for changes (RLS still applies per user).
-- -----------------------------------------------------------------------------
alter publication supabase_realtime add table public.leads, public.messages, public.follow_ups;
