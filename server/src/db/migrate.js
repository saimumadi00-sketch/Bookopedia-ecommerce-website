/* Simple ordered SQL migration runner.
 *   npm run db:migrate          -> apply pending migrations
 *   node src/db/migrate.js --fresh -> drop the database and re-apply everything
 */
// FILE: server/src/db/migrate.js — applies the legacy MySQL migrations (src/db/migrations/*.sql) in filename order,
//   once each, recording them in a schema_migrations table.
// Design patterns: Migration runner (versioned schema changes); idempotent (already-applied files are skipped);
//   runnable as a script or imported as a module (tests call it with { fresh: true }).
// Connected to: server/tests/globalSetup.js, npm run db:migrate, src/db/migrations/001_initial_schema.sql and 002_password_resets.sql.
// File system (read the .sql files).
const fs = require('fs');
// Build file paths.
const path = require('path');
// MySQL driver.
const mysql = require('mysql2/promise');
// Connection settings.
const env = require('../config/env');

// Folder holding the .sql migration files.
const MIGRATIONS_DIR = path.join(__dirname, 'migrations');

// migrate(): fresh = drop and rebuild the database; silent = no logging.
async function migrate({ fresh = false, silent = false } = {}) {
  // Logger or no-op.
  const log = silent ? () => {} : console.log;
  // Separate the database name from the server settings.
  const { database, ...server } = env.db;
  // Connect to the server (not a database yet); multipleStatements lets one .sql file hold many statements.
  const conn = await mysql.createConnection({ ...server, multipleStatements: true });
  // Always close the connection (finally below).
  try {
    // --fresh: delete the whole database first.
    if (fresh) {
      // Drop it if it exists.
      await conn.query(`DROP DATABASE IF EXISTS \`${database}\``);
      // Report.
      log(`Dropped database ${database}`);
    }
    // Create the database with full Unicode support (utf8mb4 handles Bangla and emoji).
    await conn.query(
      `CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    // Switch to it.
    await conn.query(`USE \`${database}\``);
    // Bookkeeping table: one row per applied migration file.
    await conn.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name VARCHAR(255) PRIMARY KEY,
      applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB`);

    // Which files have already run.
    const [rows] = await conn.query('SELECT name FROM schema_migrations');
    // Set of applied file names.
    const applied = new Set(rows.map((r) => r.name));
    // All .sql files, sorted by name (001_, 002_, …).
    const files = fs.readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort();

    // Apply each pending file in order.
    for (const file of files) {
      // Already applied → skip.
      if (applied.has(file)) continue;
      // Read the SQL.
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
      // Run it.
      await conn.query(sql);
      // Record it (parameter binding).
      await conn.query('INSERT INTO schema_migrations (name) VALUES (?)', [file]);
      // Report.
      log(`Applied ${file}`);
    }
    // Done.
    log('Migrations up to date.');
  // Close the connection even after an error.
  } finally {
    await conn.end();
  }
}

// Run directly (node src/db/migrate.js [--fresh]) → migrate; on failure print the error and exit with code 1.
if (require.main === module) {
  migrate({ fresh: process.argv.includes('--fresh') }).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

// Exported for tests.
module.exports = migrate;
