# UK Trade & Project Cost Estimator

An automated programmatic-SEO site of UK home-improvement cost calculators. Every `/costs/[slug]` page has a live
calculator (project size, Budget/Standard/Premium materials, UK region), an itemised breakdown (materials, labour,
waste disposal, VAT), a "what affects the price" checklist, questions to ask a tradesperson, and FAQs.

Two scheduled workers keep the site growing with no manual work:

| Worker | Schedule (UTC) | What it does |
|---|---|---|
| `/api/cron/scout` | Mondays 05:00 | One Claude call proposes 14 candidate topics. Duplicates are removed by slug and by near-duplicate title, and up to **10** are queued as `pending`. |
| `/api/cron/builder` | Daily 06:00 | Claims up to **3** `pending` topics (`retry_count < 2`), generates each guide with Claude structured outputs, validates it with Zod, then publishes it. Any failure consumes a retry. After 2 failures the topic is parked as `failed`. |

## Stack

- Next.js 15 (App Router, TypeScript, Tailwind CSS v4), ISR pages that are revalidated when a guide is published
- Supabase Postgres (queue, guides, logs) with RLS. Server code uses the service role.
- Anthropic API, model `claude-haiku-5-5`. Claude 3.5 Haiku was retired on 19 Feb 2026 and now returns 404. Haiku 5.5 is its current replacement at $0.10 / $0.50 per million input/output tokens.
- Zod for runtime validation. The API's structured-output schema guarantees the JSON shape. Local refinements (breakdown shares sum to 100, every UK region present, price ranges plausible, required cost buckets present) reject anything malformed before it reaches the database.

## Safety guardrails (no runaway loops or spend)

- `MAX_DAILY_PAGES = 3`, `MAX_ITEMS_PER_RUN = 3` and `MAX_DAILY_TOKENS = 200,000` are compile-time constants in
  `src/lib/guardrails.ts`, so env vars cannot raise them.
- The 3-per-day cap is **also** enforced inside Postgres (`claim_pending_topics`), behind an advisory lock. Even overlapping or manual runs cannot publish more than 3 guides per UTC day.
- The scout runs at most once every 144 hours and does nothing while 40 or more topics are already pending.
- Each request is one bounded pass: one SDK retry, a 100 s timeout, and Vercel `maxDuration` limits. No worker calls this app's own URLs, uses webhooks or loops waiting for work, so one run can never trigger another.
- Every run, skip and failure is written to `system_logs`, along with the tokens used.

## Project structure

```
supabase/
  migrations/001_init.sql   tables, constraints, RLS, queue functions
  seed.sql                  15 starter topics
src/
  app/
    page.tsx                directory: popular calculators, search, trade filter
    costs/[slug]/page.tsx   guide page: SEO metadata and JSON-LD (FAQPage, BreadcrumbList)
    api/cron/scout/route.ts
    api/cron/builder/route.ts
    sitemap.ts, robots.ts
  components/               CostCalculator, BreakdownTable, GuideDirectory, GuideCard, MonetizationSlot
  lib/
    schemas.ts              Zod schemas (Claude output and DB rows)
    pricing.ts              pure estimate maths shared by server and client
    prompts.ts, anthropic.ts, guardrails.ts, guides.ts, monetization.ts, ...
    workers/scout.ts, workers/builder.ts
scripts/                    unit tests and a sample guide fixture
vercel.json                 cron schedules and function limits
```

## Setup and deployment checklist

### 1. Install

```bash
cd uk-cost-estimator
```

```bash
npm install
```

```bash
cp .env.example .env.local
```

### 2. Environment variables (`.env.local`)

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
ANTHROPIC_API_KEY=sk-ant-your-key
CRON_SECRET=a-long-random-string-at-least-16-chars
NEXT_PUBLIC_SITE_URL=https://your-domain.co.uk
NEXT_PUBLIC_MONETIZATION_MODE=disabled
```

Generate a cron secret:

```bash
openssl rand -hex 32
```

Monetization options (`NEXT_PUBLIC_*` values are inlined at build time, so redeploy after changing them):

- `disabled` (default): renders nothing.
- `affiliate`: also set `NEXT_PUBLIC_AFFILIATE_URL` (https), optionally `NEXT_PUBLIC_AFFILIATE_LABEL`. The link gets `rel="sponsored nofollow"`.
- `stripe`: also set `NEXT_PUBLIC_STRIPE_PAYMENT_LINK` (https), optionally `NEXT_PUBLIC_STRIPE_PRODUCT_LABEL`.

If a mode is set without a valid https URL, the slot stays hidden.

### 3. Database (Supabase CLI)

```bash
npx supabase login
```

```bash
npx supabase link --project-ref your-project-ref
```

```bash
npx supabase db push --include-seed
```

Without the CLI, paste `supabase/migrations/001_init.sql` and then `supabase/seed.sql` into the Supabase SQL Editor and run them.

### 4. Run locally and test

```bash
npm run dev
```

```bash
npm test
```

Trigger the workers with the same header that Vercel Cron sends:

```bash
curl -s -H "Authorization: Bearer $(grep ^CRON_SECRET .env.local | cut -d= -f2)" http://localhost:3000/api/cron/builder
```

```bash
curl -s -H "Authorization: Bearer $(grep ^CRON_SECRET .env.local | cut -d= -f2)" http://localhost:3000/api/cron/scout
```

A second builder call on the same day returns `{"status":"skipped","reason":"Daily page cap reached (3/3)"}`.
Check the results in Supabase:

```sql
select worker_name, status, tokens_used, topic_slug, error_message, created_at from system_logs order by id desc limit 20;
select slug, status, retry_count, last_error from topic_queue order by updated_at desc;
```

### 5. Deploy to Vercel

```bash
npm i -g vercel
```

```bash
vercel link
```

Add each variable to Production. Each command prompts for its value:

```bash
vercel env add NEXT_PUBLIC_SUPABASE_URL production
```

```bash
vercel env add SUPABASE_SERVICE_ROLE_KEY production
```

```bash
vercel env add ANTHROPIC_API_KEY production
```

```bash
vercel env add CRON_SECRET production
```

```bash
vercel env add NEXT_PUBLIC_SITE_URL production
```

```bash
vercel env add NEXT_PUBLIC_MONETIZATION_MODE production
```

```bash
vercel --prod
```

Vercel registers the crons from `vercel.json` automatically on production deploys, and sends `CRON_SECRET` as the bearer token.
On the Hobby plan, crons run once a day at most, which fits both schedules here. Then submit `https://your-domain/sitemap.xml` in Google Search Console.

## Operations

- **Retry a failed topic:** `update topic_queue set status='pending', retry_count=0, last_error=null where slug='...';`
- **Add topics by hand:** insert rows into `topic_queue` with a category from `src/lib/categories.ts`.
- **Remove a guide:** delete it from `cost_guides`. The page returns 404 after its next revalidation (at most 1 hour).
