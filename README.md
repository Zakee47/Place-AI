<h1 align="center">PlaceAI</h1>

<p align="center">
  <strong>AI product placement for micro-creators: put a brand's product into a video you already shot.</strong><br/>
  <sub>React + Supabase studio that scans a clip with Gemini, writes the edit prompt, and inserts the product with Kling O3 video-to-video editing via fal.ai.</sub>
</p>

<p align="center">
  <img alt="React" src="https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=black"/>
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white"/>
  <img alt="Vite" src="https://img.shields.io/badge/Vite-5-646CFF?style=flat-square&logo=vite&logoColor=white"/>
  <img alt="Tailwind CSS" src="https://img.shields.io/badge/Tailwind_CSS-3-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white"/>
  <img alt="shadcn/ui" src="https://img.shields.io/badge/shadcn%2Fui-Radix-000000?style=flat-square&logo=shadcnui&logoColor=white"/>
  <img alt="Supabase" src="https://img.shields.io/badge/Supabase-Postgres_·_Storage_·_Edge_Functions-3FCF8E?style=flat-square&logo=supabase&logoColor=white"/>
  <img alt="Gemini" src="https://img.shields.io/badge/Gemini-scan_·_prompt_·_images-8E75B2?style=flat-square&logo=googlegemini&logoColor=white"/>
  <img alt="Kling O3 via fal.ai" src="https://img.shields.io/badge/Kling_O3-fal.ai-111111?style=flat-square"/>
  <img alt="Vitest" src="https://img.shields.io/badge/Vitest-3-6E9F18?style=flat-square&logo=vitest&logoColor=white"/>
</p>

<p align="center">
  <img src="docs/assets/hero.svg" alt="Animated illustration of the PlaceAI pipeline: upload clip, Gemini scan and annotate, product and prompt, Kling O3 edit" width="900"/>
</p>
<p align="center"><sub>Illustration of the pipeline (animated SVG), not app footage. Real screenshots are in <a href="#screenshots">Screenshots</a>.</sub></p>

<p align="center">
  <a href="#the-problem">Problem</a> ·
  <a href="#pipeline-at-a-glance">Pipeline</a> ·
  <a href="#screenshots">Screenshots</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#backend-supabase">Backend</a> ·
  <a href="#project-structure">Structure</a>
</p>

---

## The problem

Micro-creators need sponsorship money, but scripted ad reads and pre-roll ads cost them their audience's trust. PlaceAI lets a creator (or a brand, through the marketplace) add a product to existing footage after the fact: upload a short clip, let Gemini scan it for placement spots or chat through a placement, attach product reference images (or generate them), and send a prompt to Kling O3's video-to-video edit model on fal.ai. Projects, generations and marketplace briefs are stored in Supabase.

## Pipeline at a glance

```mermaid
flowchart LR
  U["Upload clip<br/>(Studio / Video Editor)"] --> S[("Supabase Storage<br/>videos · products")]
  S --> A["analyze-video<br/>Gemini scan / chat"]
  P["Product images<br/>upload or generate-product-image"] --> G
  A --> G["generate-prompt<br/>Gemini"]
  G --> V["generate-video<br/>submit to fal.ai queue"]
  V --> K["Kling O3<br/>video-to-video edit"]
  K --> C["check-generation<br/>poll status"]
  C --> D[("generations · projects<br/>Postgres")]
  D --> R["Dashboard history<br/>+ result video"]
```

| Stage | What it does | Code |
|---|---|---|
| Project + workflow | Create a project, then pick the Studio (step-by-step) or Video Editor (scan + chat) workflow | [`Dashboard.tsx`](src/pages/Dashboard.tsx), [`WorkflowSelect.tsx`](src/pages/WorkflowSelect.tsx) |
| Studio | Upload clip, product reference/frontal images, annotate the placement area, generate the prompt and the video | [`Studio.tsx`](src/pages/Studio.tsx), [`VideoAnnotator.tsx`](src/components/VideoAnnotator.tsx) |
| Video Editor | AI scan proposes placements; a chat agent refines them | [`VideoEditor.tsx`](src/pages/VideoEditor.tsx), [`PlacementChat.tsx`](src/components/PlacementChat.tsx), [`PlacementProposalCard.tsx`](src/components/PlacementProposalCard.tsx) |
| Scan / chat | `mode: "scan"` returns structured placement proposals; `mode: "chat"` streams SSE replies (Gemini via the Lovable AI gateway) | [`analyze-video`](supabase/functions/analyze-video/index.ts) |
| Product images | Generates product assets with `google/gemini-2.5-flash-image` | [`generate-product-image`](supabase/functions/generate-product-image/index.ts) |
| Prompt | Writes a model-specific edit prompt from the annotation and product context | [`generate-prompt`](supabase/functions/generate-prompt/index.ts) |
| Generate | Inserts a `generations` row and submits to `fal-ai/kling-video` `o3/standard/video-to-video/edit` | [`generate-video`](supabase/functions/generate-video/index.ts) |
| Poll | Checks the fal.ai queue and marks the generation/project completed or failed | [`check-generation`](supabase/functions/check-generation/index.ts) |
| Marketplace | Brands post placement briefs; creators browse and accept them | [`Marketplace.tsx`](src/pages/Marketplace.tsx), [`PostJob.tsx`](src/pages/PostJob.tsx), [`MarketplaceJobDetail.tsx`](src/pages/MarketplaceJobDetail.tsx) |
| Data | Tables `profiles`, `user_roles`, `projects`, `generations`, `marketplace_jobs`; buckets `videos`, `masks`, `products`, `results` | [`supabase/migrations/`](supabase/migrations/) |

