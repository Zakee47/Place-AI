

# Fix Project Creation and Integrate Kling Video-to-Video API

## Problem
Creating a new project fails with a **409 foreign key error**: the `projects.user_id` column references `auth.users(id)`, but the app uses a hardcoded anonymous UUID that doesn't exist in that table. The same constraint exists on `generations.user_id`.

## Plan

### 1. Database Migration: Drop Foreign Key Constraints
Remove the foreign key constraints that link `projects.user_id` and `generations.user_id` to `auth.users(id)`. This allows the app to work without authentication.

```text
ALTER TABLE public.projects DROP CONSTRAINT projects_user_id_fkey;
ALTER TABLE public.generations DROP CONSTRAINT generations_user_id_fkey;
```

### 2. Add FAL_KEY Secret
The Kling O3 API is accessed through fal.ai, which requires an API key. You'll be prompted to enter your `FAL_KEY` so the edge function can call the Kling endpoint.

### 3. Rewrite Edge Function for Kling API
Replace the current `generate-video` edge function (which only does AI text analysis) with real video generation using the Kling O3 Edit Video endpoint:

- **Endpoint**: `https://fal.run/fal-ai/kling-video/o3/standard/video-to-video/edit`
- Accept `projectId`, `prompt`, `videoUrl`, and `elements` (reference images for the product)
- Submit the job to fal.ai, then poll for completion using the queue API
- On completion, save the result video URL to the `generations` table and update project status
- Handle errors and rate limits

### 4. Simplify Studio Workflow (3 Steps)
Redesign the Studio to match the Kling API's actual inputs -- no manual masking step needed since Kling handles editing via prompt instructions:

**Step 1 - Upload Video**: Upload original video (MP4/MOV, 3-10s, 720-2160px). Store in `videos` bucket.

**Step 2 - Product & Prompt**: 
- Upload reference images for the product element (referenced as `@Element1` in prompt)
- Optionally upload a frontal image for better character/object matching
- Write the prompt describing what to change (e.g., "Place the product from @Element1 on the table")

**Step 3 - Generate**: 
- Call edge function with video URL, prompt, and element images
- Show real progress with polling
- Display result video with download option when complete

### 5. Files Changed

| File | Action |
|------|--------|
| Database migration | Drop FK constraints on projects and generations |
| `supabase/functions/generate-video/index.ts` | Rewrite to call Kling O3 via fal.ai queue API |
| `src/pages/Studio.tsx` | Simplify to 3 steps; remove mask step; add element images; show result video |

### Technical Details

**Kling API integration pattern** (queue-based for long-running video generation):
1. POST to `https://queue.fal.run/fal-ai/kling-video/o3/standard/video-to-video/edit` to submit
2. Poll `https://queue.fal.run/.../status/{request_id}` until complete
3. Fetch result from `https://queue.fal.run/.../result/{request_id}`

**Edge function flow:**
1. Receive request with videoUrl, prompt, elements
2. Submit to fal.ai queue
3. Return the request_id immediately
4. Client polls a separate status endpoint (or the edge function polls and updates DB)

