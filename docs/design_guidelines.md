# Design guidelines • A room you can touch

[Screen flows](SCREEN_FLOWS.md) · [Technical plan](TECHNICAL_PLAN.md)

Keep the room prominent. Use warm cutaway walls, softly beveled low-poly furniture, subtle contact shadows and original silhouettes. Make the gallery thumbnails recognizable by room layout. Preserve the same materials, scale and proportions in both Walk cameras.

## Proposed tokens

| Token | Value and use |
| --- | --- |
| Canvas / panel | Oat #F4EFE6 / ivory #FFFCF6. Use opaque panels behind text over 3D. |
| Ink / secondary | #282F2B / #495B51 for labels and explanatory copy |
| Primary | Pine #285844 with white text for selected actions |
| Accent | Apricot #F2BB84 with ink text for focus and active previews |
| Error | Brick #94382C with white text, icon and reason |
| Type | Android system sans, 24/30 title, 18/24 section, 16/22 body, 14/20 label in CSS px at default scale. Use rem and support scaling. |
| Spacing | 4, 8, 12, 16, 24 and 32 CSS px. Keep 12 px inside safe areas. |
| Shape | 12 px control radius, 20 px sheet radius, circular thumbstick |
| Elevation | One soft overlay shadow, 0 4px 16px rgba(40,47,43,.16). Reserve cast shadows for key scene lights. |

## Landscape layout

- **Compact** below 720 CSS px wide or 400 high. One collapsible side sheet at a time. Scroll the catalog horizontally. Collapse secondary tools into More. Avoid covering the selected item by panning the camera.
- **Standard** 720–1023 wide with sufficient height. Use a 264 px catalog, top save and session strip, and contextual bottom tools.
- **Wide** from 1024 wide with sufficient height. Use a 320 px catalog and centered dialogs up to 480 px. Keep the middle open. Compact height takes precedence.
- Respect display cutouts, gesture navigation and keyboard insets. Keep buttons at least 48 × 48 CSS px with 8 px gaps. Never shrink touch targets to fit.

## Reusable controls and input

| Context | Interaction and feedback |
| --- | --- |
| Gallery | Thumbnail card, room name, last saved status and Resume. Keep Character, Join and New Room reachable without scrolling. |
| Build | Drag empty space to orbit, pinch to zoom, two fingers to pan. Tap selects. Only a selected item's move handle starts a drag. Offer tap-to-place and step buttons as alternatives. |
| Placement | Show contact shadow, support outline and checkmark. Invalid positions show a crossed outline and text such as “Move the mug first.” Cancel restores the last committed state. |
| Walk | Left thumbstick moves relative to facing. Right drag looks. Fixed camera switch and labeled Sit, Lie down, Stand or Lamp action appear within thumb reach. Offer directional tap controls. |
| Character | Preview beside a single category of labeled swatches. Use a checkmark for selection. Keep Save and Cancel visible. |
| Co-op | Name and icon on reserved objects. Distinguish Saving, Saved on device, Shared, Reconnecting and Retry with text. A countdown must not steal focus every second. |
| Photo Mode | Hide HUD and partner labels from output. Capture the rendered frame before presenting the review sheet. |

## Comfort and accessibility

Use semantic DOM buttons with TalkBack names, visible focus and logical traversal. Offer an accessible item list for selecting small or obscured objects. Announce errors once. Aim for 4.5:1 text contrast and 3:1 for large text and controls. Verify on device at enlarged font sizes and in every lighting mood.

Avoid head bob, forced zoom and flashing effects. Respect reduced motion. Provide mute for short original Web Audio pop, click, rotate and delete effects. Sound is never the only confirmation. Use ambient fill for Night and limit shadow-casting lights so lamp changes remain readable on mobile.
