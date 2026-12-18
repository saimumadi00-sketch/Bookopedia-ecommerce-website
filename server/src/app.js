// FILE: server/src/app.js — builds the Express application (the earlier Phase 1 REST API; the live site no longer uses it).
// Design patterns:
//   - Middleware pipeline (Chain of Responsibility): each app.use() handler processes the request, then passes it on.
//   - Layered architecture (MVC-style): routes → controllers → services → repositories → MySQL pool.
//   - Separation of app and server: app.js only builds the app; server.js starts listening. Tests import app.js directly.
// Connected to: server.js (starts it), server/tests/*.test.js (supertest), routes/authRoutes.js, routes/catalogueRoutes.js.

// The web framework.
const express = require('express');
// Sets security-related HTTP headers.
const helmet = require('helmet');
// Allows the React dev site (another origin) to call this API.
const cors = require('cors');
// Logs each request.
const morgan = require('morgan');
// Configuration from environment variables.
const env = require('./config/env');
// Strips HTML/scripts from request bodies (XSS protection).
const { sanitizeBody } = require('./middleware/validate');
// 404 handler and central error handler.
const { notFound, errorHandler } = require('./middleware/errorHandler');

// Create the application.
const app = express();

// Security headers (Content-Security-Policy, X-Frame-Options, …).
app.use(helmet());
// Only the configured front-end origin may call the API from a browser.
app.use(cors({ origin: env.frontendUrl }));
// Parse JSON bodies, rejecting bodies over 100 KB.
app.use(express.json({ limit: '100kb' }));
// Clean every string in the body.
app.use(sanitizeBody);
// Request logging (detailed in production, short in development, off in tests).
if (!env.isTest) app.use(morgan(env.nodeEnv === 'production' ? 'combined' : 'dev'));

// Health check endpoint.
app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
// /api/auth/* → register, login, me, forgot/reset password.
app.use('/api/auth', require('./routes/authRoutes'));
// /api/books, /api/categories → catalogue.
app.use('/api', require('./routes/catalogueRoutes'));

// Anything not matched above → 404 JSON.
app.use(notFound);
// Errors thrown anywhere → a consistent JSON error response.
app.use(errorHandler);

// Exported for server.js and the tests.
module.exports = app;
