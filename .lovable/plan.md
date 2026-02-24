

# Surface fal.ai Errors to Users (Revised Plan)

## Problem

fal.ai validation errors (422, 400, etc.) are swallowed by edge functions and replaced with generic messages. Users see "Generation failed" with no actionable guidance. Additionally, the `check-generation` function has a URL bug preventing result retrieval for completed jobs.

## Changes

### 1. `supabase/functions/generate-video/index.ts` -- Parse all fal.ai error responses

**Submit error handling (lines 90-98):**
- Attempt to parse `errText` as JSON for ANY non-ok status (not just 422)
- Extract `detail[].msg` from fal.ai's validation error format
- Fall back to raw `errText` if JSON parsing fails
- Save the parsed message to the generation's `error_message` field
- Return it in the response JSON `{ error: "<specific message>" }`

**FAILED poll status (around line 155):**
- `statusData.error` may be a string or object -- handle both (stringify if object)
- Forward the readable message to the client

### 2. `supabase/functions/check-generation/index.ts` -- Fix URL and parse errors

**Fix result fetch URL (lines 93-130):**
- Remove subpath from result fetch URL -- use `https://queue.fal.run/fal-ai/kling-video/requests/{request_id}` only
- Remove the entire fallback block (it was needed only because the primary URL was wrong, and the fallback triggers a 422 re-submission)
- The status check URL is already correct and stays unchanged

**FAILED status handling (lines 138-149):**
- Parse `statusData.error` the same way as generate-video (handle string or object)
- Return the specific error message to the frontend

### 3. `src/pages/Studio.tsx` -- Fix error parsing and add validation

**Critical fix: error response parsing (lines 195-197):**
- `supabase.functions.invoke()` puts the edge function's JSON body in `response.data` even on 500 errors. `response.error.message` only contains a generic relay message like "Edge function returned 500"
- Change error handling to: check `response.data?.error` first for the specific fal.ai message, then fall back to `response.error?.message`

```text
Current (broken):
  if (response.error) throw new Error(response.error.message)
  // -> "Edge function returned 500: Error"

Fixed:
  if (response.error) {
    const detail = response.data?.error || response.error.message;
    throw new Error(detail);
  }
  // -> "Both frontal_image_url and reference_image_urls are required..."
```

**Client-side pre-flight validation (before line 150):**
- If `elementImages` are provided but no `frontalImage` is set, show a validation error toast immediately and return -- don't call the edge function
- Message: "A frontal image is required when using product reference images."

**Error mapping for common messages:**
- Map known fal.ai validation strings to user-friendly guidance in the catch block:
  - Contains "frontal_image_url" and "reference_image_urls" -> "When using product reference images, you must also upload a frontal image. Please add one and try again."
  - Contains "rate limit" or status 429 -> "Too many requests. Please wait a moment and try again."
  - Default: show the raw error message from fal.ai

**`checkGenerationStatus` improvements (lines 251-260):**
- Show a toast on failure (currently just sets state silently on line 252)
- Show a toast in the catch block too (currently just `console.error` on line 258)

### Error types now covered

| Error Source | Current Behavior | After Fix |
|---|---|---|
| fal.ai 422 validation (missing frontal image) | "Generation failed" | "A frontal image is required when using product reference images" |
| fal.ai 400 bad request | "fal.ai submission failed: 400" | Specific error message from fal.ai |
| fal.ai 429 rate limit | "fal.ai submission failed: 429" | "Too many requests, try again shortly" |
| fal.ai 402 insufficient credits | "fal.ai submission failed: 402" | Specific billing error from fal.ai |
| fal.ai 5xx server error | "fal.ai submission failed: 500" | "Video service temporarily unavailable" |
| fal.ai FAILED during polling | Error message forwarded | Same, but also handles structured error objects |
| check-generation result fetch | "Failed to fetch result from fal.ai" (URL bug) | Works correctly with fixed URL |
| check-generation FAILED status | Error shown silently | Error shown in toast with specific message |

### Files changed

- `supabase/functions/generate-video/index.ts` -- Parse fal.ai error JSON on submit failures, handle structured FAILED errors
- `supabase/functions/check-generation/index.ts` -- Fix result URL (remove subpath + fallback), parse FAILED errors
- `src/pages/Studio.tsx` -- Fix `response.data?.error` parsing, add pre-flight validation, add error mapping, add failure toasts

