begin;

-- Storage and metadata policies run as the requesting user. Use a narrow
-- membership check so rooms and room_members can stay closed to direct reads.
create or replace function public.can_access_room_photos(p_room_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.rooms r
    where r.id = case
      when p_room_id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then p_room_id::uuid
    end
    and (
      r.owner_id = (select auth.uid())
      or (
        r.multiplayer_enabled
        and exists (
          select 1 from public.room_members m
          where m.room_id = r.id and m.user_id = (select auth.uid())
        )
      )
    )
  );
$$;

revoke all on function public.can_access_room_photos(text) from public, anon, authenticated;
grant execute on function public.can_access_room_photos(text) to authenticated;

alter policy room_photos_select_member on public.room_photos
  using (public.can_access_room_photos(room_id::text));

alter policy storage_room_photos_insert on storage.objects
  with check (
    bucket_id = 'room-photos'
    and split_part(name, '/', 2) = (select auth.uid())::text
    and split_part(name, '/', 3) like '%.jpg'
    and public.can_access_room_photos(split_part(name, '/', 1))
  );

alter policy storage_room_photos_select on storage.objects
  using (
    bucket_id = 'room-photos'
    and public.can_access_room_photos(split_part(name, '/', 1))
  );

commit;
