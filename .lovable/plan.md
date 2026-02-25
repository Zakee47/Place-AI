
# Fix: Element Asset Thumbnails Not Showing in History Tab

## Problem

The history tab tries to find element images from `project.settings.element_image_urls`, but all existing projects have empty `settings: {}` because they were generated before the code to persist those URLs was added. The fallback to `project.product_image_url` also returns null since that field is unused.

The element images DO exist in the `products` storage bucket under `anon/{projectId}/element_*` paths, but we never look there.

## Solution

Add a storage-based fallback in the Dashboard data fetching. After building the `projectMap`, for any project that lacks `element_image_urls` in settings, list files from the `products` storage bucket for that project and populate a separate `elementImageMap` with the first element image found.

## Changes

### `src/pages/Dashboard.tsx`

1. After fetching projects for the history tab, identify projects with no `element_image_urls` in settings
2. For those projects, call `supabase.storage.from("products").list("anon/{projectId}")` to find element files
3. Build a lookup map `elementImageMap: Record<projectId, string>` with the public URL of the first `element_*` file found
4. Pass this map into the history list rendering and the detail dialog

### `src/components/GenerationDetailDialog.tsx`

5. Update `getElementThumbnail` to accept an optional `fallbackUrl` parameter (from the storage lookup), used when `settings.element_image_urls` and `product_image_url` are both empty

## Technical Details

In the Dashboard `useEffect`, after building `projectMap`:

```typescript
// For projects missing element_image_urls in settings, check storage
const missingElementProjects = Object.values(projectMap)
  .filter(p => {
    const s = p.settings as Record<string, any> | null;
    return !s?.element_image_urls?.length && !p.product_image_url;
  });

const elemMap: Record<string, string> = {};
await Promise.all(missingElementProjects.map(async (p) => {
  const { data: files } = await supabase.storage
    .from("products")
    .list(`anon/${p.id}`, { limit: 5 });
  const elementFile = files?.find(f => f.name.startsWith("element_"));
  if (elementFile) {
    const { data } = supabase.storage
      .from("products")
      .getPublicUrl(`anon/${p.id}/${elementFile.name}`);
    elemMap[p.id] = data.publicUrl;
  }
}));
setElementImageMap(elemMap);
```

Then in the history list rendering, use `elementImageMap[gen.project_id]` as a fallback when `getElementThumbnail` returns null.

This approach:
- Works for all existing projects (storage fallback)
- Works for future projects (settings-based, already saved by Studio)
- Batches storage list calls in parallel for efficiency
- Only queries storage for projects that actually need it
