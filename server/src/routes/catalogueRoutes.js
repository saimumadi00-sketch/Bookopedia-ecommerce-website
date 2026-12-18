// FILE: server/src/routes/catalogueRoutes.js — URL map for the public catalogue endpoints.
// Design patterns: Router (Front Controller per area) + declarative validation chains (express-validator) as middleware.
// Connected to: app.js (mounted at /api), controllers/catalogueController.js, middleware/validate.js, utils/asyncHandler.js.
// Express router factory.
const { Router } = require('express');
// Validators for query strings and URL parameters.
const { query, param } = require('express-validator');
// Turns validation errors into a 400 response.
const { validate } = require('../middleware/validate');
// Forwards async errors.
const asyncHandler = require('../utils/asyncHandler');
// The handlers.
const catalogue = require('../controllers/catalogueController');

// A new router.
const router = Router();

// GET /api/books — validate each optional query parameter, then list books.
router.get(
  '/books',
  query('q').optional().isString().trim().isLength({ max: 100 }),
  query('genre').optional().isSlug(),
  query('sort').optional().isIn(['title', 'price-asc', 'price-desc', 'newest']),
  query('page').optional().isInt({ min: 1, max: 10000 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  validate,
  asyncHandler(catalogue.list)
);

// GET /api/books/:isbn — the ISBN must be 10–17 digits/dashes, optionally ending in X.
router.get(
  '/books/:isbn',
  param('isbn').matches(/^[\d-]{10,17}X?$/i).withMessage('ISBN must be 10 or 13 digits'),
  validate,
  asyncHandler(catalogue.show)
);

// GET /api/categories — no input to validate.
router.get('/categories', asyncHandler(catalogue.categories));

// Mounted by app.js.
module.exports = router;
