const env = require('../config/env');
const AppError = require('../utils/AppError');

async function send(code) {
  const message = {
    from: env.adminRecoveryFrom,
    to: [env.adminRecoveryEmail],
    subject: 'Vishwas admin recovery code',
    text: [
      'Your one-time Vishwas admin recovery code is ' + code + '.',
      'It expires in 10 minutes. Enter it on the Vishwas sign-in page after your admin password.',
      'If you did not request this code, you can ignore this message.',
    ].join('\n\n'),
  };

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
      headers: {
        Authorization: 'Bearer ' + env.resendApiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(message),
    });
    if (response.ok) return;
  } catch {
    // Use the same response for network and provider errors.
  }
  throw new AppError('Could not email a recovery code. Try again in a minute.', 503);
}

module.exports = { send };
