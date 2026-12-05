-- Pro-only customer support chat. Run this migration in the UGCFlow AI Supabase project.
create table if not exists public.support_conversations (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles(id) on delete cascade,
  subject text not null default 'Customer support',
  status text not null default 'open' check (status in ('open','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.support_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.support_conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 5000),
  created_at timestamptz not null default now()
);
create index if not exists support_conversations_customer_idx
  on public.support_conversations(customer_id, updated_at desc);
create index if not exists support_messages_conversation_idx
  on public.support_messages(conversation_id, created_at);

alter table public.support_conversations enable row level security;
alter table public.support_messages enable row level security;

drop policy if exists support_conversations_read on public.support_conversations;
create policy support_conversations_read on public.support_conversations
for select to authenticated
using (
  customer_id = auth.uid()
  or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
);

drop policy if exists support_conversations_create_pro on public.support_conversations;
create policy support_conversations_create_pro on public.support_conversations
for insert to authenticated
with check (
  customer_id = auth.uid()
  and exists (
    select 1 from public.subscriptions s
    where s.user_id = auth.uid()
      and s.status = 'active'
      and s.plan in ('monthly','lifetime')
      and (s.current_period_end is null or s.current_period_end > now())
  )
);

drop policy if exists support_conversations_admin_update on public.support_conversations;
create policy support_conversations_admin_update on public.support_conversations
for update to authenticated
using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'))
with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

drop policy if exists support_messages_read on public.support_messages;
create policy support_messages_read on public.support_messages
for select to authenticated
using (
  exists (
    select 1 from public.support_conversations c
    where c.id = conversation_id
      and (c.customer_id = auth.uid()
        or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'))
  )
);

drop policy if exists support_messages_send on public.support_messages;
create policy support_messages_send on public.support_messages
for insert to authenticated
with check (
  sender_id = auth.uid()
  and exists (
    select 1 from public.support_conversations c
    where c.id = conversation_id and c.status = 'open'
      and (
        exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
        or (
          c.customer_id = auth.uid()
          and exists (
            select 1 from public.subscriptions s
            where s.user_id = auth.uid()
              and s.status = 'active'
              and s.plan in ('monthly','lifetime')
              and (s.current_period_end is null or s.current_period_end > now())
          )
        )
      )
  )
);

grant select, insert on public.support_conversations to authenticated;
grant update on public.support_conversations to authenticated;
grant select, insert on public.support_messages to authenticated;

-- Enable realtime delivery when the standard Supabase publication exists.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'support_messages'
    ) then
      alter publication supabase_realtime add table public.support_messages;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'support_conversations'
    ) then
      alter publication supabase_realtime add table public.support_conversations;
    end if;
  end if;
end $$;

-- Prevent authenticated users from assigning themselves the admin role.
create or replace function public.protect_profile_role()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if auth.uid() is not null then
    if tg_op = 'INSERT' and new.role = 'admin' then
      raise exception 'Admin role can only be assigned by a trusted administrator.';
    end if;
    if tg_op = 'UPDATE' and new.role is distinct from old.role then
      raise exception 'Profile role changes require a trusted administrator.';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists protect_profile_role_trigger on public.profiles;
create trigger protect_profile_role_trigger
before insert or update of role on public.profiles
for each row execute function public.protect_profile_role();

-- Keep conversation ordering current whenever a message is sent.
create or replace function public.touch_support_conversation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.support_conversations
  set updated_at = now()
  where id = new.conversation_id;
  return new;
end;
$$;
drop trigger if exists touch_support_conversation_trigger on public.support_messages;
create trigger touch_support_conversation_trigger
after insert on public.support_messages
for each row execute function public.touch_support_conversation();
