

# Change Polling to 30s and Add Cancel Generation

## Changes

### 1. `src/pages/Studio.tsx` -- Update polling interval to 30 seconds

- Change the `setInterval` on line 301 from `10000` (10s) to `30000` (30s)
- Update the UI text on line 573 from "every 10 seconds" to "every 30 seconds"

### 2. `src/pages/Studio.tsx` -- Add "Cancel Generation" button

Add a "Cancel" button next to the "Check Now" button in the processing state (lines 575-577). When clicked:

- Call a new `cancelGeneration` function that:
  1. Queries the most recent generation for this project
  2. Updates its status to `"failed"` and sets `error_message` to `"Cancelled by user"` and `completed_at` to now
  3. Updates the project status to `"failed"`
  4. Sets local state: clears the processing spinner, shows the "Generate Video" button again
  5. Shows a toast confirming cancellation

This is a client-side cancel only -- it does not stop the fal.ai job (fal.ai does not support cancellation). If the job completes later, the result will be saved in the database but the UI will have moved on.

### 3. `src/pages/Studio.tsx` -- Add `cancelGeneration` function

```text
const cancelGeneration = async () => {
  // Find latest generation for this project
  // Update generation status to "failed", error_message to "Cancelled by user"
  // Update project status to "draft"
  // Reset local state (project status, clear errors)
  // Show toast
}
```

### UI Layout (processing state)

```text
[spinner]
"Video is being generated..."
"Checking status automatically every 30 seconds."

[ Check Now ]  [ Cancel Generation ]
```

The Cancel button uses `variant="outline"` with destructive styling to distinguish it from Check Now.

### Files changed

- `src/pages/Studio.tsx` -- polling interval 10s to 30s, add cancel button and function

