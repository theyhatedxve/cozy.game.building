# Cozy Room Builder • Android v1

**Planning status** — Approved scope, proposed implementation. [PLAN.md](PLAN.md) remains the original baseline. The interview adds first-launch login, shared editing rules, a customizable character and Walk Mode. No app or backend has been deployed.

## What counts as a playable release

Two people on separate landscape Android phones can decorate one original low-poly room, walk around together and sit side by side. After the guest changes a lamp or replaces a framed photo, the host can reopen the saved space and see the change. Neither player inherits the other's viewpoint.

| Decision | Owner |
| --- | --- |
| Durable data, permissions and recovery | [System design](SYSTEM_DESIGN.md) |
| Screens and acceptance journeys | [Screen flows](SCREEN_FLOWS.md) |
| Touch controls and appearance | [Design guidelines](design_guidelines.md) |
| Supabase operations and events | [API contract](API.md) |
| Builds, device tests and release | [Delivery roadmap](CI_CD_ROADMAP.md) |

## Architecture

Vite bundles TypeScript and Three.js into a Capacitor Android app. Use one WebGL canvas, one scene and a DOM overlay. Switch cameras rather than rebuilding the scene. Build furniture, textures and characters procedurally from original shapes. Share geometry and materials. Keep transforms in metres, with Y up.

| Proposed path | Responsibility |
| --- | --- |
| `src/ui/` | Auth, gallery, editor panels, accessible controls, status and photo capture |
| `src/scene/` | Renderer, cutaway walls, lighting, orbit and walk cameras, touch hit testing |
| `src/furniture/` | Catalog definitions with model factories, footprints, support surfaces, interaction spots and recolor channels |
| `src/character/` | Shared rig, appearance options, walk cycle, seated and reclining poses |
| `src/state/` | Room commands, placement rules, undo history and current session |
| `src/local/` | IndexedDB transactions, account partitions, photo blobs and save upgrades |
| `src/supabase/` | Auth, RPC, private channels, reconnection and private media |
| `supabase/migrations/` | SQL schema, grants, policies and atomic commands |
| `android/` | Generated Capacitor project, orientation, app identity and native configuration |

**Data flow.** A touch produces a preview. On confirmation the editor validates one command. Solo commits atomically to IndexedDB. Co-op commits through Postgres, then both phones apply the acknowledged revision. Render from committed state plus the current preview. Never reconstruct a save from meshes. Movement uses transient updates and private checkpoints instead of room revisions.

## Build order and exit criteria

| Phase | Deliverable | Prove before continuing |
| --- | --- | --- |
| 0 | Scaffold Vite, TypeScript, Three.js and Capacitor. Pin compatible versions, lock landscape and build an early Android shell. | On a target phone, render a room, test two-finger input and verify IndexedDB survives a restart. |
| 1 | Implement Supabase email/password, account-local storage and gallery. | Fresh install needs network. A previously signed-in player reopens a named room offline. Switching users isolates saves. |
| 2 | Create Small, Medium and Large rooms, cutaway orbit, floor and wall finishes, Day/Sunset/Night. | Change finishes, reload and compare. Check shading and frame time on phone. |
| 3 | Build catalog, surface snapping, free movement, 45°/90° rotation, recolor, duplicate, delete, undo/redo and local frames. | Move a desk carrying a mug, rotate it near a wall, undo, then reload. No orphan props or clipping. |
| 4 | Add character editor, first/third-person walking, collision, seats, beds, lamps and resume. | Switch view in place, leave a bed and reopen standing. Move furniture over a checkpoint and verify safe recovery. |
| 5 | Add host publication, code join, guarded edits, private frame uploads, photo sync and live character motion. | Two devices pass contention, shared seating, disconnect, kick and offline recovery tests. |
| 6 | Finish Web Audio feedback, Photo Mode, accessibility and signed APK. | Complete the [release checks](CI_CD_ROADMAP.md) on both phones, including upgrade with existing saves. |

## Content checklist

- Seating and tables — sofa, armchair, dining chair, coffee table and desk.
- Bedroom — single and double beds, nightstand, wardrobe and area rug.
- Kitchen and props — counter, fridge, kettle, mugs and stacked books.
- Wall pieces — window, shelf and personal photo frame.
- Decor — plants, floor and table lamps, bookshelf and rugs.
- Finishes — wall and floor colors, matte, wood, tile, rug and brick where appropriate.

## Scope boundaries

One room per save, multiple saves per account on this device, one active guest. No iOS, independent guest copies, persistent unattended hosting, public matchmaking, imported game assets or manual body sculpting in v1. Device-local solo saves are vulnerable to app data deletion. Cloud backup of all solo spaces is outside scope.

Implementation defaults such as storage, tolerances and update rates are proposals to test. The approved gameplay takes priority. The first performance target is sustained 30 fps on the slower test phone in a furnished Large room with two characters.