> The Settings page offers Kling and Veo as the default model, but [`generate-video`](supabase/functions/generate-video/index.ts) currently always submits to Kling O3.

## Screenshots

<p align="center">
  <img src="docs/assets/tour.gif" alt="Tour of the PlaceAI UI: landing, dashboard, marketplace, post a job, settings, dark mode" width="800"/>
</p>
<p align="center"><sub>Captured from a local <code>npm run dev</code> build with an empty project list. The landing page's before/after panel is a UI mock, not a generated result.</sub></p>

| Landing | Dashboard |
|---|---|
| <img src="docs/assets/screenshot-landing.png" alt="Landing page" width="420"/> | <img src="docs/assets/screenshot-dashboard.png" alt="Dashboard" width="420"/> |
| **Post a placement job** | **Settings** |
| <img src="docs/assets/screenshot-post-job.png" alt="Post a job form" width="420"/> | <img src="docs/assets/screenshot-settings.png" alt="Settings page" width="420"/> |
| **Marketplace** | **Dark mode** |
| <img src="docs/assets/screenshot-marketplace.png" alt="Marketplace" width="420"/> | <img src="docs/assets/screenshot-landing-dark.png" alt="Landing page in dark mode" width="420"/> |

## Quick start

Requires Node.js 18+ and npm (a `bun.lock` is also checked in).

```bash
git clone https://github.com/Zakee47/Place-AI.git
cd Place-AI
npm install
npm run dev        # Vite dev server on http://localhost:8080
```

| Script | Command |
|---|---|
| Dev server | `npm run dev` |
| Production build | `npm run build` (dev-mode build: `npm run build:dev`) |
| Preview build | `npm run preview` |
| Lint | `npm run lint` |
| Tests (Vitest + jsdom) | `npm test` (watch: `npm run test:watch`) |

The frontend reads `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` and `VITE_SUPABASE_PROJECT_ID` from [`.env`](.env); [`client.ts`](src/integrations/supabase/client.ts) uses the URL and publishable key. Point them at your own Supabase project to use your own data.

## Backend (Supabase)

Schema, storage buckets and policies live in [`supabase/migrations/`](supabase/migrations/); functions are in [`supabase/functions/`](supabase/functions/) with project settings in [`config.toml`](supabase/config.toml). The edge functions read these secrets:

| Secret | Used by |
|---|---|
| `LOVABLE_API_KEY` | `analyze-video`, `generate-prompt`, `generate-product-image` (Gemini via `ai.gateway.lovable.dev`) |
| `FAL_KEY` | `generate-video`, `check-generation` (fal.ai queue) |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | `generate-video`, `check-generation` (write `generations` / `projects`) |

With the Supabase CLI linked to your project:

```bash
supabase db push
supabase secrets set LOVABLE_API_KEY=... FAL_KEY=...
supabase functions deploy analyze-video generate-prompt generate-product-image generate-video check-generation
```

## Project structure

```
src/
├── pages/           # Landing, Dashboard, WorkflowSelect, Studio, VideoEditor, Marketplace, PostJob, Settings
├── components/      # PlacementChat, PlacementProposalCard, VideoAnnotator, BeforeAfterSlider, ui/ (shadcn)
├── contexts/        # AuthContext
├── integrations/    # Supabase client + generated types
└── test/            # Vitest setup + example test
supabase/
├── functions/       # analyze-video, generate-prompt, generate-product-image, generate-video, check-generation
├── migrations/      # tables, storage buckets, RLS policies
└── config.toml
```

## License

© 2026 PlaceAI. All rights reserved.
