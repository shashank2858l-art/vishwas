-- Migration: Citizen application review & Admin approval for Initiative Events

DO $$
DECLARE
  c_name text;
BEGIN
  SELECT conname INTO c_name
  FROM pg_constraint
  WHERE conrelid = 'public.initiative_participants'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) LIKE '%status%';
  IF c_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.initiative_participants DROP CONSTRAINT %I', c_name);
  END IF;
END $$;

ALTER TABLE public.initiative_participants
  ALTER COLUMN status SET DEFAULT 'pending_approval',
  ADD COLUMN IF NOT EXISTS applicant_name TEXT,
  ADD COLUMN IF NOT EXISTS applicant_email TEXT,
  ADD COLUMN IF NOT EXISTS mobile_number TEXT,
  ADD COLUMN IF NOT EXISTS verification_note TEXT,
  ADD COLUMN IF NOT EXISTS reviewed_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;

ALTER TABLE public.initiative_participants
  ADD CONSTRAINT initiative_participants_status_check
  CHECK (status IN ('pending_approval', 'approved', 'rejected', 'registered', 'withdrawn', 'attended'));
