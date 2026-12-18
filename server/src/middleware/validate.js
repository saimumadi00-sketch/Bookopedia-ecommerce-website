// FILE: server/src/middleware/validate.js — input validation result handling and XSS sanitising of request bodies.
// Design patterns: Middleware; recursive data cleaning (walks nested objects and arrays).
// Connected to: routes/*.js (validate runs after the express-validator rules), app.js (sanitizeBody runs on every request).

// Collects the results of express-validator rules.
const { validationResult } = require('express-validator');
// HTML sanitiser.
const xss = require('xss');
// HTTP error helper.
const AppError = require('../utils/AppError');

/** Runs after express-validator chains; returns 400 with field messages. */
function validate(req, _res, next) {
  // Errors found by the rules.
  const result = validationResult(req);
  // No errors → continue.
  if (result.isEmpty()) return next();
  // [{ field, message }, …].
  const details = result.array().map((e) => ({ field: e.path, message: e.msg }));
  // 400 with the details.
  return next(AppError.badRequest('Validation failed', details));
}

/** Strips script/HTML from every string in the request body (NFR-07). Passwords are left untouched. */
// Field names never altered (sanitising could change a user's password).
const SKIP = new Set(['password', 'newPassword', 'currentPassword']);
// clean(value, key): sanitise strings; recurse into arrays and objects.
function clean(value, key) {
  // Strings: trim and remove all HTML tags (script contents removed entirely), unless the key is a password field.
  if (typeof value === 'string') return SKIP.has(key) ? value : xss(value.trim(), { whiteList: {}, stripIgnoreTag: true, stripIgnoreTagBody: ['script'] });
  // Arrays: clean each item.
  if (Array.isArray(value)) return value.map((v) => clean(v));
  // Objects: clean each property, passing its key.
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, clean(v, k)]));
  }
  // Numbers, booleans, null: unchanged.
  return value;
}
// sanitizeBody: middleware applying clean() to the whole body.
function sanitizeBody(req, _res, next) {
  // Only for object bodies.
  if (req.body && typeof req.body === 'object') req.body = clean(req.body);
  // Continue.
  next();
}

// Exported middlewares.
module.exports = { validate, sanitizeBody };
