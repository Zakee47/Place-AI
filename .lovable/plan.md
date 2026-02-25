
# Enhanced History Tab with Element Images and Expandable Detail View

## Overview

Upgrade the History tab on the Dashboard to show product reference images alongside each generation's prompt, and make each history entry expandable into a detailed dialog showing all relevant information about the generation.

## Current State

- History tab shows a simple list of generations with prompt text, model, date, and status badge
- Generations table has: id, project_id, prompt, model, status, result_url, error_message, started_at, completed_at, settings (JSON)
- Projects table has: video_url, product_image_url, name, prompt, model, workflow
- Element image URLs are uploaded to the `products` storage bucket under `anon/{projectId}/element_*` paths but are NOT saved to any database column
- Marketplace jobs link to projects via `project_id`

## Data Challenge

Element/reference image URLs are not stored in the generations or projects tables. They exist in the `products` storage bucket. To show them, we need to either:
- **Option A**: List files from storage bucket for each project (expensive, multiple API calls)
- **Option B**: Save element image URLs to the project's `settings` JSON when generating (requires a small change to the generation flow in Studio.tsx)

**Chosen approach**: Option B -- save `element_image_urls` into the project `settings` JSON during generation, AND list storage files as a fallback for existing projects.

## Changes

### 1. Update `src/pages/Studio.tsx` -- Save element URLs to project settings

During the `handleGenerate` function, after uploading element images and before calling the generate-video function, save the reference image URLs and frontal URL to the project's `settings` JSON field:

```typescript
await supabase.from("projects").update({
  prompt,
  settings: {
    ...(project?.settings as any || {}),
    element_image_urls: referenceImageUrls,
    frontal_image_url: frontalUrl || null,
  }
}).eq("id", id);
```

This ensures future generations have their element images queryable from the project record.

### 2. Update `src/pages/Dashboard.tsx` -- Enhanced History Tab

**Data fetching changes:**
- When fetching generations, also fetch associated project data (video_url, name, settings, product_image_url) for each unique project_id
- Fetch associated marketplace_jobs for those project_ids (if any)
- Build lookup maps: `projectMap[project_id]` and `marketplaceJobMap[project_id]`

**History list item changes:**
- Each generation card now shows:
  - Left side: Small thumbnail of the first element image (from project settings or product_image_url) -- 48x48px rounded
  - Middle: Prompt (truncated to 2 lines), model, date/time
  - Right: Status badge + expand chevron button

**Expandable detail dialog:**
- Clicking a history entry opens a Dialog with full generation details
- Dialog content sections:

```text
+--------------------------------------------------+
| Generation Details                          [X]  |
+--------------------------------------------------+
| Status: [badge]          Model: kling-o3         |
| Started: Feb 25, 2026 14:31                      |
| Completed: Feb 25, 2026 14:45  (Duration: 14m)   |
+--------------------------------------------------+
| Prompt                                           |
| "Place @Element1 into @Video1 at the..."         |
+--------------------------------------------------+
| Assets Used                                      |
| [element img 1] [element img 2] [frontal img]    |
+--------------------------------------------------+
| Videos                                           |
| +-------------------+ +-------------------+      |
| | Original Video    | | Generated Video   |      |
| | [video player]    | | [video player]    |      |
| +-------------------+ +-------------------+      |
+--------------------------------------------------+
| Error Details (only if failed)                   |
| [error code/message in red box]                  |
+--------------------------------------------------+
| Marketplace Job (only if linked)                 |
| Brand: Nike | Product: Bucket Hat                |
| Brief: "Showcase the Nike Bucket Hat..."         |
+--------------------------------------------------+
```

### 3. Implementation Details

**New state in Dashboard:**
```typescript
const [projectMap, setProjectMap] = useState<Record<string, Project>>({});
const [jobMap, setJobMap] = useState<Record<string, any>>({});
const [selectedGen, setSelectedGen] = useState<Generation | null>(null);
```

**Enhanced data fetching in useEffect:**
After fetching generations, extract unique project_ids and batch-fetch:
- Projects: `supabase.from("projects").select("*").in("id", projectIds)`
- Marketplace jobs: `supabase.from("marketplace_jobs").select("*").in("project_id", projectIds)`

Build lookup maps from results.

**Element image resolution logic:**
For a given project, find the first available element image:
1. Check `project.settings.element_image_urls[0]`
2. Fall back to `project.product_image_url`
3. Fall back to marketplace job's `product_image_url`
4. Show a placeholder icon if none found

**Duration calculation:**
```typescript
if (gen.started_at && gen.completed_at) {
  const mins = Math.round((new Date(gen.completed_at) - new Date(gen.started_at)) / 60000);
  // Display as "14 min" or "1h 23min"
}
```

**Video players in detail dialog:**
- Original video: `project.video_url` rendered in a `<video>` tag with controls
- Generated video: `gen.result_url` rendered in a `<video>` tag with controls
- Both side-by-side on desktop, stacked on mobile

**Error display for failed generations:**
- Show `gen.error_message` in a red-tinted alert box
- Parse fal.ai error codes if present in `gen.settings`

**Marketplace job section:**
- Only shown if a matching job exists for the project
- Display brand name, product name, description, budget

## Files Changed

- **`src/pages/Dashboard.tsx`** -- Enhanced history tab with image thumbnails, expandable detail dialog, enriched data fetching
- **`src/pages/Studio.tsx`** -- Save element_image_urls and frontal_image_url to project settings during generation
