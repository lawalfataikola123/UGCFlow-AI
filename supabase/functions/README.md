# Flutterwave Edge Functions

Deploy these Supabase Edge Functions from this repository:

- `flutterwave-checkout`: creates a server-priced Flutterwave hosted checkout.
- `flutterwave-verify`: verifies the callback transaction server-side.
- `flutterwave-webhook`: validates the `verif-hash` header and independently verifies successful charges.
- `_shared/flutterwave.ts`: shared authentication, verification and payment activation logic.

## Required Supabase secrets

Set these with the Supabase CLI or Dashboard > Edge Functions > Secrets:

- `FLW_SECRET_KEY`: Flutterwave secret key (never expose it in browser code).
- `FLW_SECRET_HASH`: same webhook secret hash configured in Flutterwave Dashboard.
- `APP_URL`: deployed UGCFlow AI origin, e.g. your Netlify/Vercel URL.
- `UGCFLOW_PRO_AMOUNT`: server-side Pro plan amount.
- `UGCFLOW_PRO_CURRENCY`: currency code, e.g. NGN, USD, GBP or EUR.
- `FLW_PRO_PAYMENT_PLAN_ID`: optional Flutterwave payment-plan ID for recurring billing. Without this, checkout is a one-time payment.
- Supabase supplies `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` to deployed Edge Functions.

## Deploy

Apply `supabase/migrations/202612040001_flutterwave_billing.sql`, then deploy:

```bash
supabase functions deploy flutterwave-checkout
supabase functions deploy flutterwave-verify
supabase functions deploy flutterwave-webhook --no-verify-jwt
```

Set the Flutterwave webhook URL in the Flutterwave Dashboard to:

```
https://YOUR_PROJECT_REF.supabase.co/functions/v1/flutterwave-webhook
```

Enable `charge.completed` and webhook retries. Configure the exact same secret hash in the dashboard and `FLW_SECRET_HASH`.

## Security and activation

The checkout function requires a signed-in Supabase user. Amount and currency come only from server environment configuration, never from browser input. The browser redirect does not activate Pro: the verify function checks the transaction with Flutterwave and compares reference, amount and currency. The webhook repeats server-side verification and is safe to retry. Keep the service-role key and Flutterwave secret key out of all `VITE_*` variables.

Recurring billing requires creating a payment plan in Flutterwave and setting its ID as `FLW_PRO_PAYMENT_PLAN_ID`. Choose the actual amount, currency and billing interval before enabling live checkout.
