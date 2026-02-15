
CREATE TABLE public.marketplace_jobs (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL,
  brand_name text NOT NULL,
  product_name text NOT NULL,
  product_image_url text,
  additional_image_urls jsonb DEFAULT '[]'::jsonb,
  description text NOT NULL,
  video_topic text,
  deliverables text,
  usage_rights text,
  call_to_action text,
  exclusivity text,
  industry_category text,
  budget text,
  status text NOT NULL DEFAULT 'open',
  accepted_by uuid,
  project_id uuid REFERENCES public.projects(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.marketplace_jobs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public select marketplace_jobs" ON public.marketplace_jobs FOR SELECT USING (true);
CREATE POLICY "Public insert marketplace_jobs" ON public.marketplace_jobs FOR INSERT WITH CHECK (true);
CREATE POLICY "Public update marketplace_jobs" ON public.marketplace_jobs FOR UPDATE USING (true);
CREATE POLICY "Public delete marketplace_jobs" ON public.marketplace_jobs FOR DELETE USING (true);

CREATE TRIGGER update_marketplace_jobs_updated_at
  BEFORE UPDATE ON public.marketplace_jobs
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();
