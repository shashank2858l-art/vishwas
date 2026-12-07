-- Migration: Razorpay verified charity payments, admin fundraiser approval, and collection tracking

ALTER TABLE public.fundraisers DROP CONSTRAINT IF EXISTS fundraisers_status_check;

ALTER TABLE public.fundraisers
  ALTER COLUMN status SET DEFAULT 'pending_approval',
  ADD COLUMN IF NOT EXISTS approved_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT,
  ADD COLUMN IF NOT EXISTS collected_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS collected_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS collection_note TEXT;

ALTER TABLE public.fundraisers
  ADD CONSTRAINT fundraisers_status_check
  CHECK (status IN ('pending_approval', 'active', 'goal_reached', 'collected', 'completed', 'rejected', 'closed'));

ALTER TABLE public.donations
  ADD COLUMN IF NOT EXISTS donor_email TEXT,
  ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'INR',
  ADD COLUMN IF NOT EXISTS razorpay_order_id TEXT,
  ADD COLUMN IF NOT EXISTS razorpay_payment_id TEXT,
  ADD COLUMN IF NOT EXISTS razorpay_signature TEXT,
  ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'created',
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;

ALTER TABLE public.donations
  ADD CONSTRAINT donations_payment_status_check
  CHECK (payment_status IN ('created', 'verified', 'test_verified', 'failed'));

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.donations'::regclass
      AND conname = 'donations_razorpay_payment_id_key'
  ) THEN
    ALTER TABLE public.donations
      ADD CONSTRAINT donations_razorpay_payment_id_key UNIQUE (razorpay_payment_id);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_donations_donor_id ON public.donations(donor_id);
CREATE INDEX IF NOT EXISTS idx_donations_order_id ON public.donations(razorpay_order_id);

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
