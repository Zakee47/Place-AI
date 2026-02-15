

# AI Video Product Placement Studio

## Overview
A professional studio app where users can upload video clips, mask areas using a brush tool, and leverage AI video models to seamlessly insert branded products into scenes. Includes user authentication, project management, and generation history.

---

## Pages & Layout

### 1. Landing Page
- Hero section with app branding and value proposition
- Before/after video comparison showcase
- CTA to sign up or log in

### 2. Auth Pages
- Sign up / Sign in with email and password
- User profile with display name and avatar

### 3. Dashboard
- Grid of saved projects with thumbnails, status, and dates
- "New Project" button to start a fresh workflow
- Filter/sort by date, status (draft, processing, completed)
- Generation history log showing past runs

### 4. Studio Workspace (Core Feature)
The main editor with a multi-step workflow:

**Step 1 – Upload Video**
- Drag-and-drop or file picker for video upload (stored in Supabase Storage)
- Video preview player with frame-by-frame scrubbing
- Select a key frame to define the placement area

**Step 2 – Mask Area**
- Canvas overlay on the selected frame
- Freeform brush tool with adjustable size and opacity
- Undo/redo for mask edits
- Clear mask button
- Visual preview of the masked region highlighted

**Step 3 – Product & Prompt**
- Upload a product image (the branded item to insert)
- Text prompt field describing the desired placement (e.g. "Place a Coca-Cola can on the table")
- Model selection dropdown (Kling / Veo or other supported models)
- Advanced settings (strength, guidance scale, etc.)

**Step 4 – Generate & Review**
- Submit to AI via edge function
- Progress indicator / status polling
- Side-by-side or overlay comparison of original vs. generated video
- Download / export the result
- Save to project history

### 5. Settings Page
- Account settings (name, avatar, password change)
- API key configuration for video AI providers
- Usage stats

---

## Backend (Supabase + Edge Functions)

- **Auth**: Supabase Auth with email/password
- **Database tables**: `profiles`, `projects`, `generations` (history), `user_roles`
- **Storage buckets**: `videos` (source uploads), `masks` (mask images), `products` (product images), `results` (generated outputs)
- **Edge functions**:
  - `generate-video`: Accepts video URL, mask, product image, and prompt → calls the AI video API (Kling/Veo) → returns result URL
  - Handles API key securely via Supabase secrets

---

## Design & UX
- Dark theme by default (studio aesthetic), with light mode toggle
- Clean, professional UI using Shadcn/UI components
- Responsive layout but optimized for desktop (canvas editing requires larger screens)
- Toast notifications for generation status updates
- Smooth transitions between workflow steps

