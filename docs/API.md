# API • Proposed Supabase contract

[Schema and invariants](SYSTEM_DESIGN.md) · [Release configuration](CI_CD_ROADMAP.md)

No endpoints have been deployed. Paths are relative to `VITE_SUPABASE_URL`. The Android bundle may contain only the project URL and client key `VITE_SUPABASE_ANON_KEY`. A client key is public. Use the signed-in user's JWT for protected calls. Keep service credentials, signing keys and database passwords outside the app.

## Client map

Use supabase-js for Auth, RPC, Storage and Realtime. Proposed modules below are relative to `src/supabase/`. Solo room editing and Walk checkpoints never require a request. Profile changes can sync independently of room sharing.

| Module | Method and path | Input → result and side effects |
| --- | --- | --- |
| auth.ts | POST /auth/v1/signup | Email/password → account and possible confirmation requirement |
| auth.ts | POST /auth/v1/token?grant_type=password | Email/password → authenticated session. SDK handles refresh. |
| auth.ts | POST /auth/v1/logout | Revoke session, clear local login marker and isolate cached account data |
| profile.ts | GET /rest/v1/profiles | Own profile only. Read appearance and display details. |
| profile.ts | POST /rest/v1/rpc/save_profile | Valid appearance, name, color and expected timestamp → upsert caller's profile. Return new timestamp. |
| rooms.ts | POST /rest/v1/rpc/prepare_room | Owner's local UUID and name → create private inactive room if absent. Verify ownership on reuse. Enables media staging. |
| sessions.ts | POST /rest/v1/rpc/start_session | Room ID, expected revision, snapshot → validate owner and media, publish, register host, return session ID, revision and random unique code |
| sessions.ts | POST /rest/v1/rpc/join_room | Normalized six-character code → atomically claim sole guest slot and return session plus snapshot. Rate-limit attempts. |
| rooms.ts | POST /rest/v1/rpc/read_room | Room ID and session ID for guest → authorized snapshot, revision and current claims. Owner may recover inactive room. |
| sessions.ts | POST /rest/v1/rpc/heartbeat | Session ID and room ID → refresh caller liveness, renew valid held claims and return host status, deadline and revision |
| rooms.ts | POST /rest/v1/rpc/set_claim | Room, session, item, slot and acquire/release → reserve or release caller's edit or occupancy spot |
| rooms.ts | POST /rest/v1/rpc/apply_edit | Command envelope → validate and commit one revision, record receipt, release editing claim and notify subscribers |
| sessions.ts | POST /rest/v1/rpc/leave_room | Guest leaves, releases claims and membership. Rotate session channel to protect subsequent activity. |
| sessions.ts | POST /rest/v1/rpc/kick_guest | Owner removes guest, releases guest claims and rotates session ID and code |
| sessions.ts | POST /rest/v1/rpc/end_session | Owner closes sharing, clears code, claims and memberships. Preserve final snapshot and return revision. |
| photos.ts | POST /storage/v1/object/room-photos/{room}/{user}/{photo}.jpg | Upload a new compressed JPEG to an authorized path. Never overwrite another object. |
| photos.ts | POST /rest/v1/rpc/register_photo | Verify path, caller and room access. Create immutable media reference before attaching it to a frame. |
| photos.ts | GET /storage/v1/object/authenticated/room-photos/{room}/{user}/{photo}.jpg | Download through authenticated private Storage policies. Cache only within authorized scope. |

## Command and realtime rules

- Envelope fields are roomId, sessionId, operationId, expectedRevision, kind, targetId where applicable and payload. Derive actor from auth.uid(). Kinds cover add, move, rotate, recolor, duplicate, delete, finish, mood, frame, lamp and guarded inverse/redo. Use a fresh UUID per intent and reuse it on retry.
- Lock room, authorize membership and freshness, check receipt before revision, validate inputs and dependencies, then update the room and receipt together. Return operationId and committed revision. A duplicate returns the previous receipt. Fetch snapshot if the client is behind. For undo verify the caller's original operation and affected values against server history. Store the required inverse and dependency data with the receipt for that session.
- Private Realtime topic `room:<roomId>:<sessionId>`. Broadcast revision changes after commit and send transient motion (position, facing, pose, sequence) at an initial maximum of 10 Hz while moving. Interpolate locally. Use Presence for partner display name, cursor color, appearance and mode. Discard stale sequences. Never trust channel messages to grant access or persist edits.
- On removal or end, stop publishing to the old topic. Reauthorize new subscriptions against live membership. Refresh snapshot on reconnect, missed revision or heartbeat mismatch. Stop movement traffic when backgrounded. Treat the server deadline as authoritative.
- Use restrictive table and Storage policies, deny direct room writes, restrict function execution to authenticated users and pin search paths for privileged SQL. Reject illegal transforms, excessive payloads, unsupported IDs, forged membership and cross-room media. Strip image metadata by decoding and re-encoding. Start with 1280 px longest edge and 1 MiB maximum. Enforce type and size at the bucket too.

## Failures and maintenance

| Result | Client action |
| --- | --- |
| Expired login | Refresh once, then require online login for shared actions. Keep authorized local solo data. |
| Invalid code, full room or denied access | Show join failure, throttle repeated attempts and disclose no private room data. |
| Stale revision, occupied spot or reserved item | Refresh, explain rejection and allow a new intent. Never silently replace another edit. |
| Network loss or unknown commit | Freeze shared edits, recover via receipt and snapshot. Never replay a command into a different session. |
| Storage or free-tier limit | Keep the previous frame, preserve local originals and offer retry. Do not claim successful sharing. |

Keep schema migrations, command validators, grants and client types together. Test policies as host, guest, removed guest and unrelated account. Never log codes, JWTs, photos or passwords.
