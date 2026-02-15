

# Continue Implementation: Fix Database Access and Add AI Generation

## Current Status
The UI is built (Landing, Dashboard, Studio, Settings) but there are critical issues preventing the app from working, plus the AI generation is still mocked.

## Problem: Database and Storage Are Inaccessible
All RLS (Row Level Security) policies require authenticated users (`auth.uid()`), but authentication was removed. This means **every database query and file upload silently fails**. Creating projects, saving data, and uploading videos/masks/products all break.

## Plan

### 1. Fix RLS Policies for Public Access
Run a database migration to replace all auth-based policies with open access policies on `projects`, `generations`, and `profiles` tables, as well as all storage buckets (`videos`, `masks`, `products`, `results`). This allows the app to function without login.

### 2. Create AI Video Generation Edge Function
Build a `generate-video` backend function that:
- Receives the video URL, mask image, product image, prompt, and model selection
- Uses Lovable AI (Gemini) to analyze the scene and generate a description of how the product should be placed
- Updates the generation record with status and results
- Returns progress updates

Since true video-to-video AI models (Kling, Veo, Runway) require external API keys, the initial implementation will use Lovable AI to generate an image-based product placement preview as a proof of concept, with the architecture ready to swap in a real video API later.

### 3. Wire Studio to Edge Function
Replace the mock `setTimeout` generation in `Studio.tsx` with a real call to the edge function, including:
- Proper status polling from the `generations` table
- Error handling and retry
- Displaying the actual result

### 4. Flesh Out Settings Page
Add actual settings content:
- Default model selection preference
- Generation history stats (count, last generated)
- About section with app info

### Technical Details

**Migration SQL** -- Drop all existing `auth.uid()` policies and replace with permissive `true` policies for all CRUD operations on `projects`, `generations`, `profiles`, and storage objects.

**Edge Function (`generate-video`):**
- POST endpoint accepting `{ projectId, videoUrl, maskUrl, productImageUrl, prompt, model }`
- Updates `generations` table status from `processing` to `completed` or `failed`
- Uses `LOVABLE_API_KEY` (already configured) for AI calls

**Files to create:**
- `supabase/functions/generate-video/index.ts`

**Files to modify:**
- `src/pages/Studio.tsx` -- replace mock generation with edge function call and polling
- `src/pages/Settings.tsx` -- add real settings content

