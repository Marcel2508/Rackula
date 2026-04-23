# Visual cabling between placed devices

## Summary

Adds a **visual cabling** workflow to Rackula: enter cable mode, click two
devices, fill in a small dialog, and see the cable rendered as a curved path
overlaid on the canvas. Cables follow devices as they move, persist in
`.Rackula.zip` archives, and cascade on device/rack deletion (undoable).

The underlying `Cable` data type, Zod schema, store CRUD API, and YAML
serialisation already existed on `main` — this PR adds the **UI, rendering,
cable mode, and the cascade-on-delete glue** that connect them into a
user-visible feature.

## Motivation

Homelabbers using Rackula to document their racks want a way to show not just
what devices are in the rack but _how they connect_. Visual cabling closes
that gap without requiring port-level modelling of every device.

## What's new

- **Cable mode** (`C` shortcut or toolbar button): click a device, click a
  second device, fill in a dialog.
- **`CableOverlay`** SVG component — a sibling of the panzoom container that
  renders cables as cubic Béziers in screen space. Endpoints are recomputed
  per animation frame so cables follow device drag and panzoom automatically.
- **`CableDialog`** — create / edit / delete a cable. Fields: from port, to
  port, type (enum), optional color override, optional length (m), optional
  label. Validation errors are shown inline.
- **Cable mode store** (`cableMode.svelte.ts`) — tracks active state,
  pending source device, current editing id, and transient errors. Escape
  cancels cable mode, clicking the canvas empty space clears the pending
  source without leaving the mode.
- **Cascade-on-delete**: deleting a device or rack now also removes any
  cables attached to it. Both are captured by the existing command (undo/redo)
  system, so `Ctrl+Z` restores devices _and_ their cables.
- **Cable icon**, toolbar button with active state, cable-mode banner in the
  canvas, and `crosshair` cursor while active.

## Architecture notes

- Rendering lives in a single new component (`CableOverlay.svelte`); nothing
  is coupled into `Rack.svelte` or `RackDevice.svelte` beyond adding a
  `data-placed-device-id` attribute so the overlay can locate devices.
- The overlay uses `requestAnimationFrame` + DOM rect reads rather than
  subscribing to panzoom events. It keeps the code simple and handles pan,
  zoom, drag, window resize, and layout changes uniformly.
- Default colors come from a new `src/lib/constants/cables.ts` module using
  existing Dracula-palette CSS variables — no new color tokens.
- No new heavy dependencies. IDs are generated with the existing
  `generateId()` helper.

## Schema change

- `Layout.cables` is **optional**. Layouts written before this feature
  continue to load unchanged. The YAML serialiser only emits the `cables:`
  key when at least one cable exists.
- Documented the `Cable` field reference and validation rules in
  `docs/reference/SCHEMA.md`.

## Testing

- **Unit tests** (`src/tests/cables-store.test.ts`, 15 tests) — CRUD,
  validation (missing device, self-loop, duplicate including reversed
  endpoints), and cascade on device/rack deletion including undo
  restoration.
- **Round-trip tests** (`src/tests/cables-roundtrip.test.ts`, 4 tests) —
  serialize → parse preserves cables; empty cables produce no `cables:` key;
  layouts without a `cables` field parse as empty.
- **Cable-mode store** unit tests covering activate/toggle/clear and
  deactivation state.
- Full suite: **96 files / 1978 tests passing**. No changes to existing
  tests; no test suites removed.
- `npm run lint` clean. `npm run check` baseline unchanged (16 pre-existing
  errors, none in new code). `npm run build` passes.

### Screenshots

_Add screenshots/recording of the cable-mode flow here before merging._

## Follow-ups (intentionally out of scope)

- Port-level rendering to specific socket positions on device images.
- Cable tracing across patch panels.
- Auto-routing around obstacles / custom waypoints.
- BOM / cable length summary export.
- Drag-and-drop endpoint reconnection.
- Bulk cable CSV import/export.
- Multi-select of cables.
- Sidebar tab listing all cables (cables are currently edited by clicking
  them directly in the canvas).

## UX decisions to flag

- **Cable mode is mutually exclusive with device-drag mode.** Devices are not
  draggable while cable mode is active (click always goes to "set source" /
  "open dialog").
- **Clicking the same device twice in a row** shows an inline error and
  keeps the source selected, rather than clearing.
- **Clicking empty canvas with a pending source** clears the source but keeps
  cable mode on.
- **Cable routing** uses a simple Bézier offset to the right of the rack.
  For same-rack cables it adds a small horizontal bulge so the path doesn't
  lay flat on top of device faces. Port-level routing is a follow-up.
- **Cascade on device delete** — we remove attached cables rather than
  orphan-flagging them. Dangling cables have no meaningful geometry; cascade
  keeps undo/redo state simple, and `Ctrl+Z` restores everything.
