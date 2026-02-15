

# Add Status Dropdown to Marketplace Job Detail Page

## What Changes
Replace the static status badge on the job detail page with a dropdown menu that lets you manually change the job's status between `open`, `in_progress`, `completed`, and `closed`.

## How It Works
- The current status badge becomes a clickable dropdown using the existing `Select` component from shadcn/ui
- Selecting a new status updates the `marketplace_jobs` table immediately
- A toast notification confirms the change
- The badge color updates to reflect the new status (green for open, blue for in_progress, etc.)
- If the status is changed away from "open", the "Accept Job" button hides accordingly

## Technical Details

**File modified:** `src/pages/MarketplaceJobDetail.tsx`

Changes:
1. Import `Select`, `SelectTrigger`, `SelectContent`, `SelectItem`, `SelectValue` from shadcn/ui
2. Replace the static `Badge` showing status with a `Select` dropdown
3. Add an `updateStatus` handler that calls `supabase.from("marketplace_jobs").update({ status }).eq("id", job.id)`
4. Update local state after successful DB update
5. Style each status option with appropriate colors

Status options and colors:
- `open` -- green/default
- `in_progress` -- blue/secondary
- `completed` -- purple
- `closed` -- gray/muted
