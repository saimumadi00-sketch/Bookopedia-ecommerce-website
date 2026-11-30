const { Router } = require('express');
const { query, param } = require('express-validator');
const { validate } = require('../middleware/validate');
const asyncHandler = require('../utils/asyncHandler');
const catalogue = require('../controllers/catalogueController');

const router = Router();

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

router.get(
  '/books/:isbn',
  param('isbn').matches(/^[\d-]{10,17}X?$/i).withMessage('ISBN must be 10 or 13 digits'),
  validate,
  asyncHandler(catalogue.show)
);

router.get('/categories', asyncHandler(catalogue.categories));

module.exports = router;
