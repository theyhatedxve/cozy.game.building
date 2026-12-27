# System design • Ownership and recovery

[Technical plan](TECHNICAL_PLAN.md) · [Operations](API.md) · [Player flows](SCREEN_FLOWS.md)

The workspace starts with a design plan. The target workflow is sign in → open the gallery → create or resume a local space → optionally host a live session → retain the combined result in the host's save. Joining grants temporary access. A guest's character and return position belong to that player.

## Data ownership

| State | Durable authority | When to write |
| --- | --- | --- |
| Solo space and compressed frame images | Host's IndexedDB, partitioned by account and space UUID | Each confirmed edit, including lamp switches |
| Live space | Postgres room snapshot, mirrored to host IndexedDB | Each accepted shared command, including guest edits |
| Character | One profile per account with a local mirror | Gallery Save, queue offline and sync on reconnect |
| Walk checkpoint | Local account + space key, including visited spaces | On view change, periodically while moving, on interaction, exit and background |
| Movement, pose, occupancy, reservations | Live session only | Broadcast movement, renew server reservations and discard on expiry |

Checkpoint stores last safe standing X/Z, facing, pitch and first/third-person choice. At a seat or bed store the nearby approach point. Re-enter standing. Never restore a seat claim. A checkpoint grants no access. The same phone remembers a visited space across new invitations. Cross-device checkpoint sync is outside the proposed v1.

## Room document

Version the baseline JSON in [PLAN.md](PLAN.md). Keep stable UUIDs, name, size, wall/floor colors and texture IDs, lighting, items and updatedAt. Add schemaVersion. In shared storage the row owns ID, name, revision and timestamp. Compose these into the local document on read.

| Item field | Type and invariant |
| --- | --- |
| id, type | Unique UUID within room and known catalog key |
| support | Floor, wall face ID or parent item UUID plus surface ID. No cycles or missing parents. |
| position, rotation | Finite three-number tuple relative to support, yaw in 45° multiples. Wall pieces align to their face. |
| color | Validated palette color or six-digit hex |
| photoId | Nullable UUID for a frame. Resolve locally or through private storage. Never persist a signed URL. |
| lampOn | Boolean for lamps, independent of Day/Sunset/Night |

Store the account, last shared revision, pending session recovery marker and local edit status alongside the document. Keep a previous readable snapshot during upgrades. Reject unknown newer formats without overwriting them.

## Postgres design

All IDs below are UUIDs unless noted. Timestamps are timestamptz. Use primary keys, cascading room-dependent cleanup and explicit checks. Auth users are managed by Supabase.

| Relation | Keys, columns and constraints |
| --- | --- |
| profiles | id PK → auth.users, display_name text, cursor_color text, appearance jsonb, updated_at timestamp with time zone. Appearance holds allowlisted skin tone, hair style/color, outfit and accessory IDs. |
| rooms | id PK, owner_id → auth.users, name text, data jsonb, revision bigint, multiplayer_enabled boolean, session_id nullable UUID, join_code nullable text, last_host_seen timestamptz, updated_at timestamptz. Index owner_id. Unique active six-character code, hidden from guests. |
| room_members | room_id → rooms, user_id → auth.users, role text restricted to host or guest, joined_at timestamptz, last_seen timestamptz. PK (room_id,user_id), unique (room_id,role), index user_id. Host must match owner. |
| room_claims | room_id → rooms, item_id, slot smallint, user_id, expires_at timestamptz. PK (room_id,item_id,slot). Composite FK (room_id,user_id) → room_members. Slot 0 reserves an edit, slots 1–2 hold occupants. |
| room_photos | id PK, room_id → rooms, uploader_id → auth.users, object_path text unique, created_at timestamptz. Index room_id. Private bucket room-photos. |
| room_operations | room_id → rooms, session_id, operation_id, actor_id → auth.users, revision bigint, changes jsonb with before/after values and dependencies. PK (room_id,session_id,operation_id). Keep retry receipts through session recovery. |

Item IDs live inside JSON. Validate references in the same transaction as the edit. Serialize claim and edit decisions with a room row lock. Use server time. Restrict tables by RLS and grants. The [API](API.md) defines narrow procedures for mutations.

## Placement and movement rules

1. Raycast allowed supports. Grid OFF removes the horizontal grid only. Keep contact, room bounds and collision checks. Use rotated footprints and height intervals. Rugs may overlap furniture at floor level.
2. A supported prop follows its parent. Check the entire moved group, including claims, before committing. Require removal or relocation of dependent props before deleting a support. Duplicate into preview with fresh IDs. Reject an invalid drop without altering the save.
3. Keep a valid standing area. Walk with a swept player footprint against walls and solid furniture. Shorten the third-person camera arm near walls. Hide the local body in first person. If a checkpoint is blocked, search nearest clear floor. If none is available, return to Build with guidance.
4. Seat and bed spots are defined per model. Chairs and single beds have one, sofas and double beds two. Claim a reachable spot atomically. Occupancy blocks movement, deletion and other conflicting edits. Stand, mode exit, disconnect or expiry frees the spot. Recheck a clear exit before standing.
5. History records before/after values and affected dependencies per player. Apply inverse or redo only if those values and dependencies still match, claims allow it and the result remains valid. A partner's mug on a newly added desk blocks undoing that desk. A new personal edit clears redo. Reset history on session change.

## Sync and failure rules

- Before hosting, reconcile any unfinished session. Publish the local snapshot against the last known cloud revision and upload referenced media privately. Issue a code only when ready. On divergence preserve both versions for host review. Never choose by device clock.
- Commit a shared edit once per operation ID. Check current membership, session, revision, claims and geometry. Reject stale commands, fetch current state and let the player retry. Mark saved only after acknowledgement. Lost messages trigger snapshot refresh.
- On host loss freeze guest writes immediately on detection. Proposed heartbeat every 5 seconds, stale after 15 seconds. Start the 60-second grace at stale detection. Server rejects writes while stale, resumes only for the same host and session before the deadline and denies expired sessions even without a cleanup job. A guest disconnected locally also pauses and must revalidate before resuming.
- On expiry return the guest to gallery. On kick revoke that guest and rotate the code and channel. On explicit Off end access immediately. Retain committed edits. Host reconnect fetches the final revision and referenced images before clearing recovery status. If offline with uncertain shared edits, preserve a separate local recovery copy rather than overwriting shared progress.
- Restrict photos to owner and current members. A shared frame is visible to the partner and retained by the host. Remove guest caches on exit. Garbage-collect unreferenced uploads after the undo/retry window. Screenshots already saved on a phone cannot be revoked.

**Open for device testing** — exact room dimensions, avatar clearance, grid spacing, asset limits and mobile update frequency. Confirm private storage quotas and background timer behavior before setting final limits.
