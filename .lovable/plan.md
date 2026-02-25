
Goal: fix the annotation overlay so it is truly translucent (not black) and users can clearly see the video behind it.

What I found:
- The current canvas colors use strings like `hsla(var(--primary), 0.5)` and `hsl(var(--primary))`.
- On `<canvas>`, CSS variable syntax inside color strings is not reliably resolved, so the browser falls back to default black fill/stroke.
- That’s why your 50% opacity update still appears as a dark/black overlay.

Implementation plan:

1) Replace canvas color assignment with resolved theme colors
- In `src/components/VideoAnnotator.tsx`, add a small helper that reads `--primary` from `getComputedStyle(document.documentElement)`.
- Build explicit canvas-safe color strings from that value:
  - Stroke: `hsl(<resolved-primary>)`
  - Fill: `hsl(<resolved-primary> / 0.5)` (50% opacity)
- Add a fallback color if `--primary` is unavailable (to avoid black fallback).

2) Apply the resolved colors everywhere annotation is rendered
- In `redraw()` (finalized shape drawing), replace:
  - `ctx.strokeStyle = "hsl(var(--primary))"`
  - `ctx.fillStyle = "hsla(var(--primary), 0.5)"`
- In `handleMouseMove()` (live drawing preview), apply the same resolved stroke/fill.
- For corner handles, also replace `hsl(var(--primary))` with the resolved solid primary color so handle color stays consistent with shape color.

3) Keep opacity exactly at 50%
- Ensure both box and freehand overlays use the same fill alpha (`0.5`) so behavior matches your request and is visually consistent.

4) Preserve existing behavior (no functional regressions)
- Keep current drawing modes (box/freehand), corner-adjustment logic, and undo/redo history unchanged.
- This change is strictly about fixing color parsing and visibility.

5) Validation checklist after implementation
- Draw box annotation: background video remains clearly visible through fill.
- Draw freehand annotation: same 50% translucent behavior.
- Drag corners: updated shape remains translucent while moving.
- Undo/redo: restored states render with correct translucent fill.
- Verify in both light and dark themes to ensure theme color is applied correctly.

Technical note:
- Root cause is canvas color parsing with unresolved CSS custom property syntax.
- Resolving the CSS variable first and passing plain `hsl(...)` strings to canvas is the reliable fix.
