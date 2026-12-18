// FILE: server/src/services/mailer.js — sends emails (password-reset links) for the legacy API.
// Design patterns: Strategy chosen at start-up (real SMTP transport, a test outbox array, or console output) behind
//   one sendMail() function; Test double (outbox) so tests can read the email without a mail server.
// Connected to: services/authService.js (forgotPassword), server/tests/auth.test.js (reads outbox), config/env.js (SMTP settings).
// Email library.
const nodemailer = require('nodemailer');
// SMTP settings.
const env = require('../config/env');

// Without SMTP_HOST, mail is printed to the console (development) or kept in `outbox` (tests).
// Emails captured during tests.
const outbox = [];
// Real SMTP transport only when a host is configured; otherwise null.
const transport = env.smtp.host
  ? nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.port === 465,
      auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.password } : undefined,
    })
  : null;

// sendMail({ to, subject, text }): deliver one plain-text email.
async function sendMail({ to, subject, text }) {
  // Real server configured → send it.
  if (transport) return transport.sendMail({ from: env.smtp.from, to, subject, text });
  // Tests → store it in the outbox.
  if (env.isTest) return outbox.push({ to, subject, text });
  // Development → print it to the console.
  console.log(`\n[mail] To: ${to}\nSubject: ${subject}\n\n${text}\n`);
  // Nothing to return.
  return undefined;
}

// Exported function and test outbox.
module.exports = { sendMail, outbox };
