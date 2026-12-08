# Razorpay Charity & Admin Approval Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace UPI QR charity donations with verified Razorpay Checkout (₹1+), add user donation history in `/support`, and add Admin Charity Funds approval and goal-collection tracking in `/admin`.

**Architecture:** Backend creates Razorpay Orders via `https://api.razorpay.com/v1/orders`, verifies checkout responses via HMAC-SHA256 + Razorpay payment lookup, and enforces `UNIQUE(razorpay_payment_id)` idempotency. Fundraisers start in `pending_approval`, collect into the platform Razorpay account once `active`, transition to `goal_reached` when target is met, and let admins tick `collected`.

**Tech Stack:** Node.js (Express, `node:crypto`, `fetch`), Supabase PostgreSQL, Next.js 16 (React 19, TypeScript, Tailwind), Razorpay Checkout (`checkout.js`).

**Spec:** `docs/superpowers/specs/2026-12-07-razorpay-charity-design.md`

## Global Constraints
- Minimum verified transaction amount: `₹1` (`100` paise).
- Zero duplicate donations: idempotent by `razorpay_payment_id` (both service-level check and DB `UNIQUE` constraint).
- Never commit `RAZORPAY_KEY_ID` or `RAZORPAY_KEY_SECRET` into tracked files.
- Keep all 11 i18n locale files (`en`, `hi`, `kn`, `te`, `ta`, `ml`, `mr`, `gu`, `bn`, `pa`, `or`) compiling under `Record<TranslationKey, string>`.

## Review Focus
- Replaying the same `razorpay_payment_id` across concurrent or sequential `/razorpay/verify` calls must never increment `raised_amount` or `donor_count` twice.
- Client sending a tampered `amount` in `/razorpay/verify` must be ignored/rejected against Razorpay's authoritative `payment.amount`.
- Campaign transitioning to `goal_reached` must block new orders/donations while allowing admins to tick `collected`.
- Unauthenticated or non-admin users must receive `401`/`403` on `/api/admin/fundraisers*` and `/api/admin/donations`.
- `pending_approval` and `rejected` campaigns must not appear in public `/api/fundraisers` listings.

---

### Task 1: Database Migration, Env Config, and Constants
**Files:**
- Modify: `backend/supabase/deploy.sql`
- Create: `backend/supabase/migrations/20261207000000_razorpay_charity.sql`
- Modify: `backend/src/config/env.js`
- Modify: `backend/.env.example`
- Modify: `backend/src/config/constants.js`

- [ ] Add Razorpay env vars (`razorpayKeyId`, `razorpayKeySecret`, `razorpayWebhookSecret`) to `env.js` and `.env.example`.
- [ ] Add `FUNDRAISER_STATUS` and charity `AUDIT_ACTIONS` to `constants.js`.
- [ ] Update `deploy.sql` and create additive migration `20261207000000_razorpay_charity.sql`.

### Task 2: Razorpay Service & Backend TDD Suite
**Files:**
- Create: `backend/src/services/razorpay.service.js`
- Create: `backend/test/razorpay-charity.test.js`

- [ ] Write failing unit tests for Razorpay signature verification, order creation (`>= ₹1`), payment amount/status validation, duplicate `razorpay_payment_id` idempotency, `pending_approval` default, admin approve/reject, `goal_reached` auto-transition, and admin `collected` tick.
- [ ] Run `node --test test/razorpay-charity.test.js` and verify RED failures.
- [ ] Implement `razorpay.service.js`.

### Task 3: Models, Fundraiser Service, Controllers, Validators, Routes
**Files:**
- Modify: `backend/src/models/fundraiser.model.js`
- Modify: `backend/src/models/donation.model.js`
- Modify: `backend/src/services/fundraiser.service.js`
- Modify: `backend/src/controllers/fundraiser.controller.js`
- Modify: `backend/src/routes/fundraiser.routes.js`
- Modify: `backend/src/controllers/admin.controller.js`
- Modify: `backend/src/routes/admin.routes.js`
- Create: `backend/src/validators/fundraiser.validator.js`

- [ ] Implement models, service methods, validators, controllers, and routes.
- [ ] Run `node --test test/razorpay-charity.test.js` and full backend test suite to verify GREEN.

### Task 4: Frontend Support Page — Razorpay Checkout, Create Form, My Donations Tab
**Files:**
- Modify: `frontend/src/components/support/FundraiserFeed.tsx`
- Modify: `frontend/src/components/support/CreateFundraiserForm.tsx`
- Create: `frontend/src/components/support/MyDonationsTab.tsx`
- Modify: `frontend/src/app/support/page.tsx`
- Modify: `frontend/src/lib/i18n/locales/*.ts` (all 11 locale files)

- [ ] Replace UPI QR modal with Razorpay Checkout (`₹1`+ support, instant verification).
- [ ] Remove `upiId` from `CreateFundraiserForm.tsx` and explain admin approval + platform Razorpay flow.
- [ ] Add `MyDonationsTab.tsx` and wire into `support/page.tsx`.

### Task 5: Frontend Admin Dashboard — Charity Funds Tab
**Files:**
- Modify: `frontend/src/services/adminService.ts`
- Modify: `frontend/src/app/admin/page.tsx`

- [ ] Add `listFundraisers`, `listDonations`, `reviewFundraiser`, `markFundraiserCollected` to `adminService.ts`.
- [ ] Add `Charity Funds` tab in `admin/page.tsx` with Approve/Reject, `Mark Collected` tick when goal reached, and verified Razorpay transactions ledger.

### Task 6: Verification
- [ ] Run backend tests (`node --test test/*.test.js`).
- [ ] Run frontend TypeScript check (`npx tsc --noEmit`), ESLint on changed files, and Next.js build (`npm run build`).
- [ ] Verify dev server and route HTTP responses locally.
