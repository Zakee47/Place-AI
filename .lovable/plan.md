

# Fix Edge Function Timeout: Async Generation Pattern

## Problem

The `generate-video` edge function polls fal.ai synchronously for up to 5 minutes inside a single HTTP request. Supabase edge functions have a wall-clock timeout (~150 seconds), so the connection drops and users see "Failed to send a request to the Edge Function" with no useful feedback.

## Solution

Split the workflow into two steps:
1. **Submit** (generate-video): Submit the job to fal.ai, save the `request_id`, and return immediately
2. **Poll** (check-generation): Frontend polls periodically using the existing check-generation function

## Changes

### 1. `supabase/functions/generate-video/index.ts` -- Remove polling loop

Remove the entire polling loop (lines ~120-175) and the result-handling code after it. The function should:

- Submit to fal.ai queue (existing code, keep as-is)
- Save the `fal_request_id` to the generation record (existing code, keep as-is)
- Return immediately with `{ status: "processing", generationId: generation.id }` instead of waiting

This reduces the function from ~5 min execution to ~2 seconds.

Remove these sections:
- The `maxPolls`/`pollInterval` polling loop (~lines 120-165)
- The post-poll timeout handling (~lines 167-175)
- The post-poll result validation and DB update (~lines 177-210)

The function's response shape becomes:
```text
{ status: "processing", generationId: "<uuid>" }
```

### 2. `src/pages/Studio.tsx` -- Auto-poll after submission

Update `handleGenerate` to:

- After a successful submission response (`status: "processing"`), start automatic polling using `checkGenerationStatus()` on an interval (every 10 seconds)
- Show a progress indicator with a message like "Video is being generated. Checking status automatically..."
- Stop polling when status becomes "completed" or "failed"
- Keep the manual "Check Status" button as a fallback

Implementation approach:
- Add a `useEffect` or `useRef`-based interval that calls `checkGenerationStatus()` every 10 seconds when `project?.status === "processing"`
- Clear the interval when status changes to "completed" or "failed"
- Update the response handling in `handleGenerate`: since the function now always returns `{ status: "processing" }`, handle that as the normal success path (not a timeout edge case)

### 3. `supabase/functions/check-generation/index.ts` -- No changes needed

The recent fix already handles the result fetching correctly with the `response_url` fallback and 422 error parsing. No changes needed here.

## Technical Summary

```text
generate-video/index.ts:
  - Remove polling loop (lines ~120-210)
  - Return immediately after fal.ai queue submission with generationId
  - Keep error handling for submission failures (422, 400, etc.)

Studio.tsx:
  - handleGenerate: treat "processing" as normal response, start auto-polling
  - Add polling interval (10s) when project.status === "processing"
  - Clear interval on "completed" or "failed"
  - Keep manual "Check Status" button
```

## What This Fixes

| Scenario | Before | After |
|---|---|---|
| Normal generation (2-5 min) | Edge function times out, "Failed to send request" | Returns instantly, frontend polls every 10s |
| Very fast generation (<2 min) | Sometimes works | Frontend picks it up on first poll |
| fal.ai submission error (422) | Error surfaced correctly | Same (no change) |
| User refreshes during generation | Must manually click "Check Status" | Auto-polling resumes if status is "processing" |
