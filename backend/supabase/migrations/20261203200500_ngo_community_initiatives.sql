-- ============================================
-- VISHWAS — NGO VERIFICATION & COMMUNITY INITIATIVES MIGRATION
-- ============================================
-- Narrow, idempotent migration for:
--   1. ngo_organizations (NGO verification & profile linked to users)
--   2. community_initiatives (service events & peaceful civic campaigns)
--   3. initiative_participants (volunteers & campaign supporters)
--   4. initiative_updates (updates, reminders & post-event outcomes)
--   5. initiative_reports (citizen moderation reports)

CREATE TABLE IF NOT EXISTS public.ngo_organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  registration_number TEXT,
  description TEXT NOT NULL,
  focus_areas TEXT[] DEFAULT '{}',
  website TEXT,
  contact_email TEXT NOT NULL,
  contact_phone TEXT,
  city_state TEXT,
  proof_document_url TEXT,
  verification_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (verification_status IN ('pending', 'verified', 'rejected', 'suspended')),
  rejection_reason TEXT,
  verified_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.community_initiatives (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ngo_id UUID NOT NULL REFERENCES public.ngo_organizations(id) ON DELETE CASCADE,
  created_by UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  related_complaint_id UUID REFERENCES public.complaints(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  type TEXT NOT NULL
    CHECK (type IN ('event', 'campaign')),
  action_type TEXT NOT NULL DEFAULT 'cleaning_drive',
  category TEXT NOT NULL DEFAULT 'community',
  description TEXT NOT NULL,
  organization_name TEXT NOT NULL,
  objective TEXT NOT NULL,
  location TEXT NOT NULL,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  starts_at TIMESTAMPTZ NOT NULL,
  expected_duration TEXT,
  registration_deadline TIMESTAMPTZ,
  volunteer_requirements TEXT,
  max_volunteers INTEGER CHECK (max_volunteers IS NULL OR max_volunteers > 0),
  contact_info TEXT,
  participation_instructions TEXT,
  media_urls TEXT[] DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'pending_review', 'approved', 'flagged', 'rejected', 'completed', 'cancelled')),
  moderation_note TEXT,
  moderated_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  moderated_at TIMESTAMPTZ,
  outcome_summary TEXT,
  outcome_media_urls TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.initiative_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  initiative_id UUID NOT NULL REFERENCES public.community_initiatives(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  participation_type TEXT NOT NULL DEFAULT 'volunteer'
    CHECK (participation_type IN ('volunteer', 'supporter')),
  status TEXT NOT NULL DEFAULT 'registered'
    CHECK (status IN ('registered', 'withdrawn', 'attended')),
  share_name_publicly BOOLEAN NOT NULL DEFAULT true,
  note TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (initiative_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.initiative_updates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  initiative_id UUID NOT NULL REFERENCES public.community_initiatives(id) ON DELETE CASCADE,
  author_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  update_type TEXT NOT NULL DEFAULT 'update'
    CHECK (update_type IN ('update', 'reminder', 'outcome')),
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  media_urls TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.initiative_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  initiative_id UUID NOT NULL REFERENCES public.community_initiatives(id) ON DELETE CASCADE,
  reported_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  reason TEXT NOT NULL,
  details TEXT,
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'reviewed', 'dismissed')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_ngo_orgs_user_id ON public.ngo_organizations(user_id);
CREATE INDEX IF NOT EXISTS idx_ngo_orgs_verification ON public.ngo_organizations(verification_status);

CREATE INDEX IF NOT EXISTS idx_initiatives_ngo ON public.community_initiatives(ngo_id);
CREATE INDEX IF NOT EXISTS idx_initiatives_status ON public.community_initiatives(status);
CREATE INDEX IF NOT EXISTS idx_initiatives_type ON public.community_initiatives(type);
CREATE INDEX IF NOT EXISTS idx_initiatives_complaint ON public.community_initiatives(related_complaint_id);
CREATE INDEX IF NOT EXISTS idx_initiatives_starts_at ON public.community_initiatives(starts_at);
CREATE INDEX IF NOT EXISTS idx_initiatives_created_at ON public.community_initiatives(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_participants_initiative ON public.initiative_participants(initiative_id);
CREATE INDEX IF NOT EXISTS idx_participants_user ON public.initiative_participants(user_id);

CREATE INDEX IF NOT EXISTS idx_updates_initiative ON public.initiative_updates(initiative_id);
CREATE INDEX IF NOT EXISTS idx_updates_created_at ON public.initiative_updates(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_reports_initiative ON public.initiative_reports(initiative_id);
CREATE INDEX IF NOT EXISTS idx_reports_status ON public.initiative_reports(status);

-- updated_at triggers (uses existing public.update_updated_at() function)
DROP TRIGGER IF EXISTS ngo_organizations_updated_at ON public.ngo_organizations;
CREATE TRIGGER ngo_organizations_updated_at
  BEFORE UPDATE ON public.ngo_organizations
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

DROP TRIGGER IF EXISTS community_initiatives_updated_at ON public.community_initiatives;
CREATE TRIGGER community_initiatives_updated_at
  BEFORE UPDATE ON public.community_initiatives
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

DROP TRIGGER IF EXISTS initiative_participants_updated_at ON public.initiative_participants;
CREATE TRIGGER initiative_participants_updated_at
  BEFORE UPDATE ON public.initiative_participants
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- Service-role only Data API access (matches existing tables)
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'ngo_organizations',
    'community_initiatives',
    'initiative_participants',
    'initiative_updates',
    'initiative_reports'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated', tbl);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO service_role', tbl);
  END LOOP;
END
$$;
