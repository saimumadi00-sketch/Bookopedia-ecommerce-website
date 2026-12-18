// FILE: server/src/config/env.js — reads all configuration from environment variables in one place.
// Design patterns: Configuration object (single source of truth) + fail-fast validation of required settings.
// Connected to: almost every server file (db/pool.js, middleware/auth.js, services/authService.js, services/mailer.js, app.js).

// Load variables from server/.env into process.env (never committed; server/.env.example is the template).
require('dotenv').config();

// required(name): return the variable or stop the server immediately with a clear message.
function required(name) {
  // Read it.
  const value = process.env[name];
  // Missing → crash early instead of failing later in a confusing way.
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  // The value.
  return value;
}

// The configuration object (with defaults for optional values).
const env = {
  // 'development' | 'test' | 'production'.
  nodeEnv: process.env.NODE_ENV || 'development',
  // HTTP port.
  port: Number(process.env.PORT) || 5000,
  // MySQL connection settings.
  db: {
    // Database host.
    host: process.env.DB_HOST || 'localhost',
    // MySQL default port.
    port: Number(process.env.DB_PORT) || 3306,
    // Required.
    user: required('DB_USER'),
    // Password (may be empty locally).
    password: process.env.DB_PASSWORD || '',
    // Required database name.
    database: required('DB_NAME'),
  },
  // Secret used to sign login tokens (required).
  jwtSecret: required('JWT_SECRET'),
  // Token lifetime.
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1h',
  // bcrypt cost factor (higher = slower to crack).
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS) || 12,
  // Password-reset link lifetime in minutes.
  resetTtlMinutes: Number(process.env.PASSWORD_RESET_TTL_MINUTES) || 15,
  // Allowed CORS origin and base for reset links.
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  // Email (SMTP) settings for password-reset emails.
  smtp: {
    // Empty host = no email server (reset links are printed instead).
    host: process.env.SMTP_HOST || '',
    // Submission port.
    port: Number(process.env.SMTP_PORT) || 587,
    // Credentials.
    user: process.env.SMTP_USER || '',
    password: process.env.SMTP_PASSWORD || '',
    // Sender address.
    from: process.env.MAIL_FROM || 'Bookopedia <no-reply@bookopedia.local>',
  },
};

// Convenience flag for test mode.
env.isTest = env.nodeEnv === 'test';
// Shared by all modules (Node caches it, so it is effectively a Singleton).
module.exports = env;
