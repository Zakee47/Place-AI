

# Fix Edge Function Reliability Issues

## Root Cause

The Edge Function platform kills the function after ~200 seconds. Kling video generation on fal.ai typically takes 3-5+ minutes. The function gets shut down mid-poll, so the completed video URL is never saved to the database.

The `check-generation` function exists to recover these, but additional bugs prevent it from working in all cases.

## Issues to Fix

### 1. Timeout incorrectly marks generation as "failed" (Critical)

**Current behavior (line 158-164):** When polling runs out, the code sets `status: "failed"` with "Generation timed out." But fal.ai is still processing -- the video will complete. This "failed" status prevents `check-generation` from finding and recovering the generation.

**Fix:** Keep status as `"processing"` on timeout. Return a 200 response with `{ status: "processing", generationId }` so the frontend knows to use Check Status later.

### 2. No error checking on critical database writes (Critical)

**Current behavior (line 106-108):** The `fal_request_id` save is fire-and-forget. If this write fails, the generation becomes permanently unrecoverable -- there's no way to look it up on fal.ai.

**Fix:** Check the result of the `fal_request_id` save. If it fails, return an error immediately.

### 3. `result_url` can be saved as null on "completed" (High)

**Current behavior (line 167):** `resultData.video?.url || null` could be null if fal.ai changes its response shape. The generation gets marked "completed" with no video to play.

**Fix:** Validate that `videoResultUrl` is a non-empty string before marking as completed. If missing, mark as failed with "No video URL in response."

### 4. Settings field gets overwritten instead of merged (Medium)

**Current behavior (line 174):** `settings: { fal_request_id, fal_result }` replaces the entire JSON field. Any previously stored metadata is lost.

**Fix:** Use spread operator to merge: `settings: { ...existingSettings, fal_request_id, fal_result }`.

### 5. `check-generation` query too narrow (Medium)

**Current behavior (Studio.tsx line 220):** Only queries for `status: "processing"`. Generations incorrectly marked as "failed" (from timeout) can't be recovered.

**Fix:** Query the most recent generation for the project regardless of status, as long as it has a `fal_request_id`. The `check-generation` edge function already handles all statuses.

### 6. Frontend doesn't handle "processing" timeout response (Medium)

**Current behavior:** `handleGenerate` expects either success with a video URL or an error. After fix #1, it can also receive a 200 with `status: "processing"`.

**Fix:** Handle this response by showing a message like "Generation is taking longer than expected. Use Check Status to retrieve it when ready."

## Technical Changes

### File: `supabase/functions/generate-video/index.ts`

- **Lines 158-165 (timeout):** Instead of setting `status: "failed"`, leave as `"processing"` and return `{ status: "processing", generationId, message: "Still generating, use check-generation to retrieve" }`
- **Lines 106-108 (fal_request_id save):** Add error checking -- if the DB write fails, log the error and return a 500
- **Lines 167-175 (result handling):** Check `videoResultUrl` is truthy before marking completed; merge settings with spread operator

### File: `supabase/functions/check-generation/index.ts`

- **Lines 56-62:** Allow checking generations with `status: "failed"` that have a `fal_request_id` -- these may be recoverable timeout victims

### File: `src/pages/Studio.tsx`

- **Lines 216-222:** Remove `.eq("status", "processing")` filter so `checkGenerationStatus` can recover generations in any status
- **Lines 190-208:** Handle `response.data.status === "processing"` from `handleGenerate` -- show a "check back later" message instead of treating as failure

