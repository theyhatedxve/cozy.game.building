# Cozy Room Builder

Phase 0 opens a furnished reading nook. Drag to orbit, pinch to zoom and slide two fingers together to pan. Reset view restores the starting camera. The counter tracks page launches in IndexedDB. It does not save camera changes or player data.

![Android emulator after a cold restart](docs/phase-0-android.png)

## Run locally

Use Node 24.20.0, npm 11 and the pinned dependency versions in package-lock.json.

```powershell
npm.cmd ci
npm.cmd run dev
```

## Build the Android debug app

Use Android SDK 37 and the Java runtime bundled with Android Studio. Set ANDROID_HOME and JAVA_HOME locally. Run from the project root after installing dependencies.

```powershell
npm.cmd run android:sync
.\android\gradlew.bat -p android assembleDebug
```

The sync command checks TypeScript, builds the web app and copies dist into the native project. Run it again after editing the web app. Open android/ in Android Studio to deploy, or install android/app/build/outputs/apk/debug/app-debug.apk on a test phone. The debug ID is com.devdeybos.cozyroom.debug.

## Check on a phone

1. Launch in portrait and check that the room opens in landscape. Rotate to the opposite landscape position.
2. Check the room renders, drag with one finger, then pan and pinch with two. Reset after each gesture.
3. Note the device launch count. Force-stop the app, switch to airplane mode and reopen. Check that the count increases by one and that the room still renders. Keep the app installed and preserve its data between launches.
4. With one authorized device connected, run `.\android\gradlew.bat -p android connectedDebugAndroidTest` to check the installed manifest.

## Code layout

- `index.html` defines the canvas, controls and storage status.
- `src/ui/room.css` positions the controls inside the screen's safe areas.
- `src/main.ts` connects the controls, scene and storage indicator.
- `src/scene/room.ts` builds the room and furniture in metres.
- `src/scene/view.ts` owns rendering, light and the camera.
- `src/local/launches.ts` keeps the restart check in a dedicated diagnostic database.
- `.nvmrc` selects the Node version.
- `.gitignore` excludes dependencies, web builds, logs, environment files and signing keys.
- `package.json` pins packages and defines the development, build and sync commands.
- `package-lock.json` records the complete npm dependency tree.
- `tsconfig.json` enables strict TypeScript checks.
- `capacitor.config.ts` defines the native app identity and web directory.
- `docs/phase-0-android.png` shows the Pixel emulator after a force-stop and second launch.

## Native project

Capacitor generated the Android Studio project in `android/`. Keep its wrapper and source in version control. Do not commit build outputs or local SDK paths.

- `android/app/build.gradle` separates the debug package and sets the initial app version.
- `android/app/src/main/AndroidManifest.xml` restricts the phone activity to both landscape orientations.
- `android/gradle/wrapper/gradle-wrapper.properties` selects Gradle 9.8.1.
- `android/app/src/androidTest/java/com/devdeybos/cozyroom/RoomShellTest.java` checks the debug package name and landscape declaration.
- Removed `android/app/src/androidTest/java/com/getcapacitor/myapp/ExampleInstrumentedTest.java` because it asserted the template package name.
- Removed `android/app/src/test/java/com/getcapacitor/myapp/ExampleUnitTest.java` because it only tested arithmetic.

See [the technical plan](docs/TECHNICAL_PLAN.md) for the remaining phases.
