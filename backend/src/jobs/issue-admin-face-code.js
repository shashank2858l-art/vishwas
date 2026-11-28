const env = require('../config/env');
const UserModel = require('../models/user.model');
const FaceService = require('../services/face.service');

async function main() {
  const [email, purpose, target] = process.argv.slice(2);
  if (!email || !['enroll', 'replace', 'login', 'delete'].includes(purpose)) {
    throw new Error('Usage: node src/jobs/issue-admin-face-code.js <admin-email> <enroll|replace|login|delete> [--target=<SUPABASE_URL>]');
  }
  const hostname = new URL(env.supabaseUrl).hostname;
  if (!['localhost', '127.0.0.1', '[::1]'].includes(hostname) && target !== '--target=' + env.supabaseUrl) {
    throw new Error('Set your local Supabase connection or specify the exact intended --target URL.');
  }
  const user = await UserModel.findByEmail(email.trim().toLowerCase());
  if (user?.role !== 'admin') throw new Error('Administrator account not found.');
  const { code } = await FaceService.issueCode(user, purpose);
  process.stdout.write(code + '\n');
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
