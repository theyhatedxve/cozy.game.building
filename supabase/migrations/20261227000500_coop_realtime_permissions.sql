begin;

-- A private channel is tied to the current session of one shared room.
create or replace function public.can_use_room_realtime(p_topic text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.rooms r
    join public.room_members m on m.room_id = r.id
    where m.user_id = (select auth.uid())
      and r.multiplayer_enabled
      and p_topic = 'room:' || r.id::text || ':' || r.session_id::text
  );
$$;

revoke all on function public.can_use_room_realtime(text) from public, anon, authenticated;
grant execute on function public.can_use_room_realtime(text) to authenticated;

create policy room_members_receive_realtime on realtime.messages
  for select to authenticated
  using (
    extension in ('broadcast', 'presence')
    and (select public.can_use_room_realtime(realtime.topic()))
  );

create policy room_members_send_realtime on realtime.messages
  for insert to authenticated
  with check (
    extension in ('broadcast', 'presence')
    and (select public.can_use_room_realtime(realtime.topic()))
  );

commit;
