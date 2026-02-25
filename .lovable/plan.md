

# Enhanced Video Annotator: Translucency, Corner Handles, and Undo/Redo

## Overview

Upgrade the VideoAnnotator with three improvements:
1. Translucent fill on shapes while drawing and after completion (so the video underneath remains visible)
2. Draggable corner handles on finished shapes for adjustment
3. Undo/Redo history stack

## Changes (all in `src/components/VideoAnnotator.tsx`)

### 1. Translucent Shapes

The current fill is already `hsla(var(--primary), 0.15)` which provides some translucency. We will increase visibility slightly while keeping it see-through, and ensure the freehand preview also fills translucently (currently it only strokes during drawing). We'll use `rgba` with a consistent ~20% opacity fill and a dashed or solid 2px border.

### 2. Draggable Corner Handles

After a shape is finalized, render small circular handles at:
- **Box**: 4 corners + 4 edge midpoints (8 handles total, or just 4 corners for simplicity)
- **Freehand**: The bounding box corners (4 handles)

**Interaction model:**
- Add a new interaction state: `draggingHandle` (which handle index is being dragged)
- On `mouseDown`, first check if the click is near a handle (within ~8px threshold). If so, enter handle-drag mode instead of starting a new drawing
- On `mouseMove` while dragging a handle, update the annotation coordinates accordingly:
  - For box: adjust x/y/width/height based on which corner is moving
  - For freehand bounding box: scale all points proportionally
- On `mouseUp`, finalize the adjusted annotation and push to history
- Handles are drawn as small filled circles (6px radius) with the primary color

### 3. Undo/Redo

- Add a `history` state: `useState<AnnotationData[]>([])` -- stack of past annotations
- Add a `historyIndex` state: `useState<number>(-1)` -- current position in history
- Every time an annotation is created or adjusted, push it onto the history stack (truncating any future entries if we've undone)
- Undo: decrement index, restore that annotation (or null if index = -1)
- Redo: increment index, restore that annotation
- Add Undo/Redo buttons with `Undo2` and `Redo2` icons from lucide-react
- Keyboard shortcuts: Ctrl+Z for undo, Ctrl+Shift+Z for redo

### Implementation Details

**New state variables:**
```
const [history, setHistory] = useState<(AnnotationData | null)[]>([]);
const [historyIndex, setHistoryIndex] = useState(-1);
const [draggingHandle, setDraggingHandle] = useState<number | null>(null);
```

**Handle hit detection:**
```
const HANDLE_RADIUS = 8; // pixels
const getHandlePositions = (ann, canvas) => {
  // For box: return 4 corner positions [{x, y}, ...]
  // For freehand: return bounding box 4 corners
};
const hitTestHandles = (coords, handles) => {
  // Return index of handle within HANDLE_RADIUS, or -1
};
```

**Modified mouseDown flow:**
1. If annotation exists, check if click is on a handle -> start dragging
2. Otherwise, start new drawing as before

**Modified mouseMove flow:**
1. If `draggingHandle !== null`, update annotation based on handle movement
2. If `drawing`, existing draw logic
3. Otherwise, check handle hover to change cursor

**pushToHistory helper:**
```
const pushToHistory = (ann: AnnotationData | null) => {
  setHistory(prev => [...prev.slice(0, historyIndex + 1), ann]);
  setHistoryIndex(prev => prev + 1);
  setAnnotation(ann);
  onAnnotationChange(ann);
};
```

**Undo/Redo handlers:**
```
const undo = () => {
  if (historyIndex < 0) return;
  const newIndex = historyIndex - 1;
  setHistoryIndex(newIndex);
  const ann = newIndex >= 0 ? history[newIndex] : null;
  setAnnotation(ann);
  onAnnotationChange(ann);
};
const redo = () => {
  if (historyIndex >= history.length - 1) return;
  const newIndex = historyIndex + 1;
  setHistoryIndex(newIndex);
  setAnnotation(history[newIndex]);
  onAnnotationChange(history[newIndex]);
};
```

**Updated toolbar:**
```
[Box] [Draw] | [Undo] [Redo] | [Clear]   "Box: 30%, 50%"
```

### Drawing the handles in `redraw()`

After drawing the annotation shape, if not currently in drawing mode, render handles:
```
// Draw small circles at each corner
ctx.fillStyle = "hsl(var(--primary))";
ctx.strokeStyle = "white";
ctx.lineWidth = 2;
for (const handle of handles) {
  ctx.beginPath();
  ctx.arc(handle.x, handle.y, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}
```

### Cursor changes

- Default: crosshair (for drawing)
- Over a handle: `grab` cursor
- Dragging a handle: `grabbing` cursor

## Files Changed

- **`src/components/VideoAnnotator.tsx`** -- All changes are in this single file

