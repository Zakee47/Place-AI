

# Video Annotation for Product Placement

## Overview

Add an interactive annotation layer on top of the uploaded video in Step 2, allowing users to mark where they want the product placed. The annotation data feeds into an AI agent that auto-generates or refines prompts following model-specific rules (e.g., Kling's `@Element1` / `@Video1` syntax). Users can also manually edit the prompt.

## How It Works

1. In Step 2, the uploaded video is displayed with a canvas overlay
2. User draws on the video using one of two tools:
   - **Selection Box**: Click and drag to draw a rectangle over the placement area
   - **Freehand**: Draw freely to outline the placement region
3. Annotations can be cleared and redrawn
4. A "Generate Prompt with AI" button sends the annotation data (bounding box coordinates or path points, normalized 0-1) plus the video context to a backend function
5. The backend function calls Lovable AI to produce a model-appropriate prompt (e.g., "Place the product from @Element1 on the table at the marked region, matching scene lighting. Use @Video1 as the base video.")
6. The AI-generated prompt populates the prompt textarea; the user can edit it further
7. Users can still skip annotation entirely and write prompts manually

## UI Layout for Step 2

```text
+-----------------------------------------------+
| Product & Prompt                              |
| Upload reference images and annotate video    |
+-----------------------------------------------+
|                                               |
|  +-------------------+  +-------------------+ |
|  | Video Preview      |  | Reference Images  | |
|  | with Canvas        |  | (Element)         | |
|  | Overlay            |  |                   | |
|  |  [annotation here] |  | [img] [img] [+]  | |
|  |                    |  |                   | |
|  +-------------------+  | Frontal Image     | |
|  | [Box] [Draw] [Clear] | [img or upload]   | |
|  +-------------------+  +-------------------+ |
|                                               |
|  Prompt                                       |
|  +------------------------------------------+ |
|  | [textarea with prompt]                    | |
|  +------------------------------------------+ |
|  [Generate Prompt with AI]                    |
|  "Use @Element1 for product, @Video1 for vid" |
|                                               |
|  [Back]                        [Next: Generate]|
+-----------------------------------------------+
```

## Changes

### 1. New Component: `src/components/VideoAnnotator.tsx`

A canvas-based annotation component that overlays on a video frame.

**Props:**
- `videoUrl: string` -- the uploaded video URL
- `onAnnotationChange: (annotation: AnnotationData | null) => void`

**Features:**
- Renders the video (paused on first frame or user-selected frame) with a `<canvas>` overlay sized to match
- Two drawing modes toggled by buttons: `box` (rectangle) and `freehand` (path)
- **Box mode**: mousedown sets start point, mousemove draws preview rectangle, mouseup finalizes
- **Freehand mode**: mousedown starts path, mousemove adds points, mouseup finalizes
- Clear button resets the canvas
- Outputs normalized coordinates (0-1 range relative to video dimensions) so annotations are resolution-independent

**AnnotationData type:**
```typescript
type AnnotationData = {
  type: "box";
  x: number; y: number; width: number; height: number; // all 0-1
} | {
  type: "freehand";
  points: { x: number; y: number }[]; // all 0-1
  boundingBox: { x: number; y: number; width: number; height: number };
};
```

### 2. New Edge Function: `supabase/functions/generate-prompt/index.ts`

Calls Lovable AI to generate a model-appropriate prompt from the annotation context.

**Input:**
```json
{
  "annotation": { "type": "box", "x": 0.3, "y": 0.5, "width": 0.2, "height": 0.3 },
  "model": "kling",
  "hasElementImages": true,
  "hasFrontalImage": false,
  "userContext": "optional extra instructions from user"
}
```

**System prompt sent to AI:**
```
You are a prompt engineer for AI video editing models.
Given an annotation marking where a product should be placed in a video,
generate a concise, effective prompt.

Rules for the Kling model:
- Use @Element1 to reference uploaded product images
- Use @Video1 to reference the source video
- Describe the placement location, lighting match, and natural integration
- Keep the prompt under 200 words

The user has annotated a region at approximately [annotation coordinates as
percentage position description, e.g. "center-right of the frame, lower half"].
```

**Returns:** `{ prompt: string }`

### 3. Update `src/pages/Studio.tsx` -- Step 2 Section

- Add `annotation` state: `useState<AnnotationData | null>(null)`
- Add `generatingPrompt` loading state
- Import and render `VideoAnnotator` component showing the uploaded video with overlay
- Add "Generate Prompt with AI" button below the prompt textarea
- On click, calls the `generate-prompt` edge function with annotation data and model info
- Response populates the prompt textarea (user can still edit)
- Save annotation data to `projects.settings` JSON field for persistence

### 4. Update `supabase/config.toml`

Add the new edge function entry:
```toml
[functions.generate-prompt]
verify_jwt = false
```

## Files Changed

- **New**: `src/components/VideoAnnotator.tsx` -- Canvas overlay annotation component
- **New**: `supabase/functions/generate-prompt/index.ts` -- AI prompt generation
- **Modified**: `src/pages/Studio.tsx` -- Integrate annotator into Step 2, add AI prompt button
- **Modified**: `supabase/config.toml` -- Register new function

## Technical Notes

- The canvas uses `position: absolute` over the video element, both wrapped in a `position: relative` container
- Video is paused and seeked to frame 0 for annotation; user can scrub to pick a frame
- Annotation coordinates are normalized (0-1) so they work regardless of display size
- The `projects.settings` JSONB column already exists and can store annotation data without a migration
- The AI prompt generation uses `google/gemini-3-flash-preview` (default Lovable AI model) via the gateway
- Model-specific prompt rules are embedded in the system prompt of the edge function, making it easy to add rules for future models

