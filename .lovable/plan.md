

# Video Editor Workflow

## Overview

Build the Video Editor as the second workflow option. It uses Gemini video understanding (via Lovable AI gateway) to analyze videos for product placement opportunities, lets users chat with an AI agent about the video, select and clip segments, then generate AI product placements on those clips.

Step 6 (FFMPEG reinsertion) is noted but deferred -- true server-side video concatenation requires ffmpeg binaries which aren't available in edge functions. We'll flag this as a future enhancement and for now provide the generated clip as a standalone download (same as the clip workflow).

## Architecture

```text
WorkflowSelect
  |-- "Video Clip" -> /studio/:id (existing, unchanged)
  |-- "Video Editor" -> /editor/:id (NEW)

VideoEditor page - 5 steps:
  1. Upload Video (MP4, up to 5 min)
  2. Product Images (reference + frontal)
  3. Video Editor + AI Analysis + Chat
  4. Product & Prompt (annotation + AI prompt gen)
  5. Generate & Review
```

## Files to Create

### 1. `supabase/functions/analyze-video/index.ts`

Edge function with two modes, both using Lovable AI gateway (`google/gemini-2.5-pro` for best video understanding):

**Mode: `scan`**
- Receives: `videoUrl`, `productDescription` (optional)
- Sends video URL to Gemini with a system prompt asking it to identify product placement opportunities
- Uses tool calling to extract structured proposals: `timestamp_start`, `timestamp_end`, `confidence` (0-100), `reasoning`
- Returns JSON array of proposals

**Mode: `chat`**
- Receives: `videoUrl`, `messages` (conversation history), `productContext` (optional)
- Streams SSE responses from Gemini with video context
- The AI agent understands the video and can discuss placement timing, surface detection, etc.
- Returns SSE stream

Both modes pass the video URL to Gemini using the OpenAI-compatible `video_url` content part format through the Lovable AI gateway. The video is already hosted publicly in the `videos` storage bucket, so Gemini can access it directly.

### 2. `src/pages/VideoEditor.tsx`

Main page with 5-step wizard. Key details per step:

**Step 1 - Upload Video**: Identical UI pattern to Studio step 1 but allows videos up to 5 minutes. Uploads to `videos` bucket, saves URL to `projects.video_url`.

**Step 2 - Product Images**: Upload up to 4 reference images + optional frontal. Same UI as Studio step 2's image section. Images held in component state for use in Step 4.

**Step 3 - Video Editor & AI Analysis**: The core new feature.
- Top section: `<video>` player with controls
- On entering step 3 (with video uploaded), show "Scanning video for placement opportunities..." loading state, then call `analyze-video` edge function in `scan` mode
- Results render as **Placement Proposal Cards** below the video
- Below proposals: **AI Chat Panel** -- streaming chat for discussing video content and placements
- **Manual clip controls**: Two number inputs or a range slider for setting in/out points (MM:SS format). User can also click "Select" on a proposal card to auto-fill these.
- "Confirm Clip" button saves `clip_start` and `clip_end` to `project.settings` and advances to Step 4

**Step 4 - Product & Prompt**: Same layout as Studio step 2 (VideoAnnotator + images + prompt). Key differences:
- Video player constrained to the clipped range (clip_start to clip_end)
- Images pre-populated from Step 2 state
- Uses existing `generate-prompt` edge function for AI prompt generation

**Step 5 - Generate & Review**: Same as Studio step 3. Calls `generate-video` with the video URL and prompt. Shows before/after. Includes polling logic for status checks.

### 3. `src/components/PlacementProposalCard.tsx`

Card component showing:
- Timestamp range badge (e.g., "00:12 - 00:18")
- Confidence score as a colored progress bar (green >70, yellow >40, red <40)
- AI reasoning text (2-3 lines)
- "Select" button that sets the clip range

Props: `timestampStart: string`, `timestampEnd: string`, `confidence: number`, `reasoning: string`, `selected: boolean`, `onSelect: () => void`

### 4. `src/components/PlacementChat.tsx`

