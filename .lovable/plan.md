

# Restructure Studio Pipeline: 3 Steps → 4 Steps

## Overview

Split the current "Product & Prompt" step into two separate steps, and add AI image generation capability using the Gemini 2.5 Flash Image model (NanoBanana) via Lovable AI Gateway.

## Current Flow
1. Upload Video
2. Product & Prompt (images + annotation + prompt all together)
3. Generate

## New Flow
1. **Upload Video** — unchanged
2. **Product Asset** — upload reference/frontal images OR generate new product assets via AI (NanoBanana)
3. **Placement Prompt** — video annotator + prompt generation (images carried from step 2, read-only thumbnails shown)
4. **Generate** — unchanged

## Changes

### 1. `src/pages/Studio.tsx` — Restructure steps and add AI image generation

**Step definitions** (line 42-46):
- Update `STEPS` array to 4 items: Upload Video, Product Asset, Placement Prompt, Generate
- Add `ImagePlus` or similar icon for step 2

**Step 2 — Product Asset** (new UI):
- Move the reference images grid and frontal image upload from current step 2 into this new step
- Add a "Generate with AI" section:
  - User uploads an original product image and enters a text prompt (e.g., "place this soda can on a wooden table")
  - Calls a new edge function `generate-product-image` which uses `google/gemini-2.5-flash-image` via the Lovable AI Gateway
  - Displays the generated image and allows the user to add it to the reference images or set as frontal image
- Navigation: Back → Step 1, Next → Step 3

**Step 3 — Placement Prompt** (slimmed down):
- Keep the video annotator and prompt textarea + "Generate Prompt with AI" button
- Show small read-only thumbnails of the product images from step 2 (non-editable, with a link back to step 2 to modify)
- Remove the image upload UI (already handled in step 2)

**Step 4 — Generate**:
- Same as current step 3, just renumbered
- Update all `setStep(3)` → `setStep(4)` references, `setStep(2)` → appropriate values
- Update navigation button labels

### 2. `supabase/functions/generate-product-image/index.ts` — New edge function

- Accepts: `imageUrl` (base64 or public URL of original product), `prompt` (editing instruction)
- Uses `google/gemini-2.5-flash-image` model with `modalities: ["image", "text"]`
- Sends the image + prompt as multimodal content
- Returns the generated image as base64 data URL
- Includes CORS headers, rate limit (429) and credit (402) error handling

### 3. Potential Issues to Address

- **Step navigation**: All `setStep()` calls and step-based conditionals need updating (step 3 → 4 for Generate, step 2 → 3 for Placement Prompt)
- **Restored state on load**: When project status is "completed" or "processing", `setStep(3)` must become `setStep(4)`
- **Next button labels**: Update "Next: Product & Prompt" → "Next: Product Asset", add "Next: Placement Prompt" for step 2
- **Back button on step 4**: Should go to step 3, not step 2
- **Generated image size**: Base64 images from the AI can be large; upload to Supabase storage immediately and use the public URL to avoid memory issues

