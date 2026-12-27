# Cozy Room Builder handoff

**27 December 2026 · Android 0.2.0 · version code 2 · source baseline `02ccc18`**

Phases 1 and 2 are implemented. **Next, verify real email sign-in and offline saves on a physical phone.** Phase 3 furniture editing has not started. The furnished reading nook is the welcome illustration. Player rooms start empty.

## Current build

- The local debug APK is `android/app/build/outputs/apk/debug/app-debug.apk`. Its package is `com.devdeybos.cozyroom.debug`.
- Install over the existing debug build with the same signing key. Uninstalling or clearing app data removes local rooms. There is no cloud backup.
- Use the [technical plan](TECHNICAL_PLAN.md) for phase order. The [original plan](PLAN.md) predates the decision to bring authentication and local saves forward.

## What has been verified

| Evidence | Result | Remaining check |
| --- | --- | --- |
| Phase 0 phone test | The owner confirmed that the APK ran and accepted pinch, pan and drag. | Repeat on 0.2.0 with a saved room. |
| Live Supabase settings | The project accepted the public key. Email sign-up is enabled and confirmation is required. | Real email delivery, confirmation redirect and password sign-in. |
| Chrome test with simulated Auth | Three sizes, saved finishes, offline restart, cancel, rename, sign-out and two-account isolation passed. | Repeat with real accounts on Android. |
| Pixel emulator with simulated sign-in | The APK built and opened in landscape. After a force-stop, “Seaside studio” reopened with brick walls and sunset lighting. [View screenshot](phase-2-android.png). | Check offline restart on the target phone. |
| Orbit on the software-rendered emulator | Android reported 15 janky frames out of 15 during one swipe. The cutaway switched walls correctly. | Measure on physical hardware before drawing conclusions about phone performance. |

## Phone acceptance checklist

1. On a fresh test installation, launch offline. Check that sign-in explains the connection requirement. Avoid clearing an installation that contains saves.
2. Connect, create account A, confirm the email, return to the app and sign in. If the link leads to localhost, check the Supabase Auth Site URL.
3. Create Small (4 × 3 m), Medium (5 × 4 m) and Large (7 × 6 m) rooms. Save different colors, textures and Day, Sunset or Night lighting. Cancel one edit and verify that the previous finish returns.
4. Force-stop the app, enable airplane mode, reopen and resume a room. Verify its name, finishes and lighting. Save an offline change and reopen it.
5. Sign out. Confirm the gallery is hidden. Reconnect, sign in as account B and check that A's rooms are absent. Switch back to A and verify the offline change.
6. Orbit through all four corners, pinch, pan and reset. Record the phone model, Android and WebView versions, room size, lighting and any frame drops or shading defects.

## Where to continue

| File | What the next developer needs to know |
| --- | --- |
| [App entry](../src/main.ts) | Routes between welcome, gallery and editor and reuses one renderer. |
| [Auth](../src/supabase/auth.ts) | The local marker selects a gallery offline. Protected online operations must use a valid Supabase session. |
| [Room model](../src/state/room.ts) | Schema v1 declares `items: never[]`. The reader rejects nonempty item arrays. |
| [Local saves](../src/local/rooms.ts) | IndexedDB keys use owner and room ID. Saves check `updatedAt` and commit the document and thumbnail together. |
| [Settings](../src/ui/settings.ts) | Shows a draft until Save or Cancel. Keep unconfirmed changes out of durable saves. |
| [Room geometry](../src/scene/room.ts) and [view](../src/scene/view.ts) | Own the cutaway shell, camera, lighting, thumbnails and graphics cleanup. |
| [Browser test](../tests/rooms.test.mjs) | Intercepts Auth requests and uses a temporary Chrome profile. Extend it for furniture persistence. |

## Suggested first Phase 3 task

Start with a desk and a mug. **Update the room type and reader together** before saving the first item. Otherwise the gallery will skip furnished rooms. Keep existing empty v1 rooms readable, preserve the prior snapshot during upgrades and reject unknown newer versions without overwriting them.

1. Define stable item IDs, transforms, footprints and support references using the [system design](SYSTEM_DESIGN.md). Keep scene meshes derived from room data.
2. Add original desk and mug models under `src/furniture/`. Preview placement, validate bounds and collisions, then commit a confirmed edit. Preserve camera gestures outside the move handle.
3. Place the mug on the desk, move and rotate the desk near a wall, undo, then reload. Verify the mug stays attached and neither item clips through the wall.
4. Continue with the remaining catalog, snapping and free movement, 45°/90° rotation, recoloring, duplication, deletion, undo/redo and local photo frames. See [screen flows](SCREEN_FLOWS.md) and [design guidelines](design_guidelines.md).

## Reproduce the build

Follow the [README](../README.md) for prerequisites. Use Node 24.20.0, npm 11, installed Chrome, Android SDK 37 and Android Studio's Java runtime. On a new checkout, copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` with the project URL and publishable key. Never bundle database passwords or service-role keys.

Run from the project root in PowerShell.

```powershell
npm.cmd ci
npm.cmd test
npm.cmd run android:sync
.\android\gradlew.bat -p android assembleDebug
```

Repeat sync and assembly after web or environment changes. The [delivery roadmap](CI_CD_ROADMAP.md) covers later release and two-phone checks.
