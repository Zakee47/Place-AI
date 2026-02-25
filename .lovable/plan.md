

# Two-Workflow System: Video Clip vs Video Editor

## Overview

When a user creates a new project (from Dashboard or Marketplace), they will first see a **workflow selection screen** before entering the Studio. This screen presents two options:

1. **Video Clip** -- The existing 3-step workflow (upload short clip, add product/prompt, generate)
2. **Video Editor** -- A full video editor for longer videos (coming soon, disabled)

## Changes

### 1. Add `workflow` column to the `projects` table

A new nullable text column `workflow` on the `projects` table to persist the user's choice. Values: `"clip"` or `"editor"` (null = not yet chosen).

```sql
ALTER TABLE public.projects ADD COLUMN workflow text;
```

### 2. Create a new Workflow Selection page: `src/pages/WorkflowSelect.tsx`

A simple page shown after project creation but before the Studio. It displays:

- Project name at the top
- Two large cards side by side:
  - **Video Clip**: Icon, title, description ("Upload a short 3-10s clip and generate AI product placement"). Clickable, navigates to `/studio/{id}`.
  - **Video Editor**: Icon, title, description ("Edit your full-length video with a timeline editor"). Disabled with a "Coming Soon" badge overlay.

When the user clicks "Video Clip":
- Updates `projects.workflow` to `"clip"`
- Navigates to `/studio/{id}`

### 3. Update routing in `src/App.tsx`

Add a new route:
```
/project/:id/workflow -> WorkflowSelect
```

### 4. Update `src/pages/Dashboard.tsx` -- New Project flow

Change `createProject` to navigate to `/project/{id}/workflow` instead of `/studio/{id}` so the user picks a workflow first.

When clicking an **existing** project card:
- If `project.workflow` is set (e.g. `"clip"`), navigate directly to `/studio/{id}` (current behavior)
- If `project.workflow` is null, navigate to `/project/{id}/workflow` (pick workflow first)

### 5. Update `src/pages/MarketplaceJobDetail.tsx` -- Accept Job flow

Change `acceptJob` to navigate to `/project/{id}/workflow` instead of `/studio/{id}`, so marketplace jobs also go through workflow selection.

### 6. Update `src/pages/Studio.tsx` -- Guard for workflow

Add a check at the top: if the loaded project has no `workflow` set, redirect to `/project/{id}/workflow`. This prevents users from landing in the Studio without choosing a workflow.

### 7. Update Supabase types

The types file updates automatically after the migration. The code will cast/handle the new column.

## Workflow Selection UI Layout

```text
+--------------------------------------------------+
|  AppHeader                                       |
+--------------------------------------------------+
|                                                  |
|  "Choose Your Workflow"                          |
|  "How would you like to work on this project?"   |
|                                                  |
|  +---------------------+  +---------------------+|
|  |  [Film icon]        |  |  [Scissors icon]    ||
|  |                     |  |                     ||
|  |  Video Clip         |  |  Video Editor       ||
|  |                     |  |                     ||
|  |  Upload a short     |  |  Edit your full     ||
|  |  3-10s clip and     |  |  length video with  ||
|  |  generate AI        |  |  a timeline editor  ||
|  |  product placement  |  |                     ||
|  |                     |  |  [Coming Soon badge] ||
|  |  [Get Started ->]   |  |  (disabled/grayed)  ||
|  +---------------------+  +---------------------+|
|                                                  |
+--------------------------------------------------+
```

## Files Changed

- **Migration**: Add `workflow` column to `projects`
- **New file**: `src/pages/WorkflowSelect.tsx` -- workflow selection page
- **`src/App.tsx`** -- add `/project/:id/workflow` route
- **`src/pages/Dashboard.tsx`** -- route new projects to workflow select; route existing projects based on `workflow` value
- **`src/pages/MarketplaceJobDetail.tsx`** -- route accepted jobs to workflow select
- **`src/pages/Studio.tsx`** -- redirect to workflow select if `workflow` is not set

