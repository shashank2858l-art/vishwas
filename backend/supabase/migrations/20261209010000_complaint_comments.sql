-- ============================================
-- VISHWAS — COMMUNITY COMPLAINT COMMENTS MIGRATION
-- ============================================
CREATE TABLE IF NOT EXISTS public.complaint_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id UUID NOT NULL REFERENCES public.complaints(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  author_name TEXT NOT NULL,
  author_role TEXT NOT NULL DEFAULT 'citizen',
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_complaint_comments_complaint
  ON public.complaint_comments(complaint_id, created_at ASC);

ALTER TABLE public.complaint_comments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.complaint_comments FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.complaint_comments TO service_role;
