-- UGCFlow AI initial schema. Run in Supabase SQL Editor.
create extension if not exists pgcrypto;
create type public.app_role as enum ('brand','creator','admin');
create type public.campaign_status as enum ('draft','open','in_progress','review','completed','cancelled');
create table public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 role public.app_role not null default 'brand',
 full_name text not null default '',
 avatar_url text,
 bio text,
 country text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table public.brand_profiles (
 user_id uuid primary key references public.profiles(id) on delete cascade,
 company_name text not null default '',
 website text,
 industry text,
 created_at timestamptz not null default now()
);
create table public.creator_profiles (
 user_id uuid primary key references public.profiles(id) on delete cascade,
 display_name text not null default '',
 niche text[] not null default '{}',
 languages text[] not null default '{}',
 platforms text[] not null default '{}',
 starting_rate numeric(10,2) not null default 0 check(starting_rate >= 0),
 portfolio_urls text[] not null default '{}',
 verified boolean not null default false,
 created_at timestamptz not null default now()
);
create table public.campaigns (
 id uuid primary key default gen_random_uuid(),
 brand_id uuid not null references public.profiles(id) on delete cascade,
 title text not null,
 brief text not null default '',
 objective text,
 platforms text[] not null default '{}',
 budget numeric(12,2) check(budget is null or budget >= 0),
 status public.campaign_status not null default 'draft',
 deadline date,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table public.campaign_applications (
 id uuid primary key default gen_random_uuid(),
 campaign_id uuid not null references public.campaigns(id) on delete cascade,
 creator_id uuid not null references public.profiles(id) on delete cascade,
 message text not null default '',
 proposed_rate numeric(10,2),
 status text not null default 'pending' check(status in ('pending','accepted','rejected','withdrawn')),
 created_at timestamptz not null default now(),
 unique(campaign_id,creator_id)
);
create table public.collaborations (
 id uuid primary key default gen_random_uuid(),
 campaign_id uuid not null references public.campaigns(id) on delete cascade,
 brand_id uuid not null references public.profiles(id) on delete cascade,
 creator_id uuid not null references public.profiles(id) on delete cascade,
 status text not null default 'invited',
 agreed_amount numeric(10,2),
 created_at timestamptz not null default now()
);
create table public.content_submissions (
 id uuid primary key default gen_random_uuid(),
 collaboration_id uuid not null references public.collaborations(id) on delete cascade,
 creator_id uuid not null references public.profiles(id) on delete cascade,
 asset_url text not null,
 caption text,
 revision_note text,
 status text not null default 'submitted' check(status in ('submitted','revision_requested','approved','rejected')),
 created_at timestamptz not null default now()
);
create table public.ai_generations (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id) on delete cascade,
 generation_type text not null,
 input jsonb not null default '{}',
 output text not null,
 created_at timestamptz not null default now()
);
create table public.saved_creators (
 brand_id uuid not null references public.profiles(id) on delete cascade,
 creator_id uuid not null references public.profiles(id) on delete cascade,
 created_at timestamptz not null default now(),
 primary key(brand_id,creator_id)
);
create table public.notifications (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id) on delete cascade,
 title text not null,
 body text not null default '',
 read_at timestamptz,
 created_at timestamptz not null default now()
);
create table public.subscriptions (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id) on delete cascade,
 provider_customer_id text,
 provider_subscription_id text unique,
 plan text not null default 'free',
 status text not null default 'inactive',
 current_period_end timestamptz,
 created_at timestamptz not null default now()
);
create table public.payments (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id) on delete cascade,
 provider_reference text unique,
 amount numeric(12,2) not null check(amount >= 0),
 currency text not null default 'USD',
 status text not null default 'pending',
 created_at timestamptz not null default now()
);
create table public.reports (
 id uuid primary key default gen_random_uuid(),
 reporter_id uuid not null references public.profiles(id) on delete cascade,
 target_type text not null,
 target_id uuid not null,
 reason text not null,
 status text not null default 'open',
 created_at timestamptz not null default now()
);
create index campaigns_brand_created_idx on public.campaigns(brand_id,created_at desc);
create index campaigns_status_idx on public.campaigns(status);
create index applications_creator_idx on public.campaign_applications(creator_id,created_at desc);
create index notifications_user_idx on public.notifications(user_id,created_at desc);
create index ai_generations_user_idx on public.ai_generations(user_id,created_at desc);
alter table public.profiles enable row level security;
alter table public.brand_profiles enable row level security;
alter table public.creator_profiles enable row level security;
alter table public.campaigns enable row level security;
alter table public.campaign_applications enable row level security;
alter table public.collaborations enable row level security;
alter table public.content_submissions enable row level security;
alter table public.ai_generations enable row level security;
alter table public.saved_creators enable row level security;
alter table public.notifications enable row level security;
alter table public.subscriptions enable row level security;
alter table public.payments enable row level security;
alter table public.reports enable row level security;
create policy "Profiles are viewable by authenticated users" on public.profiles for select to authenticated using (true);
create policy "Users manage own profile" on public.profiles for all to authenticated using (id=auth.uid()) with check (id=auth.uid());
create policy "Creator profiles are public to signed-in users" on public.creator_profiles for select to authenticated using (true);
create policy "Creators manage own creator profile" on public.creator_profiles for all to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
create policy "Brands manage own brand profile" on public.brand_profiles for all to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
create policy "Campaigns readable by signed-in users" on public.campaigns for select to authenticated using (status='open' or brand_id=auth.uid());
create policy "Brands create own campaigns" on public.campaigns for insert to authenticated with check (brand_id=auth.uid());
create policy "Brands update own campaigns" on public.campaigns for update to authenticated using (brand_id=auth.uid()) with check (brand_id=auth.uid());
create policy "Brands delete own campaigns" on public.campaigns for delete to authenticated using (brand_id=auth.uid());
create policy "Users see own applications" on public.campaign_applications for select to authenticated using (creator_id=auth.uid() or exists(select 1 from public.campaigns c where c.id=campaign_id and c.brand_id=auth.uid()));
create policy "Creators apply as themselves" on public.campaign_applications for insert to authenticated with check (creator_id=auth.uid());
create policy "Users see own collaborations" on public.collaborations for select to authenticated using (brand_id=auth.uid() or creator_id=auth.uid());
create policy "Users see own submissions" on public.content_submissions for select to authenticated using (creator_id=auth.uid() or exists(select 1 from public.collaborations c where c.id=collaboration_id and c.brand_id=auth.uid()));
create policy "Creators submit own content" on public.content_submissions for insert to authenticated with check (creator_id=auth.uid());
create policy "Users manage own AI generations" on public.ai_generations for all to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
create policy "Brands manage saved creators" on public.saved_creators for all to authenticated using (brand_id=auth.uid()) with check (brand_id=auth.uid());
create policy "Users manage own notifications" on public.notifications for all to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
create policy "Users read own subscription" on public.subscriptions for select to authenticated using (user_id=auth.uid());
create policy "Users read own payments" on public.payments for select to authenticated using (user_id=auth.uid());
create policy "Users create reports" on public.reports for insert to authenticated with check (reporter_id=auth.uid());
create policy "Users read own reports" on public.reports for select to authenticated using (reporter_id=auth.uid());
-- Admin-only moderation policies should be added with a trusted server-side role claim before production launch.