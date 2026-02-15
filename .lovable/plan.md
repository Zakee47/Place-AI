

# Remove Auth and Apply Light Color Scheme

## Overview
Remove all authentication requirements and update the color scheme to match the reference image: a soft lavender/light gray background with clean white cards and a blue-purple accent color.

## Changes

### 1. Remove Authentication
- Remove the `/auth` route from `App.tsx`
- Remove `ProtectedRoute` wrappers from Dashboard, Studio, and Settings routes
- Remove `AuthProvider` from `App.tsx`
- Update `AppHeader.tsx` to remove the user dropdown/sign-out menu (replace with simple nav)
- Update `Landing.tsx` to remove sign-in/sign-up CTAs (link directly to `/dashboard`)
- Update `Dashboard.tsx`, `Studio.tsx`, and `Settings.tsx` to remove all `useAuth()` references and user-based queries
- For database operations, use a hardcoded anonymous user ID or remove user-scoping temporarily

### 2. Light Color Scheme (Matching Reference)
Update `src/index.css` CSS variables to match the reference screenshot:

**Light theme (default):**
- Background: soft lavender-gray (similar to `hsl(240 20% 96%)`)
- Cards/Surfaces: pure white
- Primary accent: blue-purple (similar to `hsl(245 80% 55%)`)
- Borders: very subtle light gray
- Text: dark gray/near-black
- Muted text: medium gray

**Dark theme:** Keep as a secondary option but set `defaultTheme="light"` in the ThemeProvider.

### 3. Update Landing Page
- Restyle to match the reference aesthetic: clean, minimal, with the soft lavender gradient background
- Update CTA buttons to go directly to `/dashboard` instead of `/auth`

### 4. Files Modified
- `src/App.tsx` - Remove AuthProvider, ProtectedRoute, auth route
- `src/index.css` - New light color palette
- `src/pages/Landing.tsx` - Remove auth links, update styling
- `src/components/AppHeader.tsx` - Remove auth-dependent dropdown
- `src/pages/Dashboard.tsx` - Remove auth dependency
- `src/pages/Studio.tsx` - Remove auth dependency  
- `src/pages/Settings.tsx` - Remove auth dependency

### Technical Notes
- The `AuthContext.tsx` and `Auth.tsx` files will be kept but unused (can be cleaned up later if auth is re-added)
- Database operations that require `user_id` will use a placeholder constant or be made optional
- The `ProtectedRoute` component will no longer be used in routing

