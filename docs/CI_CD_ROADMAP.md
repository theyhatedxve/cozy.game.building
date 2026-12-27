# Android delivery roadmap

[Build phases](TECHNICAL_PLAN.md) · [Backend contract](API.md)

This is a proposed pipeline. The workspace currently contains planning files only. Commands below become usable after scaffolding and script creation.

## Phase 0 • Local readiness

Observed Node v24.20.0, npm 11.19.0, Android Studio bundled Java executable and Android SDK at `C:\Android\Sdk` with platform-tools/adb.exe and platform folders android-36 and android-37.0. The original plan checked a different SDK location. Confirm compatible Java, Gradle, Android Gradle Plugin, Capacitor and installed build tools with the first debug build. No SDK reinstall is indicated by the path difference.

1. Pin Node and dependencies, commit the npm lockfile and Gradle wrapper. Point Android Studio or local.properties to the actual SDK. Keep machine paths out of version control.
2. Choose a stable application ID before distributing saves. Configure Capacitor webDir as dist, lock landscape and use Android's system photo picker. Avoid broad file access.
3. Create a development Supabase project before implementing first-login auth. Use local Supabase for disposable policy tests where Docker is available. Keep production isolated and check current Free limits before provisioning.
4. Use `npx cap add android` once. Then run `npm run build`, `npx cap sync android` and from android run `.\gradlew.bat assembleDebug`. Verify the APK under android/app/build/outputs/apk/debug on a physical phone.

## Continuous integration

| Gate | Planned evidence |
| --- | --- |
| Pull request | Clean npm ci, typecheck, lint, unit tests, web build and Android debug assembly on a pinned runner. No production keys for untrusted code. |
| Database changes | Rebuild a disposable database from migrations. Test RLS, private channels, storage access, retry receipts, concurrent joins, item claims and stale sessions using separate identities. |
| Candidate | Sync the exact web build into Android. Run signed upgrade testing and the two-phone matrix below. Record device, OS, WebView, APK version, checks and known defects. |
| Release | Manually approve production migrations and signed release APK. Increment versionCode, tag source, verify signature and checksum, archive release notes and prior artifacts. |

Suggested npm scripts are typecheck, lint, test and build. Local Windows uses gradlew.bat and Linux CI uses ./gradlew. Configure protected release signing outside source control and back up the keystore securely. Run assembleRelease with signing configured and verify the result with apksigner. A debug APK and release APK with different signatures cannot upgrade each other. Use a separate debug application ID.

## Two-phone acceptance matrix

- Fresh install without internet explains first login. After login, restart in airplane mode, customize a character, decorate, insert a local photo and resume. Another account cannot see those saves.
- Exercise each room size, surface, grid mode, 45° and 90° rotations, support movement, undo/redo, lighting and screenshot export. Denied photo access or storage exhaustion must not erase prior work.
- Share from phone A. Join from B. Reject a third identity. Race edits of one object and simultaneous claims on one chair. Verify two sofa and double-bed spots. Confirm B can replace a photo, both see it and A retains it after ending sharing.
- Walk together with opposite cameras. Switch views while moving. Toggle a lamp. Rejoin standing at distinct checkpoints and test furniture blocking the prior location. Check the slower phone against the proposed 30 fps target.
- Drop the host connection and recover inside the grace window. Repeat beyond 60 seconds after detection. Check guest exit, retained committed edits and rejected stale writes. Kick a guest and test old code, channel and image access.
- Kill the app during a pending edit. Recover without duplication. Upgrade an existing installation with saved rooms and photos. Confirm readable data and test TalkBack, enlarged text and cutout insets.

## Release safety and operations

**Configuration and delivery.** Keep one codebase, explicitly pinned dependencies, environment-specific public build configuration, and separate build, release and run stages. Treat Supabase as a managed backing service. Keep migrations as versioned administrative jobs. Use consistent test and production schemas. The APK embeds public settings at build time. Changing environments requires rebuilding.

**Runtime.** The phone intentionally holds durable offline state. Make session workers restartable, use database transactions for concurrency and emit redacted diagnostics. No custom server, listening port, SSH deployment, production container fleet or server swap is required. Docker is optional local test infrastructure.

**Migration and rollback.** Back up data and media before a production migration and test restore. Add compatible fields first, deploy compatible readers, migrate and validate, then retire old fields only after old clients are handled. Upgrade local documents transactionally. On failure retain the last readable copy. Stop distribution on regression and rebuild the last compatible source with a higher versionCode and the same signing key. Avoid uninstalling or wiping user data. Restore server backups only after assessing newer edits.

**Free-tier checks.** Measure active connections, realtime messages, photo storage and egress during a two-phone trial. Reduce movement frequency before cutting durable updates. If the backend is unavailable, preserve offline solo access after first login and clearly disable new shared sessions.
