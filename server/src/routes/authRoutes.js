const { Router } = require('express');
const { body } = require('express-validator');
const { validate } = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { loginLimiter, registerLimiter, recoveryLimiter } = require('../middleware/rateLimits');
const asyncHandler = require('../utils/asyncHandler');
const auth = require('../controllers/authController');

const router = Router();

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

router.post(
  '/register',
  registerLimiter,
  body('name').isString().trim().isLength({ min: 1, max: 100 }).withMessage('Enter your name'),
  email,
  newPassword,
  validate,
  asyncHandler(auth.register)
);

router.post(
  '/login',
  loginLimiter,
  email,
  body('password').isString().notEmpty().withMessage('Enter your password'),
  validate,
  asyncHandler(auth.login)
);

router.get('/me', authenticate, asyncHandler(auth.me));

router.post('/forgot-password', recoveryLimiter, email, validate, asyncHandler(auth.forgotPassword));

router.post(
  '/reset-password',
  recoveryLimiter,
  body('token').isHexadecimal().isLength({ min: 64, max: 64 }).withMessage('This reset link is invalid'),
  newPassword,
  validate,
  asyncHandler(auth.resetPassword)
);

module.exports = router;
