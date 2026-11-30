const nodemailer = require('nodemailer');
const env = require('../config/env');

// Without SMTP_HOST, mail is printed to the console (development) or kept in `outbox` (tests).
const outbox = [];
const transport = env.smtp.host
  ? nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.port === 465,
      auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.password } : undefined,
    })
  : null;

async function sendMail({ to, subject, text }) {
  if (transport) return transport.sendMail({ from: env.smtp.from, to, subject, text });
  if (env.isTest) return outbox.push({ to, subject, text });
  console.log(`\n[mail] To: ${to}\nSubject: ${subject}\n\n${text}\n`);
  return undefined;
}

module.exports = { sendMail, outbox };
