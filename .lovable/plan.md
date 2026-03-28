

# Enhance Prompt Generation with Video Context

## Problem

Currently, the `generate-prompt` edge function only receives annotation coordinates, product image flags, and optional user text. It has **no access to the actual video**, so it generates generic prompts without understanding the scene content (lighting, objects, surfaces, camera angle, etc.).

## Solution

Send the video URL to the `generate-prompt` function so it can use Gemini's multimodal (video understanding) capability to analyze the video frame at the annotated region and generate a context-aware prompt for the Kling model.

## Changes

### 1. `supabase/functions/generate-prompt/index.ts`
- Accept a new `videoUrl` parameter in the request body
- Change the AI request from text-only to **multimodal** — include the video as a `video_url` content part alongside the text system prompt
- Update the system prompt to instruct the model to:
  - Describe what it sees in the video at the annotated region (surface type, lighting, colors, camera movement)
  - Combine that scene understanding with the annotation position to craft a Kling-optimized prompt
  - Reference @Element1 and @Video1 appropriately

### 2. `src/pages/Studio.tsx` (line ~586)
- Add `videoUrl` to the `generate-prompt` invocation body so the edge function receives the video

### 3. `src/pages/VideoEditor.tsx` (line ~680)
- Add `videoUrl` (the selected clip URL or full video URL) to the `generate-prompt` invocation body

