/**
 * Environment Configuration
 * Centralizes all env var access with validation.
 * Fails fast on missing required variables in production.
 */

const dotenv = require('dotenv');
const fs = require('fs');
const path = require('path');

const envFilePath = path.resolve(__dirname, '../../.env');
dotenv.config({ path: envFilePath });

const requiredVars = [
  'SUPABASE_URL',
  'SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'JWT_SECRET',
];

const PLACEHOLDER_MARKERS = [
  'your-project.supabase.co',
  'your-publishable-or-anon-key',
  'your-secret-or-service-role-key',
  'your-super-secret-jwt-key',
];

/**
 * Validate that all required environment variables are set and non-placeholder.
 * Throws in production; prints an actionable setup message and exits cleanly in dev.
 */
function validateEnv() {
  const missing = requiredVars.filter((key) => {
    const val = process.env[key]?.trim();
    return !val || PLACEHOLDER_MARKERS.some((marker) => val.includes(marker));
  });

  if (missing.length > 0) {
    const hasEnvFile = fs.existsSync(envFilePath);
    const hint = hasEnvFile
      ? `Fill real values in ${envFilePath} for: ${missing.join(', ')}`
      : `Missing ${envFilePath}. Copy backend/.env.example to backend/.env and set real values for: ${missing.join(', ')}`;
    const message = `Missing or placeholder required environment variables: ${missing.join(', ')}.\n${hint}`;

    if (process.env.NODE_ENV === 'production') {
      throw new Error(message);
    }

    if (process.env.NODE_ENV !== 'test') {
      console.error(`\n❌ Backend configuration error:\n${message}\n`);
      process.exit(1);
    }

    console.warn(`⚠️  ${message}`);
  }
}

validateEnv();

const env = {
  // Server
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT, 10) || 5000,
  isDev: (process.env.NODE_ENV || 'development') === 'development',
  isProd: process.env.NODE_ENV === 'production',

  // Supabase
  supabaseUrl: process.env.SUPABASE_URL,
  supabaseAnonKey: process.env.SUPABASE_ANON_KEY,
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,

  // JWT
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',

  // CORS
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:3000,http://localhost:3001,http://localhost:5173',

  // Rate Limiting
  rateLimitWindowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS, 10) || 900000,
  rateLimitMaxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS, 10) || 100,

  // AI
  geminiApiKey: process.env.GEMINI_API_KEY,

  // Razorpay Payments
  razorpayKeyId: process.env.RAZORPAY_KEY_ID?.trim() || '',
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET?.trim() || '',
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || '',

  // Escalation
  escalationThresholdHours: parseInt(process.env.ESCALATION_THRESHOLD_HOURS, 10) || 48,
  escalationCron: process.env.ESCALATION_CRON || '0 * * * *',

  // Upload
  maxFileSizeMB: parseInt(process.env.MAX_FILE_SIZE_MB, 10) || 10,
  uploadBucket: process.env.UPLOAD_BUCKET || 'complaint-media',

  // Admin Defaults
  adminEmail: process.env.ADMIN_EMAIL || 'admin@vishwas.com',
  adminPassword: process.env.ADMIN_PASSWORD,
  adminRecoveryEmail: process.env.ADMIN_RECOVERY_EMAIL?.trim(),
  adminRecoveryFrom: process.env.ADMIN_RECOVERY_FROM?.trim() || 'Vishwas <onboarding@resend.dev>',
  resendApiKey: process.env.RESEND_API_KEY?.trim(),
};

module.exports = env;
