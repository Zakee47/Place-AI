

# Fix Video Generation Failures

## Problem 1: Polling Returns 405 (Method Not Allowed)

The fal.ai Queue API uses a specific URL structure:
- **Submit** (with subpath): `https://queue.fal.run/{model_id}/{subpath}` (POST)
- **Status**: `https://queue.fal.run/{model_id}/requests/{request_id}/status` (GET)
- **Result**: `https://queue.fal.run/{model_id}/requests/{request_id}` (GET)

The current code incorrectly includes the full subpath in the status/result URLs:
```
CURRENT (broken):
https://queue.fal.run/fal-ai/kling-video/o3/standard/video-to-video/edit/requests/{id}/status

CORRECT:
https://queue.fal.run/fal-ai/kling-video/requests/{id}/status
```

The model_id is `fal-ai/kling-video`. The subpath `o3/standard/video-to-video/edit` is only used for the initial submit. Status and result endpoints use just the model_id.

## Problem 2: fal.ai Cannot Download Video File

The error "Failed to download the file" occurs because uploaded filenames contain spaces (e.g., `IMG_4097 2.mov`), which become `%20` in URLs. fal.ai may have trouble downloading files with encoded special characters.

**Fix:** Sanitize filenames before uploading to storage by replacing spaces and special characters with underscores.

## Technical Changes

**File: `supabase/functions/generate-video/index.ts`**

1. Separate the model_id (`fal-ai/kling-video`) from the subpath (`o3/standard/video-to-video/edit`) into constants
2. Use only the model_id for status polling and result fetching URLs
3. Keep the full path (model_id + subpath) only for the initial queue submit

**File: `src/pages/Studio.tsx`**

4. In `handleVideoUpload`, sanitize the filename before constructing the storage path -- replace spaces and special characters with underscores
5. Apply the same sanitization in element/frontal image uploads (`handleGenerate` function)

