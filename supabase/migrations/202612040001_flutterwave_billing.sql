alter table public.payments
  add column if not exists provider text not null default 'flutterwave',
  add column if not exists plan text,
  add column if not exists flutterwave_transaction_id text,
  add column if not exists checkout_url text,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

alter table public.subscriptions
  add column if not exists provider text not null default 'flutterwave',
  add column if not exists updated_at timestamptz not null default now();

create unique index if not exists subscriptions_user_id_unique on public.subscriptions(user_id);
create index if not exists payments_provider_reference_idx on public.payments(provider_reference);
create index if not exists payments_user_created_idx on public.payments(user_id, created_at desc);
