// FILE: server/src/db/pool.js — the MySQL connection pool shared by every repository.
// Design patterns: Object Pool (reuses up to 10 connections instead of opening one per request) and
//   module-level Singleton (Node caches the module, so everyone shares one pool).
// Connected to: repositories/*.js, db/migrate.js, db/seed.js, tests.

// MySQL driver with promise support.
const mysql = require('mysql2/promise');
// Connection settings.
const env = require('../config/env');

// All queries go through this pool with parameter binding (NFR-01: no string-built SQL).
const pool = mysql.createPool({
  // host, port, user, password, database.
  ...env.db,
  // Queue requests when all connections are busy (instead of failing).
  waitForConnections: true,
  // At most 10 open connections.
  connectionLimit: 10,
  // Return DECIMAL columns as numbers.
  decimalNumbers: true,
  // Return dates as Date objects.
  dateStrings: false,
});

// The shared pool.
module.exports = pool;
