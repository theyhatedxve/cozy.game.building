# Cozy Room Builder handoff

**27 December 2026 · Phases 1–6 implemented · Android debug 0.6.3 · signed release postponed**

Phases 1 through 6 are implemented across TypeScript, Three.js, IndexedDB, and Supabase SQL migrations. The tester confirmed that two physical phones connected in co-op on debug v0.6.0. The signed release remains postponed.

## Current build status

- **Web bundle & tests (`dist/`):** Up to date with Phases 1–6 (`npm.cmd test` passes both solo and multi-client co-op browser suites).
- **Supabase staging:** Browser testers exercised sign-in, room sharing and guest edits against the staging project. Confirm its migration history and private Realtime policies before Android testing. The workspace includes a fourth migration for photo permissions. See [photo permissions SQL](../supabase/migrations/20261227000400_coop_photo_permissions.sql).
- **Android debug APK.** Version 0.6.3, version code 6, package `com.devdeybos.cozyroom.debug`. It uses the same Supabase staging project and signing certificate as 0.6.2. Install it over the existing debug app to keep device-local saves. [Debug APK](../android/app/build/outputs/apk/debug/app-debug.apk)

## What has been verified

| Evidence | Result | Remaining check |
| --- | --- | --- |
| Phase 0 & Phase 2 device/emulator checks | Early APK ran on phone with pinch, pan, and drag; emulator reopened saved finishes after force-stop ([screenshot](phase-2-android.png)). | Re-measure frame time (30 fps target in a furnished Large room with two characters) on physical phones once the updated APK is built. |
| Two physical Android phones on debug v0.6.0 and v0.6.1 | The tester confirmed co-op connection, partner avatars, walking and seating updates, offline retention of guest furniture and photos, and a guest edit after host reconnection. Walk Mode felt smooth on the Honor 600. The Vivo Y20i felt slightly smoother on v0.6.1, with some lag remaining. The tester accepted the result. | The 30 fps target remains unmeasured. |
| Android Photo Mode on debug v0.6.3 | The tester confirmed that a newly exported PNG opens on the phone. The Android emulator also verified that the saved PNG matched the capture byte for byte. | — |
| Android accessibility and comfort on debug v0.6.3 | The tester completed the TalkBack, enlarged text, display cutout, and reduced-motion checks. | Repeat on the signed release candidate when packaging resumes. |
| Live Supabase Auth configuration | Project accepted public key; email sign-up and confirmation are enabled. | Verify real email delivery, confirmation redirect, and deployed co-op SQL migrations + Storage/Realtime policies. |
| Solo Chrome suite ([`tests/rooms.test.mjs`](../tests/rooms.test.mjs)) | Passed online + offline restart: 3 room sizes, finishes, cancel/rename, two-account isolation, v1 → v2 schema upgrade (preserving `previous` snapshot), v99 future-version skip protection, desk carrying attached mug, child-delete guard, 45°/90° OBB wall-clipping rejection, undo/redo, recolor, compressed local photo frame, lamp toggle, character editor, 1st/3rd-person view switch in place, leaving a bed and reopening standing, chair sit/stand, and blocked walk-checkpoint floor recovery. | Repeat solo offline journey on a physical Android phone. |
| Multi-client Co-op & Polish Chrome suite ([`tests/coop_and_polish.test.mjs`](../tests/coop_and_polish.test.mjs)) | Passed across 3 isolated browser contexts: host publication & 6-char code, guest join, 3rd-player rejection, slot-0 move contention, shared frame photo upload & host retention, side-by-side 2-spot sofa seating with independent 1st/3rd-person cameras, 60-second host-stale reconnect overlay, guest kick & code rotation, Web Audio mute sync, and Photo Mode clean PNG screenshot capture. | Execute against live Supabase Postgres/Storage/Realtime on two physical Android phones. |

## Staging browser playtest

The tester reported that the staging browser test was good overall. The following checks have specific results or follow-up evidence.

| Check | Recorded result |
| --- | --- |
| Host sharing and guest join | The host screenshot showed **Guest connected** after the second account joined. |
| Guest furniture persisted | The tester confirmed the guest's sofa stayed after **End sharing**, then completed the refresh-and-reopen check. |
| Guest removal | The tester completed the removal and old-code check. |
| Photo upload permissions | The original Storage failure was reproduced in embedded PostgreSQL. The fourth migration passed checks for host and guest access, unrelated-user denial, and access after sharing ends. The tester completed the live guest upload and host offline retention check on two phones. |
| Blank wall frame | Fixed the photo surface being hidden behind the frame backing. Both browser suites passed after the fix, including a new rendering assertion. A later staging screenshot showed a photo rendered on the wall. |
| Partner avatars in Walk Mode | The tester reported seeing the partner avatar on the physical-device retest. The fifth migration grants current room members access to the private channel. [Realtime permissions SQL](../supabase/migrations/20261227000500_coop_realtime_permissions.sql) |

## Architecture & module map

