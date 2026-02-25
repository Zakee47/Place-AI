

# Inline Project Renaming with Auto-Numbered Untitled Projects

## Overview

Three changes:
1. Auto-number new projects ("Untitled Project 1", "Untitled Project 2", etc.)
2. In the Studio name input, clicking it clears the text if it still matches the default "Untitled Project N" pattern, making it easy to rename
3. If the user clicks away without typing anything, revert to the original name

## Changes

### 1. `src/pages/Dashboard.tsx` and `src/components/AppHeader.tsx` -- Auto-numbered project names

Before inserting a new project, query the count of existing projects with names matching "Untitled Project%" to determine the next number.

```typescript
// Get next number
const { count } = await supabase
  .from("projects")
  .select("id", { count: "exact", head: true })
  .like("name", "Untitled Project%");
const nextNum = (count || 0) + 1;
// Insert with name: `Untitled Project ${nextNum}`
```

Apply this in both `Dashboard.tsx` `createProject` and `AppHeader.tsx` `createProject`.

### 2. `src/pages/Studio.tsx` -- Click-to-clear and revert behavior

Replace the simple `<Input>` for the project name (lines 389-396) with a controlled input that:

- Stores the "original name" in a ref when the component loads
- On `onFocus`: if the current name matches `/^Untitled Project\s*\d*$/`, select all text (clear the field to empty)
- On `onBlur`: if the field is empty, revert to the original name and save it back
- On `onChange`: update local state only (debounce the DB save or save on blur)
- Save to DB on blur instead of on every keystroke (current behavior fires a DB update per character)

```typescript
const originalName = useRef(project?.name || "");

// onFocus handler
const handleNameFocus = (e) => {
  if (/^Untitled Project\s*\d*$/.test(e.target.value)) {
    e.target.select(); // select all so typing replaces it
  }
};

// onBlur handler
const handleNameBlur = async () => {
  const trimmed = (project?.name || "").trim();
  if (!trimmed) {
    // Revert to original
    setProject(prev => prev ? { ...prev, name: originalName.current } : prev);
    await supabase.from("projects").update({ name: originalName.current }).eq("id", id!);
  } else if (trimmed !== originalName.current) {
    // Save new name
    originalName.current = trimmed;
    await supabase.from("projects").update({ name: trimmed }).eq("id", id!);
  }
};
```

### Files changed

- **`src/pages/Dashboard.tsx`** -- Auto-number new project names
- **`src/components/AppHeader.tsx`** -- Auto-number new project names
- **`src/pages/Studio.tsx`** -- Click-to-clear "Untitled Project N", revert on empty blur, save on blur instead of per keystroke

