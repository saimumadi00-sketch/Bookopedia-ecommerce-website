// FILE: server/src/middleware/rateLimits.js — limits how often one client may try to sign in, register or reset a password.
// Design patterns: Factory function (make) producing configured middleware; Rate limiting (brute-force protection).
// Connected to: routes/authRoutes.js (each auth route uses one limiter).

// Rate-limit middleware library.
const rateLimit = require('express-rate-limit');

// NFR-07: throttle sign-in, registration and password recovery.
// make(limit, minutes, message): allow `limit` requests per `minutes` window per client.
const make = (limit, windowMinutes, message) =>
  // Configure the limiter.
  rateLimit({
    // Window length in milliseconds.
    windowMs: windowMinutes * 60 * 1000,
    // Maximum requests per window.
    limit,
    // Send the standard RateLimit headers.
    standardHeaders: 'draft-7',
    // No old X-RateLimit headers.
    legacyHeaders: false,
    // JSON body for 429 Too Many Requests.
    message: { error: message },
  });

// The three limiters.
module.exports = {
  // 5 login attempts per 15 minutes (configurable for tests).
  loginLimiter: make(Number(process.env.LOGIN_RATE_LIMIT) || 5, 15, 'Too many login attempts. Try again in 15 minutes.'),
  // 10 registrations per hour.
  registerLimiter: make(10, 60, 'Too many accounts created from this address. Try again later.'),
  // 5 password-reset requests per 15 minutes.
  recoveryLimiter: make(5, 15, 'Too many password-reset requests. Try again later.'),
};
