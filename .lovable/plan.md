

# Fix Completed Video Display and Add Dashboard Preview

## Problem 1: Completed video not visible in Studio

When Studio loads a completed project, the `useEffect` on line 74 only restores `videoUrl` and `prompt` from the project record. It never checks if the project is completed and never fetches the generation's `result_url`. Since `resultVideoUrl` stays `null`, the side-by-side Before/After view (line 571) never renders -- instead the user sees the "Generate Video" button.

## Problem 2: Dashboard shows generic icon for all projects

Every project card displays a `<Video>` icon placeholder (line 207 in Dashboard.tsx). Completed projects should show a preview of the generated video.

## Solution

### 1. Studio.tsx -- Restore completed video on load

In the existing `useEffect` (line 74), after setting `project`, `videoUrl`, and `prompt`:

- If `data.status === "completed"`, query the `generations` table for the latest completed generation for this project
- If a `result_url` exists, set `resultVideoUrl` to that URL
- Auto-navigate to step 3 (`setStep(3)`) so the user sees the result immediately instead of the upload step

```
// After setProject(data), setVideoUrl, setPrompt...
if (data.status === "completed") {
  const { data: gen } = await supabase
    .from("generations")
    .select("result_url")
    .eq("project_id", id)
    .eq("status", "completed")
    .order("completed_at", { ascending: false })
    .limit(1)
    .single();
  if (gen?.result_url) {
    setResultVideoUrl(gen.result_url);
  }
  setStep(3);
}
```

Also auto-navigate to step 3 when `status === "processing"` so the user sees the polling UI.

### 2. Dashboard.tsx -- Show video thumbnail for completed projects

For completed projects that have a generation with a `result_url`, display a video thumbnail instead of the generic icon.

Approach:
- After fetching projects, also fetch the latest completed generation per project (with `result_url`)
- Build a map of `projectId -> resultUrl`
- In the card, for completed projects with a result URL, render a `<video>` element (muted, no controls, with a poster-like appearance) instead of the `<Video>` icon
- Use the video element's built-in poster frame (browsers show the first frame by default)

```
// Fetch result URLs for completed projects
const completedIds = projRes.data
  .filter(p => p.status === "completed")
  .map(p => p.id);

if (completedIds.length > 0) {
  const { data: genData } = await supabase
    .from("generations")
    .select("project_id, result_url")
    .in("project_id", completedIds)
    .eq("status", "completed")
    .order("completed_at", { ascending: false });
  // Build map: first result per project
}
```

In the card rendering, replace the placeholder:
```
// Instead of always showing <Video> icon:
{resultUrlMap[project.id] ? (
  <video
    src={resultUrlMap[project.id]}
    muted
    className="w-full h-full object-cover"
    preload="metadata"
  />
) : (
  <Video className="h-8 w-8 text-muted-foreground/30" />
)}
```

### Files changed

- `src/pages/Studio.tsx` -- Load `result_url` from generations on mount for completed projects; auto-navigate to step 3
- `src/pages/Dashboard.tsx` -- Fetch and display video preview thumbnails for completed projects

