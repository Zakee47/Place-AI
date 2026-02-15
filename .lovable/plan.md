

# New Project Creation Fix + Before/After Comparison Slider

## Overview
Two changes: (1) ensure the "New Project" button on the Dashboard works reliably and navigates to the Studio, and (2) add an interactive before/after image comparison slider to the Landing page hero section.

---

## 1. New Project Creation (Dashboard)

The `createProject` function in `Dashboard.tsx` already exists and inserts into the `projects` table then navigates to `/studio/:id`. This should work now that RLS policies are public. No structural changes needed -- just verify it functions. If the user wants a "New Project" option from outside the dashboard (e.g. from the header or landing page), we can add that too.

**Minor improvements:**
- Add a loading/disabled state to the "New Project" button while the insert is in progress to prevent double-clicks
- Add the "New Project" button to `AppHeader.tsx` so it's accessible from any page

---

## 2. Before/After Comparison Slider (Landing Page)

Create a new `BeforeAfterSlider` component and add it to the Landing page, replacing the current mock preview placeholder.

**Component: `src/components/BeforeAfterSlider.tsx`**
- Two overlapping images (before = original scene, after = scene with product placed)
- A draggable vertical divider that clips the "after" image
- Uses mouse/touch drag events on a slider handle
- Labels "Before" and "After" on each side
- Since we don't have real product placement images yet, use gradient/illustrated placeholders that visually demonstrate the concept (a plain scene vs. one with a product overlay)

**How it works:**
- Container holds two absolutely-positioned images stacked
- The "after" image is clipped using `clip-path: inset(0 X% 0 0)` based on slider position
- A vertical line with a circular drag handle sits at the divider
- Mouse/touch events track horizontal movement to update the clip position
- Animated entrance with Framer Motion

**Landing page update (`src/pages/Landing.tsx`):**
- Replace the current mock preview block (lines 67-89) with the `BeforeAfterSlider` component
- Uses placeholder gradient visuals: "before" shows a simple table scene mockup, "after" shows the same with a product highlight overlay

---

## Files

| File | Action |
|------|--------|
| `src/components/BeforeAfterSlider.tsx` | Create -- draggable comparison slider component |
| `src/pages/Landing.tsx` | Modify -- replace mock preview with BeforeAfterSlider |
| `src/pages/Dashboard.tsx` | Modify -- add loading state to New Project button |
| `src/components/AppHeader.tsx` | Modify -- add New Project button to header nav |

