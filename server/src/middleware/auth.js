// FILE: server/src/middleware/auth.js — JSON Web Token (JWT) authentication and role checks for the legacy API.
// Design patterns:
//   - Middleware (Chain of Responsibility): authenticate and requireRole sit in front of protected routes.
//   - Higher-order function / Factory: requireRole('Admin') builds a middleware for the given roles (RBAC).
//   - Stateless sessions: the signed token itself carries the user id and role; no session table is needed.
// Connected to: routes/authRoutes.js (/me uses authenticate), services/authService.js (signToken), config/env.js (secret).

// JWT library.
const jwt = require('jsonwebtoken');
// Secret and token lifetime.
const env = require('../config/env');
// HTTP error helper.
const AppError = require('../utils/AppError');

/** Verifies the Bearer JWT and attaches { id, role, email } to req.user. */
function authenticate(req, _res, next) {
  // "Bearer <token>" or ''.
  const header = req.headers.authorization || '';
  // Split into the scheme and the token.
  const [scheme, token] = header.split(' ');
  // Missing or wrong scheme → 401.
  if (scheme !== 'Bearer' || !token) return next(AppError.unauthorized());
  // Verify the signature and expiry.
  try {
    // Throws if the token is invalid or expired.
    const payload = jwt.verify(token, env.jwtSecret);
    // sub = the user id (stored as text in the token).
    req.user = { id: Number(payload.sub), role: payload.role, email: payload.email };
    // Continue to the route.
    return next();
  // Bad token.
  } catch {
    // Ask the user to sign in again.
    return next(AppError.unauthorized('Session expired or invalid. Please log in again.'));
  }
}

/** RBAC guard: requireRole('Admin') or requireRole('Customer', 'Admin'). */
function requireRole(...roles) {
  // The middleware itself.
  return (req, _res, next) => {
    // Must run after authenticate.
    if (!req.user) return next(AppError.unauthorized());
    // Wrong role → 403.
    if (!roles.includes(req.user.role)) return next(AppError.forbidden());
    // Allowed.
    return next();
  };
}

// signToken(user): create a signed JWT for a user row.
function signToken(user) {
  // Payload: role and email; signed with the secret.
  return jwt.sign({ role: user.role, email: user.email }, env.jwtSecret, {
    // Standard "subject" claim = user id.
    subject: String(user.user_id),
    // e.g. '1h'.
    expiresIn: env.jwtExpiresIn,
  });
}

// Exported helpers.
module.exports = { authenticate, requireRole, signToken };
