

# Add Marketplace for Advertiser Product Placement Jobs

## Overview
Create a marketplace where **advertisers** post product placement job briefs, and **creators** can browse, accept, and immediately start working on them in the Studio. When a creator accepts a job, a project is auto-created with the job's product images and prompt pre-filled, taking them straight into the video upload step.

---

## Database: New `marketplace_jobs` Table

A new table to store advertiser job listings with all the brief details:

| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid (PK) | Auto-generated |
| `user_id` | uuid | Advertiser who created the job |
| `brand_name` | text | Brand/company name |
| `product_name` | text | Product or service name |
| `product_image_url` | text | Main product image (stored in `products` bucket) |
| `additional_image_urls` | jsonb | Array of extra reference images |
| `description` | text | Advert description / creative brief |
| `video_topic` | text | What the video should be about |
| `deliverables` | text | e.g. "One 60-90 second mid-roll placement" |
| `usage_rights` | text | e.g. "30 days organic social media boosting" |
| `call_to_action` | text | e.g. "Direct viewers to custom link" |
| `exclusivity` | text | e.g. "No competing brands for 7 days" |
| `industry_category` | text | e.g. "Beverages", "Tech", "Fashion" |
| `budget` | text | Budget range or fixed amount (text for flexibility) |
| `status` | text | `open`, `in_progress`, `completed`, `closed` (default: `open`) |
| `accepted_by` | uuid | Creator who accepted the job (nullable) |
| `project_id` | uuid | FK to projects table once accepted (nullable) |
| `created_at` | timestamptz | Default now() |
| `updated_at` | timestamptz | Default now() |

RLS: Public read/write (matching existing pattern since auth is not enforced).

---

## New Pages and Components

### 1. Marketplace Page (`/marketplace`)
- Grid/list of open job cards
- Each card shows: brand name, product image thumbnail, industry category, budget, brief summary
- Filter by industry category and status
- "Post a Job" button for advertisers
- Click a job card to view full details

### 2. Job Detail View (`/marketplace/:jobId`)
- Full creative brief display with all fields (deliverables, usage rights, CTA, exclusivity)
- Product image gallery
- "Accept Job" button for creators
- When accepted:
  1. Creates a new project with the job's product image and description pre-filled
  2. Links the project to the job (`project_id`)
  3. Updates job status to `in_progress`
  4. Navigates creator to `/studio/:projectId` (video upload step)

### 3. Post Job Form (`/marketplace/new`)
- Form with all brief fields
- Product image upload (to `products` storage bucket)
- Additional reference image uploads
- Validates required fields before submission

---

## Navigation Updates

- Add "Marketplace" link to `AppHeader.tsx` nav
- Add "Marketplace" link to the Landing page header

---

## Studio Integration

When a project is created from a marketplace job, the Studio will:
- Pre-fill the prompt from the job description
- Pre-load the product reference images as element images
- Show a banner indicating this is a marketplace job with the brand name
- Creator only needs to upload their video and generate

---

## Files to Create/Modify

| File | Action |
|------|--------|
| Database migration | Create `marketplace_jobs` table with RLS |
| `src/pages/Marketplace.tsx` | Create -- job listing grid with filters |
| `src/pages/MarketplaceJobDetail.tsx` | Create -- full brief view + accept button |
| `src/pages/PostJob.tsx` | Create -- advertiser job creation form |
| `src/App.tsx` | Add routes for `/marketplace`, `/marketplace/new`, `/marketplace/:jobId` |
| `src/components/AppHeader.tsx` | Add Marketplace nav link |
| `src/pages/Landing.tsx` | Add Marketplace link to landing nav |
| `src/pages/Studio.tsx` | Load pre-filled data when project is linked to a marketplace job |

---

## Technical Details

**Accept Job Flow:**
1. Creator clicks "Accept Job"
2. Insert new project with `name = brand_name + " Placement"`, `prompt` from description, `product_image_url` from job
3. Update `marketplace_jobs` set `status = 'in_progress'`, `accepted_by = ANON_USER_ID`, `project_id = new_project_id`
4. Navigate to `/studio/:new_project_id`

**Studio pre-fill logic:**
- On project load, check if the project has a linked marketplace job (query `marketplace_jobs` where `project_id = id`)
- If found, display job context banner and pre-populate element images from `product_image_url` and `additional_image_urls`

