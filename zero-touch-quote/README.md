# Zero-Touch Quote & Follow-Up Engine

Multi-tenant MVP for UK trade businesses. A website enquiry gets an AI-written qualifying SMS within seconds, with the business's Cal.com booking link. If the customer doesn't reply or book, polite nudges go out on day 2, 5 and 10. Replies, bookings and opt-outs stop the nudges automatically.

**Stack:** Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · Supabase (Postgres, Auth, Realtime) · Anthropic `claude-haiku-4-5` · Twilio REST · Vercel Cron

## How it flows

```
Website widget ──POST──▶ /api/leads/[businessId]
                           ├─ validate (UK phone → E.164, postcode, honeypot, 15-min de-dupe)
                           ├─ insert lead (status 'new') + enquiry into messages
                           ├─ insert follow_ups: day 2 / 5 / 10 (moved into 09:00–20:00 UK, Mon–Sat)
                           └─ after(): Claude writes SMS (≤320 chars, GSM-7) → Twilio → status 'contacted'

Vercel Cron (every 15 min) ──▶ /api/cron/follow-ups
                           └─ claim_due_follow_ups() (FOR UPDATE SKIP LOCKED) → Claude nudge → Twilio → mark sent

Customer replies ──▶ /api/webhooks/twilio/inbound   → log, status 'replied', cancel nudges, AI summary, ping owner
Customer books   ──▶ /api/webhooks/cal/[businessId] → status 'booked', cancel nudges
Customer "STOP"  ──▶ status 'opted_out', cancel nudges
```

If Claude is unavailable, slow or returns something off-spec, a hand-written UK-English template is sent instead. If Twilio isn't configured, sends are **mocked**: logged to the console and stored with `delivery_status = 'mocked'`.

## Files

| Path | Purpose |
|---|---|
| `supabase/migrations/001_init.sql` | Tables, checks, indexes, RLS, `claim_due_follow_ups`, `dashboard_stats`, realtime |
| `src/app/api/leads/[businessId]/route.ts` | Public CORS intake endpoint for the widget |
| `src/app/api/cron/follow-ups/route.ts` | Follow-up processor (cron) |
| `src/app/api/webhooks/twilio/inbound/route.ts` | Inbound SMS: replies and STOP |
| `src/app/api/webhooks/cal/[businessId]/route.ts` | Cal.com booking webhook, which drives "booked calls" |
| `src/app/dashboard/[businessId]/page.tsx` | Client dashboard (stats, live leads table, conversations, embed code) |
| `src/lib/ai.ts` | Claude prompts, output guard-rails and template fallbacks |
| `src/lib/twilio.ts` | Twilio REST send (with mock mode) and webhook signature check |
| `src/lib/outreach.ts`, `src/lib/follow-up-processor.ts` | First contact, scheduling, nudge processing |
| `src/lib/schedule.ts`, `src/lib/uk.ts`, `src/lib/sms-text.ts` | UK send window, phone/postcode normalising, GSM-7 cleanup |
| `public/widget.js`, `public/widget-example.html` | Embeddable form (Shadow DOM, no dependencies) |
| `src/proxy.ts`, `src/app/login`, `src/app/auth/callback` | Magic-link auth for the dashboard |
| `.env.local.example`, `vercel.json` | Env vars, cron schedule |

## Embed snippet

Paste this where the form should appear. Use a **Custom HTML** block in WordPress, **Embed → Embed HTML** in Wix, or any HTML page:

```html
<div id="ztq-quote-form"></div>
<script src="https://YOUR-APP.vercel.app/widget.js"
        data-business-id="YOUR-BUSINESS-UUID"
        data-target="#ztq-quote-form"
        data-accent="#0e7490"
        async></script>
```

To show a floating "Get a free quote" button on every page instead, leave out `data-target` (WordPress: add it site-wide with a header/footer plugin). The dashboard shows each business its own ready-to-paste snippet.

## Local development

