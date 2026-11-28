const { randomBytes } = require('node:crypto');
const env = require('../config/env');
const UserModel = require('../models/user.model');
const bcrypt = require('bcryptjs');
const logger = require('../utils/logger');
const { ROLES } = require('../config/constants');

const DEFAULT_OFFICIALS = [
  { name: 'Municipal Ward Officer', email: 'ward.officer@vishwas.local', role: ROLES.VALIDATOR },
  { name: 'Sanitation & Health Inspector', email: 'sanitation.inspector@vishwas.local', role: ROLES.VALIDATOR },
  { name: 'Police & Safety Cell', email: 'safety.cell@vishwas.local', role: ROLES.VALIDATOR },
  { name: 'Anti-Corruption Vigilance', email: 'vigilance.cell@vishwas.local', role: ROLES.VALIDATOR },
  { name: 'District NGO Coordinator', email: 'ngo.coordinator@vishwas.local', role: ROLES.NGO },
];

async function seedOfficials() {
  for (const official of DEFAULT_OFFICIALS) {
    const existing = await UserModel.findByEmail(official.email);
    if (existing) continue;
    const password_hash = await bcrypt.hash(randomBytes(32).toString('hex'), 10);
    await UserModel.create({
      name: official.name,
      email: official.email,
      phone: null,
      password_hash,
      role: official.role,
    });
    logger.info(`Seeded official account: ${official.email} (${official.role})`);
  }
}

async function seedAdminUser(retries = 3) {
  const { adminEmail, adminPassword } = env;

  try {
    if (adminPassword) {
      const existingAdmin = await UserModel.findByEmail(adminEmail);
      if (existingAdmin) {
        logger.info(`Admin user already exists: ${adminEmail}`);
      } else {
        const password_hash = await bcrypt.hash(adminPassword, 10);
        await UserModel.create({
          name: 'System Administrator',
          email: adminEmail,
          phone: null,
          password_hash,
          role: ROLES.ADMIN,
        });
        logger.info(`Default admin user created: ${adminEmail}`);
      }
    }

    await seedOfficials();
  } catch (err) {
    if (retries > 0) {
      logger.warn(`Failed to seed admin/official users. Retrying in 5s... (${retries} retries left). Error: ${err.message}`);
      setTimeout(() => seedAdminUser(retries - 1), 5000);
    } else {
      logger.error('Failed to seed admin/official users after multiple attempts:', err);
    }
  }
}

module.exports = { seedAdminUser };
