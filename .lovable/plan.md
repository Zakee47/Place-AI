

# Switch All AI Models to gemini-3.1-flash-lite-preview via Lovable AI Gateway

## Overview

Update all three edge functions that call AI models to use `google/gemini-3.1-flash-lite-preview` via the existing Lovable AI Gateway. No API format changes needed — just model name updates.

## Changes

### 1. `supabase/functions/generate-prompt/index.ts`
- Change model from `google/gemini-3-flash-preview` to `google/gemini-3.1-flash-lite-preview`

### 2. `supabase/functions/analyze-video/index.ts`
- **Scan mode**: Change model from `google/gemini-2.5-pro` to `google/gemini-3.1-flash-lite-preview`
- **Chat mode**: Change model from `google/gemini-2.5-flash` to `google/gemini-3.1-flash-lite-preview`

No other changes required — all functions already use the Lovable AI Gateway with `LOVABLE_API_KEY`.

