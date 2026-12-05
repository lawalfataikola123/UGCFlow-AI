-- Align support-chat RLS with the plan values written by Flutterwave payment verification.
-- Existing subscriptions use pro_monthly and pro_lifetime.
drop policy if exists support_conversations_create_pro on public.support_conversations;
create policy support_conversations_create_pro on public.support_conversations
for insert to authenticated
with check (
  customer_id = auth.uid()
  and exists (
    select 1 from public.subscriptions s
    where s.user_id = auth.uid()
      and s.status = 'active'
      and s.plan in ('pro_monthly','pro_lifetime')
      and (s.current_period_end is null or s.current_period_end > now())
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
              and s.plan in ('pro_monthly','pro_lifetime')
              and (s.current_period_end is null or s.current_period_end > now())
          )
        )
      )
  )
);
