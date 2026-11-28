/**
 * Express Application Factory
 * 
 * Configures middleware stack, mounts routes, and sets up error handling.
 * Exported separately from server.js for testability.
 */

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const env = require('./config/env');
const { supabaseAdmin } = require('./config/supabase');
const routes = require('./routes');
const errorHandler = require('./middleware/errorHandler');
const sanitize = require('./middleware/sanitize');
const { authenticatedLimiter } = require('./middleware/rateLimiter');
const logger = require('./utils/logger');
const { sendSuccess, sendError } = require('./utils/response');

const app = express();

// ─── Security Headers ──────────────────────────────────
app.use(helmet());

// ─── CORS ───────────────────────────────────────────────
const allowedOrigins = env.corsOrigin.split(',').map((o) => o.trim());

app.use(cors({
  origin: function (origin, callback) {
    // Allow requests with no origin (mobile apps, curl, health checks)
    if (!origin) return callback(null, true);

    // Check exact match from CORS_ORIGIN env var
    if (allowedOrigins.includes(origin)) return callback(null, true);

    // Allow all Vercel preview deployments for this project
    if (origin.endsWith('.vercel.app')) return callback(null, true);

    // Allow localhost in development
    if (env.isDev && origin.includes('localhost')) return callback(null, true);

    callback(new Error(`CORS: Origin ${origin} not allowed`));
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
}));

// ─── Body Parsing ───────────────────────────────────────
app.use('/api/auth/admin-face-frame', (req, res, next) => {
  if (req.method === 'POST' && !req.is('application/json')) {
    return sendError(res, 'Send the camera capture as JSON', 415);
  }
  next();
}, express.json({ limit: '280kb' }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ─── Input Sanitization ────────────────────────────────
app.use(sanitize);

// ─── Request Logging ────────────────────────────────────
app.use((req, res, next) => {
  const start = Date.now();
  const requestPath = req.originalUrl.split('?')[0];

  res.on('finish', () => {
    const duration = Date.now() - start;
    const logLevel = res.statusCode >= 400 ? 'warn' : 'info';

    logger[logLevel](`${req.method} ${requestPath} ${res.statusCode} ${duration}ms`, {
      method: req.method,
      url: requestPath,
      status: res.statusCode,
      duration: `${duration}ms`,
      ip: req.ip,
    });
  });

  next();
});

// ─── Health Check ───────────────────────────────────────
app.get('/api/health', async (req, res, next) => {
  try {
    const { error, status } = await supabaseAdmin
      .from('users')
      .select('id')
      .limit(1)
      .abortSignal(AbortSignal.timeout(3000));
    if (error) {
      logger.warn('Supabase health check failed', { status, code: error.code });
      return sendError(res, 'Database unavailable', 503);
    }
  } catch (error) {
    return next(error);
  }

  sendSuccess(res, {
    status: 'healthy',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    environment: env.nodeEnv,
  }, 'Server is running');
});

// ─── API Routes ─────────────────────────────────────────
app.use('/api', authenticatedLimiter);
app.use('/api', routes);

// ─── 404 Handler ────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.originalUrl} not found`,
  });
});

// ─── Global Error Handler ───────────────────────────────
app.use(errorHandler);

module.exports = app;
