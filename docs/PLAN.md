# Cozy Room Builder — Game Plan (Android APK)

A cozy, MakeRoom-inspired **3D diorama room builder** for Android with optional **2-player live co-op** powered by **Free Supabase**.

---

## 1. Core Decisions (Locked)

| Area | Decision |
| :--- | :--- |
| **Platform** | Android `.apk` (Landscape mode) |
| **Tech Stack** | Three.js + Vite + TypeScript + Capacitor (`@capacitor/android`) |
| **Backend** | Free Supabase (Auth, Postgres, Realtime Broadcast/Presence, Storage) |
| **Structure** | Single diorama room per save (like MakeRoom) |
| **Room Options** | Size presets (`Small`, `Medium`, `Large`) + wall/floor colors & textures (wood, tile, rug, brick) |
| **Art Style** | Stylized low-poly diorama with soft warm shadows |
| **3D Assets (v1)** | Procedural low-poly Three.js furniture (fast APK, easy recoloring; swap in `.glb` models later) |
| **Placement** | Grid snap + toggleable free placement, Rotate `90°` / `45°`, Recolor, Duplicate, Delete |
| **Auth** | Full Email / Password login via Supabase Auth |
| **Saving** | Local-first (instant offline saves on phone) + Supabase cloud sync when Multiplayer is ON |
| **Multiplayer** | Host toggles **Multiplayer ON** → generates 6-char room code → partner joins & builds live; host can toggle OFF / kick anytime |
| **Photo Frames** | Pick image from phone gallery → auto-compress → upload to Supabase Storage so both players see it |

---

## 2. v1 Furniture Catalog

1. **Seating & Tables:** sofa, armchair, dining chair, coffee table, desk
2. **Bedroom:** bed, nightstand, wardrobe, area rug
3. **Kitchen & Cozy Props:** counter, fridge, kettle, mugs, stacked books
4. **Wall Decor & Photo Frames:** window, wall shelf, uploadable photo frame
5. **Decor & Plants:** potted plants, floor/table lamp, bookshelf, rugs

## 3. v1 Cozy Extras

- **Undo / Redo** history stack
- **Lighting Moods:** Day / Sunset / Night
- **Cozy Sound Effects:** soft Web Audio pop, click, rotate, delete (no external audio licensing needed)
- **Photo Mode:** hide UI + capture clean room screenshot

---

## 4. Architecture & Data Model

### Local Room JSON Schema
```json
{
  "id": "uuid",
  "name": "Our Cozy Bedroom",
  "size": "medium",
  "floorColor": "#c9a882",
  "floorTexture": "wood",
  "wallColor": "#f4efe6",
  "wallTexture": "matte",
  "lighting": "day",
  "items": [
    {
      "id": "item-uuid",
      "type": "sofa",
      "position": [0, 0, -1],
      "rotation": 0,
      "color": "#5f8a7e",
      "photoUrl": null
    }
  ],
  "updatedAt": "2026-12-27T00:00:00.000Z"
}
```

### Supabase Schema (Free Tier)
- **Auth:** Email/Password sign-up & sign-in (`auth.users`).
- **`profiles`:** `id` (FK `auth.users`), `display_name`, `cursor_color`, `created_at`.
- **`rooms`:** `id`, `owner_id` (FK `auth.users`), `name`, `join_code` (6-char unique, nullable when multiplayer OFF), `multiplayer_enabled` (bool), `data` (`jsonb`), `updated_at`.
- **`room_members`:** `room_id`, `user_id`, `role` (`host` | `guest`), `joined_at`.
- **Storage Bucket:** `room-photos` (authenticated upload/read for compressed wall-frame images).
- **Realtime Channel (`room:<id>`):**
  - `Broadcast`: `item:add`, `item:update`, `item:delete`, `room:style`, `room:lighting`, `host:kick`, `multiplayer:off`
  - `Presence`: track connected host/guest + display name + cursor color

---

## 5. Build Milestones

1. **Project Scaffold:** Vite + TypeScript + Three.js + Capacitor config (`landscape` locked), clean modular structure (`src/scene/`, `src/furniture/`, `src/state/`, `src/supabase/`, `src/ui/`).
2. **3D Diorama Engine:** Cutaway room with `Small/Medium/Large` sizes, wall/floor colors & procedural textures, soft shadows, Day/Sunset/Night lighting, touch `OrbitControls`.
3. **Furniture & Editing:** Procedural low-poly catalog across all 5 categories, tap-to-place, drag-to-move, grid snap toggle, Rotate `90°`/`45°`, Recolor, Duplicate, Delete, Undo/Redo.
4. **Local Saves & Cozy Polish:** Local-first save/load/list spaces, procedural Web Audio SFX, Photo Mode screenshot capture.
5. **Supabase Integration:** Email/Password auth UI, `rooms`/`profiles`/`room_members` SQL migration + RLS policies, photo-frame gallery picker + compression + Storage upload, host Multiplayer toggle + 6-char join code + live Broadcast/Presence sync.
6. **Android APK Build:** `npx cap add android`, `npm run build && npx cap sync android`, configure orientation & permissions in Android Studio, build & sideload `.apk` on both Android phones.

---

## 6. Local Toolchain Status (Checked)

- **Node.js:** `v24.20.0` (ready)
- **npm:** `11.19.0` (ready)
- **Java JDK:** `C:\Program Files\Android\Android Studio\jbr\bin\java.exe` (ready)
- **Android Studio:** Installed at `C:\Program Files\Android\Android Studio` (ready)
- **Android SDK:** Not found at `%LOCALAPPDATA%\Android\Sdk` — open Android Studio once to finish SDK setup before building the `.apk`.

---

## 7. Open Note Before Coding

- You will need to create one **Free Supabase** project (https://supabase.com) and provide its **Project URL** and **Anon Key** in `.env` when we reach Milestone 5.
