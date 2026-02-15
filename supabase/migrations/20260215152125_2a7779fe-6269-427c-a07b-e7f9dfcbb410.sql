
-- Drop foreign key constraints that prevent anonymous user inserts
ALTER TABLE public.projects DROP CONSTRAINT IF EXISTS projects_user_id_fkey;
ALTER TABLE public.generations DROP CONSTRAINT IF EXISTS generations_user_id_fkey;
