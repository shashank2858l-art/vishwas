-- ============================================
-- VISHWAS — COMPLETE PRODUCTION DATABASE SETUP
-- ============================================
-- Run this ENTIRE script in Supabase SQL Editor.
-- This script can be rerun without replacing application data.

BEGIN;
-- ============================================

-- ═══════════════════════════════════════════════════════
-- 1. CORE TABLES
-- ═══════════════════════════════════════════════════════

-- ─── USERS ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  phone TEXT,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'citizen'
    CHECK (role IN ('citizen', 'admin', 'ngo', 'validator')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ─── COMPLAINTS ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.complaints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_code TEXT UNIQUE NOT NULL,
  pin_code TEXT NOT NULL,
  submitted_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  anonymous BOOLEAN DEFAULT false,
  proxy_mode BOOLEAN DEFAULT false,
  title TEXT NOT NULL,
  raw_text TEXT NOT NULL,
  ai_summary TEXT,
  category TEXT,
  priority TEXT DEFAULT 'medium'
    CHECK (priority IN ('low', 'medium', 'high', 'critical')),
  urgency_score INTEGER DEFAULT 0
    CHECK (urgency_score BETWEEN 0 AND 100),
  location TEXT,
  media_urls TEXT[] DEFAULT '{}',
  status TEXT DEFAULT 'submitted'
    CHECK (status IN (
      'submitted', 'verified', 'assigned',
      'under_review', 'action_taken', 'resolved', 'escalated', 'rejected'
    )),
  escalation_level INTEGER DEFAULT 0,
  genuineness_score INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ─── COMPLAINT TIMELINE ─────────────────────────────────
CREATE TABLE IF NOT EXISTS public.complaint_timeline (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id UUID NOT NULL REFERENCES public.complaints(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  note TEXT,
  updated_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  proof_urls TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ─── VALIDATIONS (Community Trust) ──────────────────────
CREATE TABLE IF NOT EXISTS public.validations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id UUID NOT NULL REFERENCES public.complaints(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL
    CHECK (type IN ('support_vote', 'trusted_verify')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(complaint_id, user_id, type)
);

-- ─── ASSIGNMENTS ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id UUID NOT NULL REFERENCES public.complaints(id) ON DELETE CASCADE,
  assigned_to UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  assigned_role TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ─── AUDIT LOGS ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id UUID REFERENCES public.complaints(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  actor UUID REFERENCES public.users(id) ON DELETE SET NULL,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_complaint_id ON public.audit_logs(complaint_id);

-- ─── COMPLAINT COMMENTS (Instagram-style Public Feed Discussion) ──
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

-- ─── FUNDRAISERS (Community Support) ────────────────────
CREATE TABLE IF NOT EXISTS public.fundraisers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'other'
    CHECK (category IN ('medical', 'education', 'disaster', 'legal', 'housing', 'community', 'relief', 'loan', 'other')),
  goal_amount INTEGER NOT NULL DEFAULT 0,
  raised_amount INTEGER NOT NULL DEFAULT 0,
  creator_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  creator_name TEXT NOT NULL,
  creator_email TEXT,
  creator_phone TEXT,
  upi_id TEXT,
  hidden_from_public BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'pending_approval'
    CHECK (status IN ('pending_approval', 'active', 'goal_reached', 'collected', 'completed', 'rejected', 'closed')),
  donor_count INTEGER NOT NULL DEFAULT 0,
  image_url TEXT,
  approved_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  rejection_reason TEXT,
  collected_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  collected_at TIMESTAMPTZ,
  collection_note TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ─── DONATIONS ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.donations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fundraiser_id UUID NOT NULL REFERENCES public.fundraisers(id) ON DELETE CASCADE,
  donor_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  donor_name TEXT NOT NULL DEFAULT 'Anonymous',
  donor_email TEXT,
  amount INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'INR',
  razorpay_order_id TEXT,
  razorpay_payment_id TEXT UNIQUE,
  razorpay_signature TEXT,
  payment_status TEXT NOT NULL DEFAULT 'created'
    CHECK (payment_status IN ('created', 'verified', 'test_verified', 'failed')),
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ─── NGO ORGANIZATIONS ──────────────────────────────────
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

-- ─── COMMUNITY INITIATIVES ──────────────────────────────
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

-- ─── INITIATIVE PARTICIPANTS ────────────────────────────
CREATE TABLE IF NOT EXISTS public.initiative_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  initiative_id UUID NOT NULL REFERENCES public.community_initiatives(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  participation_type TEXT NOT NULL DEFAULT 'volunteer'
    CHECK (participation_type IN ('volunteer', 'supporter')),
  status TEXT NOT NULL DEFAULT 'pending_approval'
    CHECK (status IN ('pending_approval', 'approved', 'rejected', 'registered', 'withdrawn', 'attended')),
  applicant_name TEXT,
  applicant_email TEXT,
  mobile_number TEXT,
  verification_note TEXT,
  reviewed_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  share_name_publicly BOOLEAN NOT NULL DEFAULT true,
  note TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (initiative_id, user_id)
);

-- ─── INITIATIVE UPDATES ─────────────────────────────────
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

-- ─── INITIATIVE REPORTS ─────────────────────────────────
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


-- Backfill columns needed by earlier database installs before creating indexes.
ALTER TABLE public.complaints
  ADD COLUMN IF NOT EXISTS ai_summary TEXT,
  ADD COLUMN IF NOT EXISTS urgency_score INTEGER DEFAULT 0 CHECK (urgency_score BETWEEN 0 AND 100),
  ADD COLUMN IF NOT EXISTS genuineness_score INTEGER DEFAULT 0;

-- ═══════════════════════════════════════════════════════
-- 2. INDEXES
-- ═══════════════════════════════════════════════════════

-- Complaints
CREATE INDEX IF NOT EXISTS idx_complaints_code ON public.complaints(complaint_code);
CREATE INDEX IF NOT EXISTS idx_complaints_status ON public.complaints(status);
CREATE INDEX IF NOT EXISTS idx_complaints_submitted_by ON public.complaints(submitted_by);
CREATE INDEX IF NOT EXISTS idx_complaints_category ON public.complaints(category);
CREATE INDEX IF NOT EXISTS idx_complaints_created_at ON public.complaints(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_complaints_updated_at ON public.complaints(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_complaints_ai_summary ON public.complaints USING btree (status) WHERE ai_summary IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_complaints_priority_status ON public.complaints USING btree (priority, status);

-- Timeline
CREATE INDEX IF NOT EXISTS idx_timeline_complaint ON public.complaint_timeline(complaint_id);
CREATE INDEX IF NOT EXISTS idx_timeline_created_at ON public.complaint_timeline(created_at);

-- Validations
CREATE INDEX IF NOT EXISTS idx_validations_complaint ON public.validations(complaint_id);
CREATE INDEX IF NOT EXISTS idx_validations_user ON public.validations(user_id);

-- Assignments
CREATE INDEX IF NOT EXISTS idx_assignments_complaint ON public.assignments(complaint_id);
CREATE INDEX IF NOT EXISTS idx_assignments_assignee ON public.assignments(assigned_to);

-- Audit
CREATE INDEX IF NOT EXISTS idx_audit_complaint ON public.audit_logs(complaint_id);
CREATE INDEX IF NOT EXISTS idx_audit_action ON public.audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_audit_created_at ON public.audit_logs(created_at DESC);

-- Fundraisers
CREATE INDEX IF NOT EXISTS idx_fundraisers_status ON public.fundraisers(status);
CREATE INDEX IF NOT EXISTS idx_fundraisers_category ON public.fundraisers(category);
CREATE INDEX IF NOT EXISTS idx_fundraisers_created_at ON public.fundraisers(created_at DESC);

-- Donations
CREATE INDEX IF NOT EXISTS idx_donations_fundraiser ON public.donations(fundraiser_id);
CREATE INDEX IF NOT EXISTS idx_donations_donor_id ON public.donations(donor_id);

-- NGO Organizations & Community Initiatives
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


-- ═══════════════════════════════════════════════════════
-- 3. TRIGGERS
-- ═══════════════════════════════════════════════════════

-- Auto-update updated_at function
CREATE OR REPLACE FUNCTION public.update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Complaints updated_at trigger
DROP TRIGGER IF EXISTS complaints_updated_at ON public.complaints;
CREATE TRIGGER complaints_updated_at
  BEFORE UPDATE ON public.complaints
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- Fundraisers updated_at trigger
DROP TRIGGER IF EXISTS fundraisers_updated_at ON public.fundraisers;
CREATE TRIGGER fundraisers_updated_at
  BEFORE UPDATE ON public.fundraisers
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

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


-- ═══════════════════════════════════════════════════════
-- 4. FIX STATUS CONSTRAINT (add 'rejected' + 'escalated')
-- ═══════════════════════════════════════════════════════

-- Drop old constraint and re-add with all statuses
ALTER TABLE public.complaints DROP CONSTRAINT IF EXISTS complaints_status_check;
ALTER TABLE public.complaints ADD CONSTRAINT complaints_status_check
  CHECK (status IN ('submitted', 'verified', 'assigned', 'under_review', 'action_taken', 'resolved', 'escalated', 'rejected'));


-- 5. DATA API ACCESS
-- All application tables are accessed through the backend's service role.
DO $$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'users', 'complaints', 'complaint_timeline', 'validations',
    'assignments', 'audit_logs', 'fundraisers', 'donations',
    'ngo_organizations', 'community_initiatives', 'initiative_participants',
    'initiative_updates', 'initiative_reports', 'complaint_comments'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated', table_name);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO service_role', table_name);
  END LOOP;
END
$$;

ALTER FUNCTION public.update_updated_at() SET search_path = '';

-- Files are served by public object URL. The backend handles uploads and deletes.
INSERT INTO storage.buckets (id, name, public)
VALUES ('complaint-media', 'complaint-media', true)
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;

DROP POLICY IF EXISTS "Authenticated users can upload" ON storage.objects;
DROP POLICY IF EXISTS "Public read access" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete own files" ON storage.objects;

COMMIT;

-- Update the campaign in the same transaction as a verified live donation.
CREATE OR REPLACE FUNCTION public.apply_verified_charity_donation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.fundraisers
  SET raised_amount = raised_amount + NEW.amount,
      donor_count = donor_count + 1,
      status = CASE
        WHEN status = 'active' AND goal_amount > 0 AND raised_amount + NEW.amount >= goal_amount
          THEN 'goal_reached'
        ELSE status
      END
  WHERE id = NEW.fundraiser_id;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.apply_verified_charity_donation() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_verified_charity_donation() TO service_role;

DROP TRIGGER IF EXISTS apply_verified_charity_donation ON public.donations;
CREATE TRIGGER apply_verified_charity_donation
AFTER INSERT ON public.donations
FOR EACH ROW
WHEN (NEW.payment_status = 'verified' AND NEW.razorpay_payment_id IS NOT NULL)
EXECUTE FUNCTION public.apply_verified_charity_donation();
