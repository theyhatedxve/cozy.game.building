# Screen flows • Landscape Android

[Visual guidelines](design_guidelines.md) · [State rules](SYSTEM_DESIGN.md)

Paths name in-app navigation states. They do not expose rooms through public links. The gallery is the home screen. Build and Walk share a scene. Opening a sheet preserves the current camera.

## Route map

| Path | Purpose and primary actions |
| --- | --- |
| `/` | Restore this device's account and local schema. Route to sign-in or gallery. |
| `/auth` | Email, password, sign up, sign in, confirmation status and retry. Explain that the first login needs internet. |
| `/gallery` | Named room thumbnails, Resume, New Room, Join, Character and account menu. Empty gallery highlights New Room. Offline status explains disabled online actions. |
| `/character` | Rotate a preview, choose skin tone, hairstyle, hair color, outfit and accessories. Save or cancel back to gallery. |
| `/new` | Name, Small/Medium/Large preview, floor and wall choices, Create. Save locally before entering Build. |
| `/join` | Six-character code input with paste, Join, Cancel and retry. Show invalid, full, unavailable or offline states. |
| `/space/:id/build` | Orbit, catalog, selection toolbar, surface finishes, lighting, history, save status, Walk, co-op and Photo Mode. |
| `/space/:id/walk` | Move, look, switch camera, context action, Stand, Photo Mode and Back to Build. Show partner and occupancy when present. |
| `/space/:id/session` | Host enables sharing, copies code, views guest, removes guest or ends sharing. Guest sees connection status and Leave. |
| `/space/:id/photo` | Hide controls, frame a shot, capture, review, save to device or discard. Restore prior view. |

## Journeys to test

### First launch and offline return

1. Install → sign up → complete email verification if configured → sign in → gallery.
2. Create a Medium room → place a desk → wait for Saved on device → close app.
3. Disable network → restart → Resume. The desk remains editable. Join and hosting explain why they need internet. Explicit sign-out requires login again and hides the previous account's saves.

### Decorate a room

1. Tap a category and model. A translucent preview follows the selected support. Toggle grid, rotate, confirm or cancel.
2. Tap an existing item for Move, Rotate, Color, Duplicate and Delete. A failed drop shows the reason and restores the original transform. A support with children explains which items need moving.
3. Select a frame → Choose photo → Android picker → crop/preview compressed image → confirm. In co-op explain that the partner sees it and the host retains it. Cancel or failed upload keeps the previous photo.
4. Change wall finish and lighting. Undo a personal change. If blocked by another player's edit, show why and keep the newer state.

### Visit and return

1. Host opens co-op → enables sharing → publication completes → shares the code privately. Guest chooses Join → enters code → sees the same room and both player names.
2. Guest moves a lamp while host changes a wall. Both see acknowledgements. On a conflicting revision refresh and retry. Trying to grab a reserved object displays the editor's name.
3. Both enter Walk independently. Choose opposite views, sit side by side, stand and toggle a lamp. A third-person camera change never moves the partner's camera.
4. Guest leaves → host ends sharing → host reopens offline after local sync. The guest's lamp change and host's wall change persist. Guest has no independent room card.
5. Host invites again. Guest enters Walk standing at their own saved location and view, or nearby clear floor. No seat is preoccupied.

### Interrupted session

Show a blocking reconnect overlay when the host is unreachable. Disable edits, display the remaining 60-second window and provide Leave. Successful recovery reloads committed state and discards stale previews. Expiry, removal or intentional session end returns the guest to gallery with a specific explanation. An unfinished host sync shows Recovery pending and preserves both versions if edits diverge.

### Android Back

Dismiss the top dialog or cancel a preview first. From Photo Mode return to the previous camera. From Walk stand and return to Build. From Build return to gallery after local persistence. During co-op confirm Leave or End sharing before exiting. Never label pending network edits as saved.
