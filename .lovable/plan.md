

# Pass Product Asset Context to Video Analysis Agent

## Problem

The `analyze-video` edge function (scan + chat modes) currently receives only a `productDescription` text string and `productContext` text — but no actual product images. The VideoEditor sends minimal context (`"User has uploaded product reference images"`), so placement proposals are generic and don't account for the product's size, shape, or appearance.

## Solution

Send product image URLs to the `analyze-video` function so the AI can see the actual product and make placement proposals that match its dimensions, style, and context.

## Changes

### 1. `supabase/functions/analyze-video/index.ts`

**Scan mode:**
- Accept new `productImageUrls` parameter (array of image URLs — element + frontal images)
- Add product images as `image_url` content parts alongside the video in the multimodal user message
- Update system prompt to reference the product images: "You can see the product in the attached images. Consider its size, shape, and style when proposing placements."

**Chat mode:**
- Accept `productImageUrls` in the request body
- Include product images in the initial multimodal user message (alongside the video) so the chat agent can reference the product visually throughout the conversation

### 2. `src/pages/VideoEditor.tsx`

**Scan invocation (~line 249):**
- Collect uploaded element image URLs and frontal image URL into an array
- Pass `productImageUrls` in the `analyze-video` request body

**PlacementChat usage (~line 739):**
- Pass product image URLs as a new prop to `PlacementChat` instead of the generic text string

### 3. `src/components/PlacementChat.tsx`

- Add `productImageUrls?: string[]` prop
- Pass `productImageUrls` in the `analyze-video` chat request body

### Note
Product images at this point are local blob URLs (from `URL.createObjectURL`). They need to be converted to base64 or uploaded to storage first. The simplest approach: convert element/frontal image Files to base64 data URLs before sending to the edge function, since these are small product photos.

