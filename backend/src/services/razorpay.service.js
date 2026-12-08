/**
 * Razorpay Payment Gateway Service
 * Creates orders via Razorpay REST API, verifies Checkout HMAC-SHA256 signatures,
 * and fetches/captures authoritative payment records.
 */

const { createHmac, timingSafeEqual } = require('node:crypto');
const env = require('../config/env');
const AppError = require('../utils/AppError');

const RAZORPAY_API_BASE = 'https://api.razorpay.com/v1';

const RazorpayService = {
  isConfigured() {
    return Boolean(env.razorpayKeyId && env.razorpayKeySecret);
  },

  ensureConfigured() {
    if (!this.isConfigured()) {
      throw AppError.internal('Razorpay credentials are not configured on the server');
    }
  },

  getAuthHeader() {
    this.ensureConfigured();
    const token = Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString('base64');
    return `Basic ${token}`;
  },

  /**
   * Verify Razorpay Checkout HMAC-SHA256 signature using constant-time comparison.
   * @param {{ orderId: string, paymentId: string, signature: string }} params
   * @returns {boolean}
   */
  verifyCheckoutSignature({ orderId, paymentId, signature }) {
    if (!orderId || !paymentId || !signature || !env.razorpayKeySecret) {
      return false;
    }

    const expectedHex = createHmac('sha256', env.razorpayKeySecret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    const expectedBuf = Buffer.from(expectedHex, 'utf8');
    const actualBuf = Buffer.from(String(signature).trim(), 'utf8');

    if (expectedBuf.length !== actualBuf.length) {
      return false;
    }

    return timingSafeEqual(expectedBuf, actualBuf);
  },

  /**
   * Create a Razorpay order (amount in paise, minimum 100 paise = Rs 1).
   */
  async createOrder({ amountPaise, currency = 'INR', receipt, notes = {} }) {
    const authHeader = this.getAuthHeader();
    const res = await fetch(`${RAZORPAY_API_BASE}/orders`, {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency,
        receipt,
        notes,
        payment_capture: 1,
      }),
    });

    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = body?.error?.description || 'Failed to create Razorpay order';
      throw AppError.badRequest(msg);
    }
    return body;
  },

  /**
   * Fetch authoritative payment details from Razorpay.
   */
  async fetchOrder(orderId) {
    const res = await fetch(`${RAZORPAY_API_BASE}/orders/${encodeURIComponent(orderId)}`, {
      headers: { Authorization: this.getAuthHeader() },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw AppError.badRequest('Unable to verify the Razorpay order');
    return res.json();
  },

  async fetchOrderPayments(orderId) {
    const res = await fetch(`${RAZORPAY_API_BASE}/orders/${encodeURIComponent(orderId)}/payments`, {
      headers: { Authorization: this.getAuthHeader() },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw AppError.badRequest('Unable to check payments for this Razorpay order');
    const body = await res.json();
    if (!Array.isArray(body.items)) throw AppError.internal('Unexpected response from Razorpay');
    return body.items;
  },

  async fetchPayment(paymentId) {
    const authHeader = this.getAuthHeader();
    const res = await fetch(`${RAZORPAY_API_BASE}/payments/${encodeURIComponent(paymentId)}`, {
      method: 'GET',
      headers: {
        Authorization: authHeader,
      },
    });

    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = body?.error?.description || 'Unable to verify payment with Razorpay';
      throw AppError.badRequest(msg);
    }
    return body;
  },

  /**
   * Capture an authorized Razorpay payment.
   */
  async capturePayment(paymentId, amountPaise, currency = 'INR') {
    const authHeader = this.getAuthHeader();
    const res = await fetch(`${RAZORPAY_API_BASE}/payments/${encodeURIComponent(paymentId)}/capture`, {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency,
      }),
    });

    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = body?.error?.description || 'Unable to capture Razorpay payment';
      throw AppError.badRequest(msg);
    }
    return body;
  },
};

module.exports = RazorpayService;
