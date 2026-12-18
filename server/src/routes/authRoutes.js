// FILE: server/src/routes/authRoutes.js — URL map for the account endpoints (/api/auth/*).
// Design patterns: Router; middleware chain per route = rate limit → validation rules → validate → controller;
//   reusable validation chains (email, newPassword) shared by several routes.
// Connected to: app.js (mounted at /api/auth), controllers/authController.js, middleware/*, utils/asyncHandler.js.
// Express router factory.
const { Router } = require('express');
// Validator for body fields.
const { body } = require('express-validator');
// Turns validation errors into 400.
const { validate } = require('../middleware/validate');
// JWT check for /me.
const { authenticate } = require('../middleware/auth');
// Brute-force limits.
const { loginLimiter, registerLimiter, recoveryLimiter } = require('../middleware/rateLimits');
// Forwards async errors.
const asyncHandler = require('../utils/asyncHandler');
// Handlers.
const auth = require('../controllers/authController');

// A new router.
const router = Router();

// Shared rule: a valid email of at most 150 characters.
const email = body('email').isString().trim().isEmail().withMessage('Enter a valid email address').isLength({ max: 150 });
// bcrypt only reads the first 72 bytes, so longer passwords are refused rather than silently cut.
const newPassword = body('password')
  .isString()
  .isLength({ min: 8, max: 72 })
  .withMessage('Password must be 8 to 72 characters')
  .matches(/[A-Za-z]/)
  .withMessage('Password must include a letter')
  .matches(/\d/)
  .withMessage('Password must include a number');

// POST /api/auth/register — limit, then check name, email and password, then create the account.
router.post(
  '/register',
  registerLimiter,
  body('name').isString().trim().isLength({ min: 1, max: 100 }).withMessage('Enter your name'),
  email,
  newPassword,
  validate,
  asyncHandler(auth.register)
);

// POST /api/auth/login — limit, then check email and a non-empty password, then sign in.
router.post(
  '/login',
  loginLimiter,
  email,
  body('password').isString().notEmpty().withMessage('Enter your password'),
  validate,
  asyncHandler(auth.login)
);

// GET /api/auth/me — requires a valid token.
router.get('/me', authenticate, asyncHandler(auth.me));

// POST /api/auth/forgot-password — limit, check the email, send a reset link.
router.post('/forgot-password', recoveryLimiter, email, validate, asyncHandler(auth.forgotPassword));

// POST /api/auth/reset-password — the token must be 64 hex characters (32 random bytes); then the password rules apply.
router.post(
  '/reset-password',
  recoveryLimiter,
  body('token').isHexadecimal().isLength({ min: 64, max: 64 }).withMessage('This reset link is invalid'),
  newPassword,
  validate,
  asyncHandler(auth.resetPassword)
);

// Mounted by app.js.
module.exports = router;
