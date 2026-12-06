-- Allow a customer to delete their own support messages and an admin to delete any message.
drop policy if exists support_messages_delete on public.support_messages;
create policy support_messages_delete on public.support_messages
for delete to authenticated
using (
  sender_id = auth.uid()
  or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
);
grant delete on public.support_messages to authenticated;
