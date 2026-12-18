// FILE: server/src/middleware/errorHandler.js — the last two middlewares: 404 for unknown routes, and one central
//   error handler that turns any error into a consistent JSON response.
// Design patterns: Centralised error handling (one place decides status codes and hides internal details);
//   Adapter (maps MySQL error codes to HTTP status codes).
// Connected to: app.js (registered last), utils/AppError.js (status and details).

// For the test flag.
const env = require('../config/env');

// notFound: no route matched → 404 JSON naming the method and URL.
function notFound(req, res) {
  // Send the 404.
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
}

// Express recognises error handlers by their 4 parameters, so _next must stay even though it is unused.
// eslint-disable-next-line no-unused-vars
function errorHandler(err, _req, res, _next) {
  // Invalid JSON body (from express.json()).
  if (err.type === 'entity.parse.failed') {
    // 400.
    return res.status(400).json({ error: 'Malformed JSON body' });
  }
  // MySQL unique key violation → 409 Conflict.
  if (err.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ error: 'A record with the same unique value already exists' });
  }
  // MySQL foreign key violation on delete → 409.
  if (err.code === 'ER_ROW_IS_REFERENCED_2' || err.code === 'ER_ROW_IS_REFERENCED') {
    return res.status(409).json({ error: 'This record is still in use and cannot be deleted' });
  }
  // AppError status, or 500 for unexpected errors.
  const status = err.status || 500;
  // Log server errors (not during tests).
  if (status >= 500 && !env.isTest) console.error(err);
  // Never reveal internal error messages to clients.
  const body = { error: status >= 500 ? 'Internal server error' : err.message };
  // Include field-level details if present.
  if (err.details) body.details = err.details;
  // Send it.
  return res.status(status).json(body);
}

// Exported handlers.
module.exports = { notFound, errorHandler };
