# Online Portfolio by slvgallo

Personal website hosted on GitHub Pages: [slvgallo.github.io](https://slvgallo.github.io/).

## Local 3D viewer pilot

`FAT` (`works/1407-4.html`) uses the bundled `viewers/3d/` instead of Sketchfab.
Source: `slvgallo/3d-viewer`, local snapshot `2698aacce2f99b54e99e3c0abde6815d4a149ae9`;
model: `works/1407-4/model.glb`. Three.js and its MIT license are included. The original
Desktop checkout is unchanged. Other Sketchfab works remain unchanged.

Run `npm run dev`, then visit http://127.0.0.1:8080/works/1407-4.html.

- The iframe starts loading within 200px of the viewport. Inline and expanded viewers use the same original controls:
  drag to rotate, wheel/pinch to zoom, and the same settings panel. Gestures on
  the model operate the viewer; scroll the page outside the model area.
- Tap the expand icon to interact in a full-window dialog (also works without
  the native Fullscreen API). Close with × or Escape; page position is retained.
- English icon controls fade after 3 seconds; pointer movement, touch, or keyboard
  activity reveals them. Keyboard-focused controls and an open settings panel remain visible.
- Expansion creates a separate viewer; closing releases it. Camera position resets
  on the next expansion; appearance, lighting, navigation and auto-rotation
  settings are synchronized between inline and expanded views. The inline preview is hidden while expanded.
- Failed model/module/WebGL loading offers Retry. A 45-second timeout also
  exposes Retry if a frame cannot initialize. Expanded views lock background
  scrolling and restore the previous page position on close.

Manual QA: verify deferred model requests in Network; vertical swipes over the
inline model on iOS/Android; rotate/pinch in the expanded view; close and check
scroll position; keyboard focus/Escape; idle controls; model-load failure and
reopening. Embedding and expansion were confirmed locally by the owner.
The host controller is covered by automated tests for deferred loading, retry,
message origin/source validation, settings synchronization, and scroll/focus restoration. Real-device
touch behavior has not been verified by the agent (browser connection unavailable).

To revert the pilot, restore FAT's media type to `sketchfab` and its source to
`https://sketchfab.com/models/e343d751287f46e9baac23783ed7bf14/embed`.

### Saved render look

The approved RGB(235,235,235) FAT defaults are preserved in
`works/1407-4/viewer.json` as **Saved original**. FAT now opens with **Soft studio**; the standalone
viewer without a look parameter still opens with Saved original. **Settings → Look → Soft studio** is an optional comparison: matte pale
material, brighter lower hemisphere fill, gentler key lighting, warm background,
and a soft procedural contact shadow. Select Saved original to restore the approved values.
Presets do not change the camera, navigation, or auto-rotation. Settings are
session-only; reloading FAT starts with Soft studio. Studio is a real-time
approximation of the reference, not an offline-render match. Its contact shadow
is a diffuse footprint rather than a physically traced silhouette. The final
material and shadow were visually reviewed in Chrome on 2026-12-03.
For a static comparison use
`/viewers/3d/index.html?model=/works/1407-4/model.glb&config=/works/1407-4/viewer.json&rotate=off`.

## Shared 3D viewer configuration

`viewers/3d/` contains only reusable HTML, scripts, styles and Three.js.
`works/<id>/` owns the model and `viewer.json`; no per-model viewer HTML is needed.
Register a media item in `data/works.json` with `type: "viewer3d"`,
`src: "/works/<id>/model.glb"` (FBX/glTF also supported), and
`config: "/works/<id>/viewer.json"`. The build validates asset existence and
configuration, copies both directories, and generates the lazy iframe URL.

Configuration version 1:
- `look`: `saved` or `studio` selects the initial render profile.
- `settings`: common field values for this work (e.g. `auto-rotate`, `view-mode`).
- `presets.saved` / `presets.studio`: per-look field overrides. Keys match the
  controls in `viewers/3d/index.html`. See FAT's JSON for a complete example.
- `camera.framingPadding`: automatic framing margin, 1–3; FAT uses 1.12.
- Optional `camera.position`, `camera.target`: three numbers in normalized model
  coordinates (longest dimension is 2). Specify both to control the starting view.
- Optional `camera.modelRotation`: XYZ Euler angles in radians.
- `rotationSpeed`: radians per second, 0–10.

Order: built-in look → work settings → work look overrides → session edits.
Reset lighting/appearance restores the selected look's **work-specific** values.
Reload restores the configured initial look. Expanded views receive the same
configuration plus current session settings. Editing JSON does not change other
works. `npm run dev` watches both `works/` and `viewers/`.
