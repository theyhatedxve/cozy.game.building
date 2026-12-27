-- Phase 5: Narrow transactional RPCs for profiles, sessions, claims, media, and guarded edits.

create or replace function public.random_join_code()
returns text language plpgsql security definer set search_path = public as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  candidate text;
  i int;
begin
  loop
    candidate := '';
    for i in 1..6 loop
      candidate := candidate || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (
      select 1 from public.rooms where multiplayer_enabled = true and join_code = candidate
    );
  end loop;
  return candidate;
end;
$$;

create or replace function public.save_profile(
  p_display_name text,
  p_cursor_color text,
  p_appearance jsonb,
  p_expected_updated_at timestamptz default null
) returns timestamptz language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_now timestamptz := now();
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  insert into public.profiles (id, display_name, cursor_color, appearance, updated_at)
  values (v_uid, trim(p_display_name), p_cursor_color, coalesce(p_appearance, '{}'::jsonb), v_now)
  on conflict (id) do update
    set display_name = excluded.display_name,
        cursor_color = excluded.cursor_color,
        appearance = excluded.appearance,
        updated_at = v_now
    where p_expected_updated_at is null or public.profiles.updated_at = p_expected_updated_at;
  return v_now;
end;
$$;

create or replace function public.prepare_room(p_room_id uuid, p_name text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_room public.rooms%rowtype;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  select * into v_room from public.rooms where id = p_room_id for update;
  if not found then
    insert into public.rooms (id, owner_id, name, revision)
    values (p_room_id, v_uid, trim(p_name), 0)
    returning * into v_room;
  elsif v_room.owner_id <> v_uid then
    raise exception 'Room belongs to another account';
  end if;
  return jsonb_build_object('roomId', v_room.id, 'revision', v_room.revision);
end;
$$;

create or replace function public.start_session(
  p_room_id uuid,
  p_expected_revision bigint,
  p_snapshot jsonb
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_room public.rooms%rowtype;
  v_code text;
  v_session uuid;
  v_rev bigint;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  select * into v_room from public.rooms where id = p_room_id for update;
  if not found then
    insert into public.rooms (id, owner_id, name, data, revision)
    values (p_room_id, v_uid, coalesce(p_snapshot->>'name', 'Room'), p_snapshot, 1)
    returning * into v_room;
  elsif v_room.owner_id <> v_uid then
    raise exception 'Only the host can share this room';
  elsif p_expected_revision is not null and v_room.revision > p_expected_revision then
    return jsonb_build_object(
      'diverged', true,
      'revision', v_room.revision,
      'snapshot', v_room.data
    );
  end if;

  v_code := coalesce(v_room.join_code, public.random_join_code());
  v_session := coalesce(v_room.session_id, gen_random_uuid());
  v_rev := greatest(v_room.revision, 1);

  update public.rooms
  set name = coalesce(p_snapshot->>'name', v_room.name),
      data = p_snapshot,
      revision = v_rev,
      multiplayer_enabled = true,
      session_id = v_session,
      join_code = v_code,
      last_host_seen = now(),
      updated_at = now()
  where id = p_room_id;

  insert into public.room_members (room_id, user_id, role, last_seen)
  values (p_room_id, v_uid, 'host', now())
  on conflict (room_id, role) do update set user_id = v_uid, last_seen = now();

  return jsonb_build_object(
    'diverged', false,
    'roomId', p_room_id,
    'sessionId', v_session,
    'joinCode', v_code,
    'revision', v_rev
  );
end;
$$;

create or replace function public.join_room(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_norm text := upper(trim(coalesce(p_code, '')));
  v_room public.rooms%rowtype;
  v_guest uuid;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  select * into v_room from public.rooms
  where multiplayer_enabled = true and join_code = v_norm
  for update;

  if not found then raise exception 'Invalid or inactive room code'; end if;
  if v_room.owner_id = v_uid then raise exception 'You are already the host of this room'; end if;
  if v_room.last_host_seen is null or now() - v_room.last_host_seen > interval '75 seconds' then
    raise exception 'Host is currently offline';
  end if;

  select user_id into v_guest from public.room_members
  where room_id = v_room.id and role = 'guest';
  if v_guest is not null and v_guest <> v_uid then
    raise exception 'This room already has a guest';
  end if;

  insert into public.room_members (room_id, user_id, role, joined_at, last_seen)
  values (v_room.id, v_uid, 'guest', now(), now())
  on conflict (room_id, user_id) do update set last_seen = now();

  return jsonb_build_object(
    'roomId', v_room.id,
    'sessionId', v_room.session_id,
    'revision', v_room.revision,
    'snapshot', v_room.data
  );
end;
$$;

create or replace function public.read_room(p_room_id uuid, p_session_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_room public.rooms%rowtype;
  v_claims jsonb;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  select * into v_room from public.rooms where id = p_room_id;
  if not found then raise exception 'Room not found'; end if;

  if v_room.owner_id <> v_uid then
    if not v_room.multiplayer_enabled or v_room.session_id is distinct from p_session_id
      or not exists (select 1 from public.room_members where room_id = p_room_id and user_id = v_uid) then
      raise exception 'Session access ended';
    end if;
  end if;

  delete from public.room_claims where room_id = p_room_id and expires_at <= now();
  select coalesce(jsonb_agg(jsonb_build_object('itemId', item_id, 'slot', slot, 'userId', user_id)), '[]'::jsonb)
  into v_claims from public.room_claims where room_id = p_room_id;

  return jsonb_build_object(
    'roomId', v_room.id,
    'sessionId', v_room.session_id,
    'revision', v_room.revision,
    'multiplayerEnabled', v_room.multiplayer_enabled,
    'snapshot', v_room.data,
    'claims', v_claims
  );
end;
$$;

create or replace function public.heartbeat(p_room_id uuid, p_session_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_room public.rooms%rowtype;
  v_role text;
  v_elapsed numeric;
  v_claims jsonb;
  v_guest uuid;
begin
  select * into v_room from public.rooms where id = p_room_id for update;
  if not found or not v_room.multiplayer_enabled then
    raise exception 'Session ended';
  end if;
  select role into v_role from public.room_members where room_id = p_room_id and user_id = v_uid;
  if v_role is null or v_room.session_id is distinct from p_session_id then
    raise exception 'Removed from session';
  end if;

  v_elapsed := extract(epoch from (now() - coalesce(v_room.last_host_seen, now())));
  if v_elapsed > 75 then
    update public.rooms set multiplayer_enabled = false, join_code = null, session_id = null where id = p_room_id;
    delete from public.room_members where room_id = p_room_id;
    raise exception 'Host connection expired';
  end if;

  update public.room_members set last_seen = now() where room_id = p_room_id and user_id = v_uid;
  if v_role = 'host' then
    update public.rooms set last_host_seen = now() where id = p_room_id;
    v_elapsed := 0;
  end if;

  delete from public.room_claims where room_id = p_room_id and expires_at <= now();
  update public.room_claims set expires_at = now() + interval '20 seconds'
  where room_id = p_room_id and user_id = v_uid;

  select user_id into v_guest from public.room_members where room_id = p_room_id and role = 'guest';
  select coalesce(jsonb_agg(jsonb_build_object('itemId', item_id, 'slot', slot, 'userId', user_id)), '[]'::jsonb)
  into v_claims from public.room_claims where room_id = p_room_id;

  return jsonb_build_object(
    'revision', v_room.revision,
    'hostStale', v_elapsed > 15,
    'graceSeconds', greatest(0, ceil(75 - v_elapsed)::int),
    'guestId', v_guest,
    'claims', v_claims
  );
end;
$$;

grant execute on function
  public.save_profile(text, text, jsonb, timestamptz),
  public.prepare_room(uuid, text),
  public.start_session(uuid, bigint, jsonb),
  public.join_room(text),
  public.read_room(uuid, uuid),
  public.heartbeat(uuid, uuid)
to authenticated;
