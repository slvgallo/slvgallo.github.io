# Online Portfolio by slvgallo

Personal website hosted on GitHub Pages: [slvgallo.github.io](https://slvgallo.github.io/).

## Shared 3D viewer

The portfolio uses the bundled viewer in `viewers/3d/` for all interactive
3D models, including FAT and STEP SEQUENCER Ver. 3.0. It originated in
`slvgallo/3d-viewer`. The repository includes Three.js, the Meshopt decoder,
and their licenses.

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

Automated tests cover deferred loading, retry, message validation, settings
synchronization, and scroll and focus restoration.

### Saved render look

Look offers **Standard**, **Soft studio**, and **Custom**.
Standard enables geometry-derived shadows; Soft studio defaults to shadows off.
Each work selects its initial look and can define its own Custom settings.
Presets do not change the camera, navigation, or auto-rotation. Session edits
are reset on reload. Shadows use model geometry and a filtered shadow map.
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
- `look`: `saved`, `studio`, or `work` selects the initial Look.
- `settings`: field values for Custom (e.g. `auto-rotate`, `view-mode`).
- `work.base`: shared preset ID used as the base for Custom.
- `work.settings`: work-specific overrides; keys match the viewer controls.
- Add shared presets to `lookPresets` in `viewers/3d/js/render-presets.mjs`
  with a unique ID, label, profile (`saved` or `studio`), and settings.
  The Look menu is generated automatically; `work` is reserved.
- `camera.framingPadding`: automatic framing margin, 1–3; FAT uses 1.12.
- Optional `camera.position`, `camera.target`: three numbers in normalized model
  coordinates (longest dimension is 2). Specify both to control the starting view.
- Optional `camera.modelRotation`: XYZ Euler angles in radians.
- `rotationSpeed`: radians per second, 0–10.

Shared looks are independent of work overrides. Custom merge the base
look, `settings`, and `work.settings`. Reset restores the selected Look.
Reload restores the configured initial look. Expanded views receive the same
configuration plus current session settings. Editing JSON does not change other
works. `npm run dev` watches both `works/` and `viewers/`.
