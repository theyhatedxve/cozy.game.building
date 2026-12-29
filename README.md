# Cozy Room Builder · Android 0.2.0

Sign in once online, create named rooms, then reopen and edit them offline. Each account has a separate gallery on this device. Signing out hides its rooms and requires online sign-in again. Clearing app data or uninstalling the app removes local saves. There is no cloud room backup.

![Sunset room restored on the Pixel emulator](docs/phase-2-android.png)

## Try the APK

1. Install `android/app/build/outputs/apk/debug/app-debug.apk` over the Phase 0 debug build. The package is `com.devdeybos.cozyroom.debug`.
2. Tap **Create account**, enter an email and password, then submit. If confirmation is required, open the email link, return to the app and sign in. Check the Supabase Site URL if the confirmation page leads to localhost.
3. Choose **New room** and enter a name. Choose Small (8 × 6 m), Medium (10 × 8 m), Large (14 × 12 m), or Extra Large (25 × 22 m). Medium, Large, and Extra Large offer **Second floor** options for Off, a half-depth Loft, or a full floor with a 2 m balcony. Use **Floor 1 / Floor 2** in Build Mode to decorate. In **Walk Mode**, approach the stairs and tap **Go upstairs** or **Go downstairs**. Turning off Floor 2 keeps its furnishings.
4. Drag to orbit through all four corners. Pinch to zoom, pan with two fingers and use **Reset view** to return to the initial angle. **Finishes & light** previews changes. Save commits them and Cancel restores the previous room.
5. Force-stop the app, enable airplane mode, reopen and tap **Resume**. Check the room name, finishes, colors and lighting. Sign out and check that another account sees only its own rooms.

The reading nook illustrates the welcome screen. New rooms start empty. Furniture editing belongs to Phase 3.

## Run locally

Use Node 24.20.0 and npm 11. Copy `.env.example` to `.env.local` if the local file is missing. Set `VITE_SUPABASE_URL` to the development project's HTTPS URL and `VITE_SUPABASE_ANON_KEY` to its publishable or legacy anon key. All Vite client variables are public. Keep database passwords, service-role keys and other secrets out of these files. Enable email/password Auth. No custom SQL tables are needed for these phases.

```powershell
npm.cmd ci
npm.cmd run dev
```

## Verify and build

Use installed Chrome for the browser test. The test intercepts requests and uses simulated Supabase responses. It does not create live accounts. Android builds use SDK 37 and the Android Studio Java runtime. Set ANDROID_HOME and JAVA_HOME locally.

```powershell
npm.cmd test
npm.cmd run android:sync
.\android\gradlew.bat -p android assembleDebug
```

Sync rebuilds and copies the web app to Android. Repeat it after editing the web app or changing environment settings. With a disposable emulator connected, run `.\android\gradlew.bat -p android :app:connectedDebugAndroidTest` to check the package and orientation.

## File guide for Phases 1 and 2

| Path | Responsibility |
| --- | --- |
| `docs/phase-2-android.png` | Shows the saved sunset room after an Android force-stop and restart. |
| `README.md` | Describes setup, phone checks and code ownership. |
| `.env.example` | Lists the two public settings needed for Supabase Auth. |
| `.env.local` | Holds this machine's project URL and publishable key. |
| `.gitignore` | Excludes local settings while allowing the example file. |
| `package.json` | Pins Supabase, IndexedDB and test dependencies and provides the test command. |
| `package-lock.json` | Locks the npm dependency tree. |
| `tsconfig.json` | Includes the Vite configuration in strict type checks. |
| `vite.config.ts` | Checks the HTTPS URL and rejects non-client Supabase key formats. |
| `android/app/build.gradle` | Increments the Android version to 0.2.0, version code 2. |
| `index.html` | Defines the sign-in, gallery, room editor and settings controls. |
| `src/main.ts` | Routes between screens and reuses one renderer. |
| `src/supabase/auth.ts` | Handles email authentication, the local account marker and sign-out. |
| `src/local/rooms.ts` | Reads account-specific IndexedDB saves and commits each room with its thumbnail. |
| `src/local/launches.ts` | Removed the Phase 0 diagnostic counter from the app. |
| `src/state/room.ts` | Defines dimensions, finishes, lighting and the versioned room format. |
| `src/scene/readingNook.ts` | Keeps the original demo furniture on the welcome screen. |
| `src/scene/room.ts` | Builds the scaled shell and hides the two camera-facing walls. |
| `src/scene/finishes.ts` | Generates repeating wood, tile, brick and woven rug textures. |
| `src/scene/view.ts` | Manages lighting, orbit, zoom, thumbnail capture and graphics cleanup. |
| `src/ui/welcome.ts` | Shows login, registration, confirmation and sign-out feedback. |
| `src/ui/gallery.ts` | Shows room thumbnails, save times, offline status and resume actions. |
| `src/ui/settings.ts` | Previews room changes and handles creating, saving and cancelling them. |
| `src/ui/room.css` | Styles the landscape screens, safe areas and touch controls. |
| `tests/rooms.test.mjs` | Tests account separation and offline room persistence across Chrome restarts. |

See [the technical plan](docs/TECHNICAL_PLAN.md) for subsequent phases.
