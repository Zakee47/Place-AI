
-- Drop all existing restrictive RLS policies on projects
DROP POLICY IF EXISTS "Users can create own projects" ON public.projects;
DROP POLICY IF EXISTS "Users can delete own projects" ON public.projects;
DROP POLICY IF EXISTS "Users can update own projects" ON public.projects;
DROP POLICY IF EXISTS "Users can view own projects" ON public.projects;

-- Drop all existing restrictive RLS policies on generations
DROP POLICY IF EXISTS "Users can create own generations" ON public.generations;
DROP POLICY IF EXISTS "Users can update own generations" ON public.generations;
DROP POLICY IF EXISTS "Users can view own generations" ON public.generations;

-- Drop all existing restrictive RLS policies on profiles
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;

-- Create open access policies for projects
CREATE POLICY "Public select projects" ON public.projects FOR SELECT USING (true);
CREATE POLICY "Public insert projects" ON public.projects FOR INSERT WITH CHECK (true);
CREATE POLICY "Public update projects" ON public.projects FOR UPDATE USING (true);
CREATE POLICY "Public delete projects" ON public.projects FOR DELETE USING (true);

-- Create open access policies for generations
CREATE POLICY "Public select generations" ON public.generations FOR SELECT USING (true);
CREATE POLICY "Public insert generations" ON public.generations FOR INSERT WITH CHECK (true);
CREATE POLICY "Public update generations" ON public.generations FOR UPDATE USING (true);
CREATE POLICY "Public delete generations" ON public.generations FOR DELETE USING (true);

-- Create open access policies for profiles
CREATE POLICY "Public select profiles" ON public.profiles FOR SELECT USING (true);
CREATE POLICY "Public insert profiles" ON public.profiles FOR INSERT WITH CHECK (true);
CREATE POLICY "Public update profiles" ON public.profiles FOR UPDATE USING (true);

-- Make storage buckets public
UPDATE storage.buckets SET public = true WHERE id IN ('videos', 'masks', 'products', 'results');

-- Storage policies for public access
CREATE POLICY "Public read videos" ON storage.objects FOR SELECT USING (bucket_id = 'videos');
CREATE POLICY "Public upload videos" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'videos');
CREATE POLICY "Public update videos" ON storage.objects FOR UPDATE USING (bucket_id = 'videos');

CREATE POLICY "Public read masks" ON storage.objects FOR SELECT USING (bucket_id = 'masks');
CREATE POLICY "Public upload masks" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'masks');
CREATE POLICY "Public update masks" ON storage.objects FOR UPDATE USING (bucket_id = 'masks');

CREATE POLICY "Public read products" ON storage.objects FOR SELECT USING (bucket_id = 'products');
CREATE POLICY "Public upload products" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'products');
CREATE POLICY "Public update products" ON storage.objects FOR UPDATE USING (bucket_id = 'products');

CREATE POLICY "Public read results" ON storage.objects FOR SELECT USING (bucket_id = 'results');
CREATE POLICY "Public upload results" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'results');
CREATE POLICY "Public update results" ON storage.objects FOR UPDATE USING (bucket_id = 'results');