| Path | Responsibility |
| --- | --- |
| [`src/main.ts`](../src/main.ts) | Routes Welcome, Gallery, Character Editor, Room Settings, Build Mode, Walk Mode, Photo Mode, Join/Co-op dialogs, and Escape/Back unwinding. |
| [`src/state/room.ts`](../src/state/room.ts) | Schema v2 room & item validator (cycle-free support refs, 45° yaw multiples, v1 backward reader, unknown version rejection). |
| [`src/state/placement.ts`](../src/state/placement.ts) & [`history.ts`](../src/state/history.ts) | Support-relative world poses, 2D OBB + height-interval collisions, grid snapping, dependent child checks, and guarded Undo/Redo stack. |
| [`src/state/character.ts`](../src/state/character.ts) & [`walk.ts`](../src/state/walk.ts) | Allowlisted character appearance options, swept-circle player collision, seat/bed occupancy slots, clear-exit checks, and spiral clear-floor recovery. |
| [`src/state/session.ts`](../src/state/session.ts) & [`reconcile.ts`](../src/state/reconcile.ts) | Host/guest co-op coordinator, 5s heartbeat, 60s grace pause, item claims, guarded edits, and divergent `(Recovery)` room copy preservation. |
| [`src/local/rooms.ts`](../src/local/rooms.ts), [`media.ts`](../src/local/media.ts), [`player.ts`](../src/local/player.ts) | IndexedDB v2 (`cozy-room-saves`) for rooms, metadata-stripped compressed frame JPEGs (`<= 1280px`, `<= 1 MiB`), character profiles, and walk checkpoints. |
| [`src/furniture/catalog.ts`](../src/furniture/catalog.ts) & [`models.ts`](../src/furniture/models.ts) | 23 procedural low-poly furniture/decor items across 5 categories, support surfaces, 1–2 interaction spots, photo frames, and point-lit lamps. |
| [`src/character/rig.ts`](../src/character/rig.ts) | Articulated low-poly character mesh with standing, walk-cycle, seated, and reclining poses. |
| [`src/scene/view.ts`](../src/scene/view.ts), [`room.ts`](../src/scene/room.ts), [`items.ts`](../src/scene/items.ts), [`picking.ts`](../src/scene/picking.ts), [`walkView.ts`](../src/scene/walkView.ts), [`partnerView.ts`](../src/scene/partnerView.ts) | Shared WebGL renderer, cutaway vs full walls, raycast picking & move-handle drag, 1st/3rd-person walk camera with wall arm shortening, live interpolated partner avatar, screen badges, and clean PNG photo capture. |
| [`src/supabase/`](../src/supabase/auth.ts) (`auth.ts`, `profile.ts`, `photos.ts`, `rooms.ts`, `sessions.ts`, `realtime.ts`) | Authenticated Supabase client, profile sync, private `room-photos` upload/download, RPC wrappers, and private `room:<id>:<session>` Realtime channel (10 Hz motion cap). |
| [`src/ui/`](../src/ui/build.ts) (`build.ts`, `buildCommit.ts`, `catalogPanel.ts`, `itemToolbar.ts`, `framePhoto.ts`, `characterEditor.ts`, `walkControls.ts`, `walkInput.ts`, `joinDialog.ts`, `sessionPanel.ts`, `photoMode.ts`, `sound.ts`, `settings.ts`, `gallery.ts`, `welcome.ts`) | Accessible touch & keyboard UI overlays (`>= 48 × 48 px` targets), synthesized Web Audio SFX with mute, Photo Mode review sheet, and responsive landscape CSS (`room.css`, `walk.css`, `coop.css`). |
| [`supabase/migrations/`](../supabase/migrations/20261227000100_coop_schema.sql) | SQL tables, RLS policies, private `room-photos` Storage rules, and `SECURITY DEFINER` RPCs for sessions, claims, media, and guarded edits. |

## Next steps when resuming release preparation

1. **Confirm migration history for the release backend.** Use the staging results for photos and private Realtime as the baseline.
2. **Build and verify the signed APK.** Configure an external release keystore, increment `versionCode` and app version, run `assembleRelease`, and verify with `apksigner`.
3. **Repeat device acceptance on the signed candidate.** Test upgrades between builds with the same release package and signing key to verify that saved rooms survive. [Two-phone test matrix](CI_CD_ROADMAP.md)
   - Fresh install offline message → online sign-up/confirmation → offline room creation, desk + mug movement/rotation, local frame photo, character edit, bed exit standing resume, and blocked-checkpoint recovery.
   - Two-phone live session. Check simultaneous item and seat claims. In Walk Mode, verify that both players can see each other move and sit with independent cameras. After ending sharing, force-stop the host app and reopen offline to verify the guest's furniture and photo survived. Test the host's 60-second reconnect window and guest removal.
   - Accessibility and comfort. Recheck TalkBack, the room-item dropdown, enlarged text, display cutouts, reduced motion, and mute persistence.

## Commands

Run web verification anytime from the project root in PowerShell (does **not** build the Android APK):

```powershell
npm.cmd ci
npm.cmd run typecheck
npm.cmd test
```

To rebuild the debug APK, use the same staging Supabase URL and publishable key as the browser playtest in the PowerShell session that runs these commands.

```powershell
npm.cmd run android:sync
.\android\gradlew.bat -p android assembleDebug
```
