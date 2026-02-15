

# Fix: Retrieve Completed Videos from fal.ai

## Problem

The edge function gets killed by the platform timeout before fal.ai finishes generating the video. The database record stays stuck at `processing` with no `result_url`, even though fal.ai has completed the job. Right now, generation `0e04dc07` has `fal_request_id: ece8fcaf-4572-418e-b9a2-78f61a8ea7e4` but no result.

## Solution

Create a new backend function that checks the status of a generation on fal.ai using the stored `fal_request_id`, fetches the result if completed, and updates the database. Then add a "Check Status" button in the UI so you can retrieve completed videos.

## Technical Changes

### 1. New Edge Function: `check-generation`

**File: `supabase/functions/check-generation/index.ts`**

- Accepts a `generationId` in the request body
- Looks up the generation record to get the `fal_request_id` from `settings`
- Calls fal.ai status endpoint: `GET https://queue.fal.run/fal-ai/kling-video/requests/{request_id}/status`
- If `COMPLETED`, fetches the result from `GET https://queue.fal.run/fal-ai/kling-video/requests/{request_id}`
- Updates the `generations` table with `result_url`, `status: completed`, and `completed_at`
- Updates the parent `projects` table status to `completed`
- Returns the video URL

### 2. Dashboard UI: Add refresh for processing projects

**File: `src/pages/Dashboard.tsx`**

- For project cards with `status === "processing"`, add a "Check Status" button (refresh icon)
- Clicking it calls the `check-generation` function with the latest generation for that project
- If the video is ready, update the card to show `completed` status

### 3. Studio Step 3: Auto-check on load + manual refresh

**File: `src/pages/Studio.tsx`**

- When Step 3 loads and the project status is `processing`, automatically call `check-generation`
- If the result comes back completed, display the video
- Add a "Check Status" button for manual refresh

### 4. Immediate data fix

Run a one-time check for the stuck generation (`0e04dc07`) to retrieve the completed video from fal.ai and update the database.

