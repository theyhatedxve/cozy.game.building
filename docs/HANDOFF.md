# Cozy Room Builder handoff

**27 December 2026 · Phases 1–6 implemented in web & SQL · source baseline `dd371fa` · Android APK & release build postponed**

Phases 1 through 6 are implemented across TypeScript, Three.js, IndexedDB, and Supabase SQL migrations. Every handwritten code, stylesheet, HTML, SQL, and test file is kept under 300 physical lines with one clear responsibility per file. **Packaging the updated Android APK and signed release build is intentionally postponed** until live Supabase migrations and two-phone acceptance checks are scheduled.

## Current build status

- **Web bundle & tests (`dist/`):** Up to date with Phases 1–6 (`npm.cmd test` passes both solo and multi-client co-op browser suites).
- **Supabase staging:** Browser testers exercised sign-in, room sharing and guest edits against the staging project. Confirm its migration history and private Realtime policies before Android testing. The workspace includes a fourth migration for photo permissions. See [photo permissions SQL](../supabase/migrations/20261227000400_coop_photo_permissions.sql).
- **Android APK (`android/app/build/outputs/apk/debug/app-debug.apk`):** Still holds the earlier debug build (`com.devdeybos.cozyroom.debug`, version `0.2.0`, `versionCode 2`). Re-running `cap sync android`, `assembleDebug`, and signed `assembleRelease` is postponed. Install over existing debug builds with the same signing key when ready so device-local saves are preserved.

## What has been verified

| Evidence | Result | Remaining check |
| --- | --- | --- |
| Phase 0 & Phase 2 device/emulator checks | Early APK ran on phone with pinch, pan, and drag; emulator reopened saved finishes after force-stop ([screenshot](phase-2-android.png)). | Re-measure frame time (30 fps target in a furnished Large room with two characters) on physical phones once the updated APK is built. |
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
| Photo upload permissions | The original Storage failure was reproduced in embedded PostgreSQL. The fourth migration passed checks for host and guest access, unrelated-user denial, and access after sharing ends. Confirm the live staging deployment and retest guest upload and host offline retention. |
| Blank wall frame | Fixed the photo surface being hidden behind the frame backing. Both browser suites passed after the fix, including a new rendering assertion. A later staging screenshot showed a photo rendered on the wall. |
| Partner avatars in Walk Mode | The client renders the partner after receiving presence and pose updates. The repo migrations contain no private Realtime channel policies. Record a live pass when both players can see each other move from separate browser profiles or phones. |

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

1. **Confirm staging backend setup.** Check which migrations were applied. If the fourth migration is still pending, apply it on staging and confirm private photo access with two accounts. Verify that private Realtime channels authorize current room members. Record the live photo and avatar results.
2. **Sync & build the debug APK (currently postponed):** Sync the web bundle into Capacitor and build `app-debug.apk` to run the physical two-phone matrix in [`CI_CD_ROADMAP.md`](CI_CD_ROADMAP.md).
3. **Device acceptance checks:**
   - Fresh install offline message → online sign-up/confirmation → offline room creation, desk + mug movement/rotation, local frame photo, character edit, bed exit standing resume, and blocked-checkpoint recovery.
   - Two-phone live session. Check simultaneous item and seat claims. In Walk Mode, verify that both players can see each other move and sit with independent cameras. After ending sharing, force-stop the host app and reopen offline to verify the guest's furniture and photo survived. Test the host's 60-second reconnect window and guest removal.
   - Accessibility & comfort: TalkBack traversal, accessible room-item dropdown, enlarged system font, display cutout insets, reduced motion, mute persistence, and Photo Mode export.
4. **Signed release APK:** Configure an external release keystore (kept out of git), increment `versionCode` and app version, run `assembleRelease`, verify with `apksigner`, and test upgrading an existing installation without losing saved rooms.

## Commands

Run web verification anytime from the project root in PowerShell (does **not** build the Android APK):

```powershell
npm.cmd ci
npm.cmd run typecheck
npm.cmd test
```

When ready to resume Android packaging later:

```powershell
npm.cmd run android:sync
.\android\gradlew.bat -p android assembleDebug
```
