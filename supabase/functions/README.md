# Flutterwave billing

UGCFlow AI offers two Pro purchase options:

- **Pro Monthly:** USD $5, charged monthly through a Flutterwave payment plan.
- **Pro Lifetime:** USD $40, charged once. No renewal; the subscription record has no expiry date.

## Supabase Edge Function secrets

Configure in Supabase Dashboard → Edge Functions → Secrets:

- `FLW_SECRET_KEY`: Flutterwave secret key.
- `FLW_SECRET_HASH`: webhook secret hash, matching the Flutterwave Dashboard.
- `FLW_MONTHLY_PAYMENT_PLAN_ID`: ID of a Flutterwave payment plan configured for USD 5, billed monthly.
- `UGCFLOW_MONTHLY_AMOUNT`: `5` (default).
- `UGCFLOW_LIFETIME_AMOUNT`: `40` (default).
- `UGCFLOW_CURRENCY`: `USD` (default).
- `APP_URL`: deployed UGCFlow AI origin.
- Supabase supplies `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY`.

Create the $5 USD monthly payment plan in Flutterwave first, then set its plan ID as `FLW_MONTHLY_PAYMENT_PLAN_ID`. Lifetime checkout deliberately does not send a payment-plan ID.

## Deploy

Apply `supabase/migrations/202612040001_flutterwave_billing.sql`, then deploy:

```bash
supabase functions deploy flutterwave-checkout
supabase functions deploy flutterwave-verify
supabase functions deploy flutterwave-webhook --no-verify-jwt
```

Set the Flutterwave webhook URL to `https://YOUR_PROJECT_REF.supabase.co/functions/v1/flutterwave-webhook`, subscribe to `charge.completed`, and set the matching webhook secret hash.

The checkout amount and currency are server-controlled. Pro access is granted only after the backend verifies the transaction directly with Flutterwave and checks the reference, amount and currency. Never put Flutterwave secrets or the Supabase service-role key in browser variables.
