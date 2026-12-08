# Razorpay Charity & Admin Approval Design

**Date:** 2026-12-07
**Scope:** Replace UPI QR donations with verified Razorpay Checkout (₹1+), add donor history in `/support`, and add Admin Charity Funds approval & collection tracking in `/admin`.

## Goals
- Replace the self-reported UPI QR modal in `/support` with server-verified Razorpay Checkout supporting donations from `₹1` upward.
- Prevent duplicate payments via HMAC-SHA256 signature verification, Razorpay payment lookup, and a `UNIQUE(razorpay_payment_id)` constraint in PostgreSQL.
- Show signed-in users their total donated amount, verified transaction history, and submitted campaign statuses inside `/support`.
- Require admin approval before newly requested fundraisers appear publicly; route all approved donations into the platform Razorpay account; and give admins a **Charity Funds** tab in `/admin` with Approve/Reject actions, a verified transactions ledger, and a **Mark Collected** tick once a campaign reaches its target amount.

## Non-Goals
- Individual beneficiary bank/UPI payouts (all funds collect into the single platform Razorpay account; admin marks collection/settlement manually).
- External webhook-only asynchronous flows without interactive checkout verification (though optional webhook support can share the same idempotent recorder).

## Approaches Considered
1. **Razorpay Orders API + Server-Side HMAC & Payment Fetch + DB Idempotency (Chosen)**: Keeps inline Checkout modal UX, cryptographically verifies `order_id|payment_id`, verifies authoritative payment status and amount from Razorpay, and guarantees zero duplicates via `UNIQUE(razorpay_payment_id)`.
2. **Razorpay Payment Links**: Breaks inline modal experience and makes binding `donor_id` and instant UI refresh unreliable.
3. **Client-only verification**: Insecure and prone to duplicate or forged submissions.

## Architecture Summary
- **Database (`deploy.sql` + migration `20261207000000_razorpay_charity.sql`)**:
  - `fundraisers.status` expands to `pending_approval`, `active`, `goal_reached`, `collected`, `completed`, `rejected`, `closed`, with `approved_by`, `approved_at`, `rejection_reason`, `collected_by`, `collected_at`, `collection_note`.
  - `donations` adds `donor_email`, `currency`, `razorpay_order_id`, `razorpay_payment_id TEXT UNIQUE`, `razorpay_signature`, `payment_status`, `verified_at`.
- **Backend**:
  - `razorpay.service.js`: creates Razorpay orders via REST API, verifies HMAC-SHA256 signatures with `timingSafeEqual`, and fetches payment details from Razorpay.
  - `fundraiser.service.js`: `create()` sets `pending_approval`; `createRazorpayOrder()` validates `amount >= 1` and active campaign; `verifyRazorpayPayment()` performs signature + Razorpay payment checks + idempotent insert + atomic goal transition to `goal_reached`; `listMyDonations()` and `listMyRequests()` power `/support`; `adminReview()` and `adminMarkCollected()` power `/admin`.
  - Disable old unverified `POST /fundraisers/:id/donate` endpoint (`410` / removed from active client flow).
- **Frontend**:
  - `FundraiserFeed.tsx`: Razorpay Checkout script loader & modal (`₹1` quick option + custom `min=1`), verified receipt banner.
  - `CreateFundraiserForm.tsx`: remove `upiId`, show admin approval + platform Razorpay notice.
  - `MyDonationsTab.tsx` + `/support/page.tsx`: add "My Donations" tab showing total donated, verified transactions, and user's funding requests.
  - `/admin/page.tsx` + `adminService.ts`: add "Charity Funds" tab with pending queue, Approve/Reject controls, "Mark Collected" tick for goal-reached campaigns, and verified ₹1+ donations ledger.