Chat panel component:
- Message list with user/assistant bubbles
- Text input with send button
- Streams responses from `analyze-video` edge function (mode: "chat")
- Passes full conversation history + video URL on each request
- Renders markdown in assistant messages
- Can include timestamp references that the user can click to seek the video

Props: `videoUrl: string`, `productContext?: string`, `onTimestampClick?: (seconds: number) => void`

## Files to Edit

### 5. `src/pages/WorkflowSelect.tsx`

- Enable the "Video Editor" card (remove `cursor-not-allowed`, `opacity-60`, `border-dashed`, "Coming Soon" badge)
- Add `selectEditor` handler: sets `workflow: "editor"`, navigates to `/editor/:id`

### 6. `src/App.tsx`

- Import `VideoEditor` page
- Add route: `<Route path="/editor/:id" element={<VideoEditor />} />`

### 7. `supabase/config.toml`

- Add `[functions.analyze-video]` with `verify_jwt = false`

## Technical Details

### Gemini Video Analysis via Lovable AI Gateway

The `analyze-video` edge function sends the video URL to Gemini through the Lovable AI gateway. Since the gateway supports OpenAI-compatible format and Gemini models:

```typescript
// Scan mode - structured output via tool calling
const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${LOVABLE_API_KEY}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    model: "google/gemini-2.5-pro",
    messages: [
      { role: "system", content: "You are a video analysis expert..." },
      { role: "user", content: [
        { type: "video_url", video_url: { url: videoUrl } },
        { type: "text", text: "Analyze this video..." }
      ]}
    ],
    tools: [{
      type: "function",
      function: {
        name: "placement_proposals",
        parameters: {
          type: "object",
          properties: {
            proposals: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  timestamp_start: { type: "string", description: "MM:SS format" },
                  timestamp_end: { type: "string", description: "MM:SS format" },
                  confidence: { type: "number", minimum: 0, maximum: 100 },
                  reasoning: { type: "string" }
                },
                required: ["timestamp_start", "timestamp_end", "confidence", "reasoning"]
              }
            }
          },
          required: ["proposals"]
        }
      }
    }],
    tool_choice: { type: "function", function: { name: "placement_proposals" } }
  }),
});
```

For chat mode, streaming is enabled with `stream: true` and the response body is piped as SSE.

### Video Clipping Approach

No server-side video splitting. Instead:
- Store `clip_start` and `clip_end` (in seconds) in `project.settings`
- The video player in Step 4 uses `currentTime` to start at `clip_start` and pauses at `clip_end`
- The full video URL is sent to `generate-video` -- the AI model processes the full video but the prompt references the specific timestamp range
- Step 6 (FFMPEG reinsertion) is deferred as a future feature since edge functions don't support ffmpeg binaries

### Streaming Chat Implementation

Frontend uses the SSE streaming pattern from the Lovable AI docs:
- `fetch` with `ReadableStream` reader
- Line-by-line SSE parsing
- Token-by-token rendering into the last assistant message
- Handles `[DONE]`, 429, 402 errors

## Data Flow

```text
1. User selects "Video Editor" -> workflow: "editor" saved to project
2. Upload video -> videos bucket -> project.video_url
3. Upload product images -> held in component state
4. Enter Step 3 -> auto-triggers scan API call
5. Gemini analyzes video -> returns placement proposals
6. User reviews proposals, chats with AI agent
7. User selects/adjusts clip range -> saved to project.settings
8. Step 4: Annotate clipped segment, generate AI prompt
9. Step 5: generate-video called -> poll via check-generation -> show result
```

## Summary of Changes

| File | Action | Purpose |
|------|--------|---------|
| `src/pages/VideoEditor.tsx` | Create | Main 5-step editor page |
| `src/components/PlacementProposalCard.tsx` | Create | Proposal card UI |
| `src/components/PlacementChat.tsx` | Create | Streaming AI chat panel |
| `supabase/functions/analyze-video/index.ts` | Create | Gemini video analysis (scan + chat) |
| `src/pages/WorkflowSelect.tsx` | Edit | Enable Video Editor option |
| `src/App.tsx` | Edit | Add /editor/:id route |
| `supabase/config.toml` | Edit | Add analyze-video function config |

