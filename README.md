# UGCFlow AI

Create. Collaborate. Convert. A UGC product combining a creator marketplace with an AI-assisted content studio.

## Included in this first scaffold
- Responsive React + TypeScript SaaS dashboard
- Interactive UGC script studio with configurable brief and a clearly labelled local demo fallback
- Creator discovery cards and search
- Campaign draft creation and progress views
- Saved creative library
- Supabase client wiring and initial PostgreSQL schema with RLS starter policies
- GitHub Actions build workflow

## Stack
React 19 · TypeScript · Vite · Lucide · Supabase

## Local development
```bash
npm install
cp .env.example .env
npm run dev
```

## Supabase
Run `supabase/schema.sql` in the Supabase SQL Editor. Add the project URL and anon key to your environment. Configure Auth providers and storage buckets. Review every RLS policy with test accounts before using real customer data.

## AI provider
The UI calls `POST /api/generate`. A local demo draft is shown if the endpoint is not configured. Implement the API server-side with an OpenAI-compatible provider. Keep all private AI credentials on the server; never expose them through Vite `VITE_*` variables.

## Production work still required
Authentication/onboarding, real AI endpoint and usage metering, creator portfolio uploads, campaign applications and invitations, submissions and moderation, messaging, Flutterwave Checkout, server-side transaction verification and signed webhooks, admin role claims, tests, privacy policy and terms. Current dashboard metrics and creator cards are sample/demo content. This scaffold is not yet a production marketplace or a live AI video generator.

## Repository
https://github.com/lawalfataikola123/UGCFlow-AI

## Flutterwave billing
Flutterwave is the payment provider. The Supabase Edge Function implementation is in `supabase/functions/`, with the database migration in `supabase/migrations/202612040001_flutterwave_billing.sql`. Configure the server-side secrets and deploy steps in [supabase/functions/README.md](supabase/functions/README.md). Live checkout remains disabled until a Pro price/currency and Flutterwave credentials are configured. For recurring charges, create a Flutterwave payment plan and set its ID as `FLW_PRO_PAYMENT_PLAN_ID`.
