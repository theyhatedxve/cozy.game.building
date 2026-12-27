-- Phase 5: Co-op schema, constraints, private storage bucket, and RLS policies.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(trim(display_name)) between 1 and 32),
  cursor_color text not null check (cursor_color ~* '^#[0-9a-f]{6}$'),
  appearance jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.rooms (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 48),
  data jsonb not null default '{}'::jsonb,
  revision bigint not null default 0 check (revision >= 0),
  multiplayer_enabled boolean not null default false,
  session_id uuid,
  join_code text check (join_code is null or join_code ~ '^[A-Z0-9]{6}$'),
  last_host_seen timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists rooms_owner_id_idx on public.rooms(owner_id);
create unique index if not exists rooms_active_join_code_idx
  on public.rooms(join_code)
  where multiplayer_enabled = true and join_code is not null;

create table if not exists public.room_members (
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('host', 'guest')),
  joined_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  primary key (room_id, user_id),
  unique (room_id, role)
);

create index if not exists room_members_user_id_idx on public.room_members(user_id);

create table if not exists public.room_claims (
  room_id uuid not null references public.rooms(id) on delete cascade,
  item_id text not null check (char_length(item_id) between 1 and 64),
  slot smallint not null check (slot between 0 and 2),
  user_id uuid not null,
  expires_at timestamptz not null,
  primary key (room_id, item_id, slot),
  foreign key (room_id, user_id) references public.room_members(room_id, user_id) on delete cascade
);

create table if not exists public.room_photos (
  id uuid primary key,
  room_id uuid not null references public.rooms(id) on delete cascade,
  uploader_id uuid not null references auth.users(id) on delete cascade,
  object_path text not null unique,
  created_at timestamptz not null default now()
);

create index if not exists room_photos_room_id_idx on public.room_photos(room_id);

create table if not exists public.room_operations (
  room_id uuid not null references public.rooms(id) on delete cascade,
  session_id uuid not null,
  operation_id uuid not null,
  actor_id uuid not null references auth.users(id) on delete cascade,
  revision bigint not null,
  kind text not null,
  target_id text,
  changes jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  primary key (room_id, session_id, operation_id)
);

-- Private bucket for compressed frame photos (max 1 MiB, JPEG only).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('room-photos', 'room-photos', false, 1048576, array['image/jpeg'])
on conflict (id) do update
  set public = false,
      file_size_limit = 1048576,
      allowed_mime_types = array['image/jpeg'];

-- Strict Row-Level Security: direct table writes are denied; mutations run via RPCs.
alter table public.profiles enable row level security;
alter table public.rooms enable row level security;
alter table public.room_members enable row level security;
alter table public.room_claims enable row level security;
alter table public.room_photos enable row level security;
alter table public.room_operations enable row level security;

revoke all on public.profiles, public.rooms, public.room_members,
  public.room_claims, public.room_photos, public.room_operations from anon, authenticated;

grant select on public.profiles to authenticated;
grant select on public.room_photos to authenticated;

create policy profiles_select_own on public.profiles
  for select to authenticated
  using (id = auth.uid());

create policy room_photos_select_member on public.room_photos
  for select to authenticated
  using (
    exists (
      select 1 from public.rooms r
      where r.id = room_photos.room_id
        and (
          r.owner_id = auth.uid()
          or (
            r.multiplayer_enabled = true
            and exists (
              select 1 from public.room_members m
              where m.room_id = r.id and m.user_id = auth.uid()
            )
          )
        )
    )
  );

-- Storage policies for private bucket room-photos/{room}/{user}/{photo}.jpg
create policy storage_room_photos_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'room-photos'
    and split_part(name, '/', 2) = auth.uid()::text
    and split_part(name, '/', 3) like '%.jpg'
    and exists (
      select 1 from public.rooms r
      where r.id::text = split_part(name, '/', 1)
        and (
          r.owner_id = auth.uid()
          or (
            r.multiplayer_enabled = true
            and exists (
              select 1 from public.room_members m
              where m.room_id = r.id and m.user_id = auth.uid()
            )
          )
        )
    )
  );

create policy storage_room_photos_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'room-photos'
    and exists (
      select 1 from public.rooms r
      where r.id::text = split_part(name, '/', 1)
        and (
          r.owner_id = auth.uid()
          or (
            r.multiplayer_enabled = true
            and exists (
              select 1 from public.room_members m
              where m.room_id = r.id and m.user_id = auth.uid()
            )
          )
        )
    )
  );
