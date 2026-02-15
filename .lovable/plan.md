

# Fix: Re-upload Video with Sanitized Filename

## Root Cause

The edge function code is already fixed and working (the latest logs show successful polling). However, the **video file was uploaded before the filename sanitization fix was applied**. The stored URL still contains `%20` (encoded space): `IMG_4097%202.mov`.

When you try to generate, fal.ai receives this URL and fails to download it with "Failed to download the file."

## Solution

No code changes needed. You need to **re-upload your video** in the Studio:

1. Go to your project in the Studio
2. On Step 1, click "Replace Video"
3. Upload the same video file again -- this time, the filename will be sanitized (spaces replaced with underscores)
4. Proceed through Steps 2-3 and generate again

The sanitization fix (`IMG_4097 2.mov` becomes `IMG_4097_2.mov`) is already in place and will apply on the next upload.

## If the Error Persists

If you still get a non-2xx error after re-uploading, there may be a deployment timing issue. I can redeploy the backend function to ensure the latest version is live.

