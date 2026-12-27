-- Phase 5: Claim reservation, guarded edit commit, media registration, and session termination RPCs.

create or replace function public.set_claim(
  p_room_id uuid,
  p_session_id uuid,
  p_item_id text,
  p_slot smallint,
  p_acquire boolean
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_room public.rooms%rowtype;
  v_holder uuid;
begin
  select * into v_room from public.rooms where id = p_room_id for update;
  if not found or not v_room.multiplayer_enabled or v_room.session_id is distinct from p_session_id then
    raise exception 'Session ended';
  end if;
  if not exists (select 1 from public.room_members where room_id = p_room_id and user_id = v_uid) then
    raise exception 'Not a room member';
  end if;
  if extract(epoch from (now() - coalesce(v_room.last_host_seen, now()))) > 15 then
    raise exception 'Host unreachable; edits are paused';
  end if;

  delete from public.room_claims where room_id = p_room_id and expires_at <= now();
  if not p_acquire then
    delete from public.room_claims
    where room_id = p_room_id and item_id = p_item_id and slot = p_slot and user_id = v_uid;
    return jsonb_build_object('ok', true);
  end if;

  select user_id into v_holder from public.room_claims
  where room_id = p_room_id and item_id = p_item_id and slot = p_slot;
  if v_holder is not null and v_holder <> v_uid then
    raise exception 'Reserved by your partner';
  end if;

  insert into public.room_claims (room_id, item_id, slot, user_id, expires_at)
  values (p_room_id, p_item_id, p_slot, v_uid, now() + interval '20 seconds')
  on conflict (room_id, item_id, slot) do update
    set user_id = v_uid, expires_at = excluded.expires_at;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.apply_edit(p_envelope jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_room_id uuid := (p_envelope->>'roomId')::uuid;
  v_session_id uuid := (p_envelope->>'sessionId')::uuid;
  v_op_id uuid := (p_envelope->>'operationId')::uuid;
  v_expected bigint := (p_envelope->>'expectedRevision')::bigint;
  v_kind text := coalesce(p_envelope->>'kind', 'edit');
  v_target text := p_envelope->>'targetId';
  v_next_snapshot jsonb := p_envelope->'snapshot';
  v_room public.rooms%rowtype;
  v_existing bigint;
  v_new_rev bigint;
begin
  select * into v_room from public.rooms where id = v_room_id for update;
  if not found or not v_room.multiplayer_enabled or v_room.session_id is distinct from v_session_id then
    raise exception 'Session ended';
  end if;
  if not exists (select 1 from public.room_members where room_id = v_room_id and user_id = v_uid) then
    raise exception 'Not a room member';
  end if;
  if extract(epoch from (now() - coalesce(v_room.last_host_seen, now()))) > 15 then
    raise exception 'Host unreachable; edits are paused';
  end if;

  -- Idempotent retry receipt check before revision check.
  select revision into v_existing from public.room_operations
  where room_id = v_room_id and session_id = v_session_id and operation_id = v_op_id;
  if v_existing is not null then
    return jsonb_build_object('operationId', v_op_id, 'revision', v_existing, 'snapshot', v_room.data);
  end if;

  if v_room.revision <> v_expected then
    return jsonb_build_object('stale', true, 'revision', v_room.revision, 'snapshot', v_room.data);
  end if;

  delete from public.room_claims where room_id = v_room_id and expires_at <= now();
  if v_target is not null and exists (
    select 1 from public.room_claims
    where room_id = v_room_id and item_id = v_target and user_id <> v_uid
  ) then
    raise exception 'Item is currently in use by your partner';
  end if;

  v_new_rev := v_room.revision + 1;
  update public.rooms
  set data = v_next_snapshot,
      name = coalesce(v_next_snapshot->>'name', v_room.name),
      revision = v_new_rev,
      updated_at = now()
  where id = v_room_id;

  insert into public.room_operations (room_id, session_id, operation_id, actor_id, revision, kind, target_id, changes)
  values (v_room_id, v_session_id, v_op_id, v_uid, v_new_rev, v_kind, v_target, coalesce(p_envelope->'changes', '{}'::jsonb));

  if v_target is not null then
    delete from public.room_claims
    where room_id = v_room_id and item_id = v_target and slot = 0 and user_id = v_uid;
  end if;

  return jsonb_build_object('stale', false, 'operationId', v_op_id, 'revision', v_new_rev, 'snapshot', v_next_snapshot);
end;
$$;

create or replace function public.register_photo(p_photo_id uuid, p_room_id uuid, p_object_path text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_expected text := p_room_id::text || '/' || v_uid::text || '/' || p_photo_id::text || '.jpg';
begin
  if v_uid is null or p_object_path <> v_expected then raise exception 'Invalid photo path'; end if;
  if not exists (
    select 1 from public.rooms r
    where r.id = p_room_id and (
      r.owner_id = v_uid or (
        r.multiplayer_enabled = true
        and exists (select 1 from public.room_members m where m.room_id = r.id and m.user_id = v_uid)
      )
    )
  ) then
    raise exception 'Unauthorized room media access';
  end if;
  insert into public.room_photos (id, room_id, uploader_id, object_path)
  values (p_photo_id, p_room_id, v_uid, p_object_path)
  on conflict (id) do nothing;
  return jsonb_build_object('photoId', p_photo_id, 'objectPath', p_object_path);
end;
$$;

create or replace function public.leave_room(p_room_id uuid, p_session_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  delete from public.room_claims where room_id = p_room_id and user_id = v_uid;
  delete from public.room_members where room_id = p_room_id and user_id = v_uid and role = 'guest';
  update public.rooms set session_id = gen_random_uuid()
  where id = p_room_id and multiplayer_enabled = true and session_id = p_session_id;
end;
$$;

create or replace function public.kick_guest(p_room_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_code text := public.random_join_code();
  v_session uuid := gen_random_uuid();
begin
  if not exists (select 1 from public.rooms where id = p_room_id and owner_id = v_uid) then
    raise exception 'Only the host can remove a guest';
  end if;
  delete from public.room_members where room_id = p_room_id and role = 'guest';
  update public.rooms set session_id = v_session, join_code = v_code, updated_at = now()
  where id = p_room_id and multiplayer_enabled = true;
  return jsonb_build_object('sessionId', v_session, 'joinCode', v_code);
end;
$$;

create or replace function public.end_session(p_room_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_room public.rooms%rowtype;
begin
  select * into v_room from public.rooms where id = p_room_id and owner_id = v_uid for update;
  if not found then raise exception 'Only the host can end sharing'; end if;
  delete from public.room_claims where room_id = p_room_id;
  delete from public.room_members where room_id = p_room_id;
  update public.rooms
  set multiplayer_enabled = false, join_code = null, session_id = null, updated_at = now()
  where id = p_room_id;
  return jsonb_build_object('revision', v_room.revision, 'snapshot', v_room.data);
end;
$$;

grant execute on function
  public.set_claim(uuid, uuid, text, smallint, boolean),
  public.apply_edit(jsonb),
  public.register_photo(uuid, uuid, text),
  public.leave_room(uuid, uuid),
  public.kick_guest(uuid),
  public.end_session(uuid)
to authenticated;