```bash
cp .env.local.example .env.local   # fill in Supabase keys; leave Twilio empty for mock mode
npm install
npm run dev
# trigger the follow-up processor manually (no CRON_SECRET needed in dev):
curl http://localhost:3000/api/cron/follow-ups
```

## Go-live checklist

### 1. Supabase
- [ ] Create a project (**Region: London, eu-west-2**, to keep UK personal data in the UK).
- [ ] Run the migrations: `npx supabase link --project-ref <ref> && npx supabase db push`, or paste `001_init.sql` then `002_grants.sql` into the SQL Editor.
- [ ] **Project Settings → API:** copy the URL, anon/publishable key and service-role key into the env vars.
- [ ] **Authentication → URL Configuration:** set Site URL to your app URL and add `https://YOUR-APP/auth/callback` to Redirect URLs.
- [ ] Onboard each tradesperson: they sign in once at `/login`, so their `auth.users` row exists. Then run:
  ```sql
  insert into public.businesses (owner_id, name, owner_name, phone, cal_booking_url, twilio_from_number)
  select id, 'Smith & Sons Plumbing', 'Dave Smith', '+447700900001',
         'https://cal.com/smith-plumbing/quote', '+447700900100'   -- or NULL to use the shared sender
  from auth.users where email = 'dave@example.co.uk'
  returning id, cal_webhook_secret;
  ```
- [ ] Check that **Database → Publications → supabase_realtime** includes `leads`, `messages` and `follow_ups` (the migration adds them).

### 2. Twilio
- [ ] Buy a UK mobile number (+447…) with SMS capability, either one per business (`businesses.twilio_from_number`) or one shared (`TWILIO_DEFAULT_FROM`). A Messaging Service (`TWILIO_MESSAGING_SERVICE_SID`) also works for the shared sender.
- [ ] Set `TWILIO_ACCOUNT_SID` and `TWILIO_AUTH_TOKEN`. Until both are set, the app runs in mock mode.
- [ ] On each number, set **Messaging → A message comes in** to webhook `POST https://YOUR-APP/api/webhooks/twilio/inbound`.
- [ ] Set `NEXT_PUBLIC_APP_URL` to the exact public URL Twilio calls. Signature validation depends on it.
- [ ] WhatsApp: business-initiated messages need approved Content templates. The code logs WhatsApp replies, but sends by SMS.

### 3. Cal.com
- [ ] Each business creates a short event (e.g. "15-min quote call"). Put its public URL in `cal_booking_url`.
- [ ] Add a **Phone number** question to the booking form (used as a fallback match).
- [ ] **Settings → Developer → Webhooks → New:**
  - Subscriber URL: `https://YOUR-APP/api/webhooks/cal/<business-id>`
  - Events: Booking Created and Booking Rescheduled
  - Secret: the business's `cal_webhook_secret` (shown on its dashboard)
- [ ] The SMS link carries `?metadata[leadId]=…`, so bookings match the exact lead.

### 4. Anthropic
- [ ] Create an API key at console.anthropic.com and set `ANTHROPIC_API_KEY`. Without it, the templates are used.

### 5. Vercel
- [ ] Import the repo and set **Root Directory** to `zero-touch-quote`.
- [ ] Add every variable from `.env.local.example` for Production. Generate `CRON_SECRET` with `openssl rand -hex 32`.
- [ ] `vercel.json` runs the cron every 15 minutes, which **needs the Pro plan**. Hobby allows daily crons only. Alternatively, call the endpoint from Supabase `pg_cron` + `pg_net` with the `Authorization: Bearer <CRON_SECRET>` header.
- [ ] Deploy, then submit a test enquiry via `https://YOUR-APP/widget-example.html` (change its `data-business-id`) and watch it appear live on the dashboard.

### 6. Compliance (UK GDPR / PECR)
- [ ] Add the widget's consent line to the business's privacy notice. Follow-ups include "Reply STOP to opt out", and STOP is honoured automatically.
- [ ] Follow-ups only go out 09:00–20:00 UK time, Monday–Saturday (`src/lib/schedule.ts`).
