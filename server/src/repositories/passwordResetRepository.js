// FILE: server/src/repositories/passwordResetRepository.js — data access for the password_resets table.
// Design patterns: Repository (all SQL for one table in one module); tokens are stored only as SHA-256 hashes, so a database
//   leak does not reveal usable reset links; optional `conn` parameter lets callers run these inside a transaction.
// Connected to: services/authService.js (forgotPassword, resetPassword), src/db/migrations/002_password_resets.sql.
// Shared MySQL pool.
const pool = require('../db/pool');

// Repository methods.
module.exports = {
  // create(userId, tokenHash, ttlMinutes): store a new reset token that expires after ttlMinutes.
  // Expiry is computed by MySQL so app and database clocks/time zones cannot disagree.
  async create(userId, tokenHash, ttlMinutes) {
    await pool.execute(
      'INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? MINUTE))',
      [userId, tokenHash, ttlMinutes]
    );
  },

  // findUsable(tokenHash, conn): an unused, unexpired token row, locked FOR UPDATE so it can't be used twice at once.
  async findUsable(tokenHash, conn = pool) {
    const [rows] = await conn.execute(
      'SELECT reset_id, user_id FROM password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > NOW() FOR UPDATE',
      [tokenHash]
    );
    // The row or null.
    return rows[0] || null;
  },

  /** Burns every open token for the user, not just the one used. */
  // markAllUsed(userId, conn): after a successful reset, older links stop working too.
  async markAllUsed(userId, conn = pool) {
    await conn.execute('UPDATE password_resets SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL', [userId]);
  },
};
