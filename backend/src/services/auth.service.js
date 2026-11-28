/**
 * Auth Service — Business logic for authentication.
 * 
 * Handles signup, login, and admin login.
 * Uses bcrypt for password hashing and JWT for token generation.
 */

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { ROLES } = require('../config/constants');
const UserModel = require('../models/user.model');
const AppError = require('../utils/AppError');
const logger = require('../utils/logger');
const FaceService = require('./face.service');
const FaceModel = require('../models/admin-face.model');

const SALT_ROUNDS = 12;

/**
 * Generate a JWT token for a user.
 * @param {Object} user - User object with id and role
 * @returns {string} JWT token
 */
function generateToken(user) {
  return jwt.sign(
    { userId: user.id, role: user.role },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn },
  );
}

/**
 * Strip sensitive fields from user object before sending to client.
 * @param {Object} user
 * @returns {Object}
 */
function sanitizeUser(user) {
  const { password_hash, ...safeUser } = user;
  return safeUser;
}

async function checkPassword(email, password) {
  const user = await UserModel.findByEmail(email);
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    throw AppError.unauthorized('Invalid email or password');
  }
  return user;
}

function adminResult({ user, version, method }) {
  const token = jwt.sign(
    { userId: user.id, role: user.role, adminVersion: version, adminMethod: method },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn, algorithm: 'HS256' },
  );
  return { user: sanitizeUser(user), token };
}

const AuthService = {
  /**
   * Register a new user.
   * 
   * @param {Object} data - { name, email, phone, password, role? }
   * @returns {Promise<{ user: Object, token: string }>}
   */
  async signup(data) {
    const { name, email, phone, password, role } = data;
    if (role && role !== ROLES.CITIZEN) {
      throw AppError.forbidden('Public signup is limited to citizen accounts');
    }

    // Check if user already exists
    const existing = await UserModel.findByEmail(email);
    if (existing) {
      throw AppError.conflict('An account with this email already exists');
    }

    // Hash password
    const password_hash = await bcrypt.hash(password, SALT_ROUNDS);

    // Create user
    const user = await UserModel.create({
      name,
      email,
      phone: phone || null,
      password_hash,
      role: ROLES.CITIZEN,
    });

    // Generate token
    const token = generateToken(user);

    logger.info(`New user registered: ${user.email} (${user.role})`);

    return { user: sanitizeUser(user), token };
  },

  /**
   * Authenticate a user with email and password.
   * 
   * @param {string} email
   * @param {string} password
   * @returns {Promise<{ user: Object, token: string }>}
   */
  async login(email, password) {
    const user = await checkPassword(email, password);
    if (user.role === ROLES.ADMIN) {
      throw AppError.forbidden('Use the two-step administrator sign-in.');
    }

    // Generate token
    const token = generateToken(user);

    logger.info(`User logged in: ${user.email}`);

    return { user: sanitizeUser(user), token };
  },

  /**
   * Admin-specific login — validates role after authentication.
   * 
   * @param {string} email
   * @param {string} password
   * @returns {Promise<{ user: Object, token: string }>}
   */
  async adminLogin() {
    throw AppError.forbidden('Use the two-step administrator sign-in.');
  },

  /**
   * Google Login — Verifies Supabase token and creates/logs in user.
   * 
   * @param {string} supabaseToken
   * @returns {Promise<{ user: Object, token: string }>}
   */
  async googleLogin(supabaseToken) {
    const { supabaseAdmin } = require('../config/supabase');
    
    // Verify token with Supabase
    const { data: { user: supabaseUser }, error } = await supabaseAdmin.auth.getUser(supabaseToken);
    
    if (error || !supabaseUser) {
      throw AppError.unauthorized('Invalid Google session');
    }

    const email = supabaseUser.email;
    const name = supabaseUser.user_metadata?.full_name || supabaseUser.user_metadata?.name || 'Google User';

    // Check if user exists in our public.users table
    let user = await UserModel.findByEmail(email);

    if (!user) {
      // Create citizen user if doesn't exist
      user = await UserModel.create({
        name,
        email,
        phone: supabaseUser.phone || null,
        password_hash: 'GOOGLE_AUTH_USER', // Placeholder for social users
        role: ROLES.CITIZEN,
      });
      logger.info(`New Google user registered: ${user.email}`);
    }

    if (user.role === ROLES.ADMIN) {
      throw AppError.forbidden('Use the two-step administrator sign-in.');
    }

    // Generate our custom JWT token
    const token = generateToken(user);

    logger.info(`Google user logged in: ${user.email}`);

    return { user: sanitizeUser(user), token };
  },

  async adminLoginStep1(email, password) {
    const user = await checkPassword(email, password);
    if (user.role !== ROLES.ADMIN) {
      throw AppError.forbidden('This login is restricted to administrators');
    }
    const factor = await FaceModel.getFactor(user.id);
    return { tempToken: FaceService.issueSession(user), requiresFaceEnrollment: !factor?.enrolled_at };
  },

  async adminLoginStep2(tempToken, challengeId) {
    return adminResult(await FaceService.verify(tempToken, challengeId));
  },

  async registerAdminFace(tempToken, challengeId, consent, code) {
    const { user } = await FaceService.enroll(tempToken, challengeId, consent, code);
    return { tempToken: FaceService.issueSession(user) };
  },

  async recoverAdmin(tempToken, code) {
    return adminResult(await FaceService.recover(tempToken, code));
  },
};

module.exports = AuthService;
