const pool = require('../db/pool');

module.exports = {
  // Expiry is computed by MySQL so app and database clocks/time zones cannot disagree.
  async create(userId, tokenHash, ttlMinutes) {
    await pool.execute(
      'INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? MINUTE))',
      [userId, tokenHash, ttlMinutes]
    );
  },

  async findUsable(tokenHash, conn = pool) {
    const [rows] = await conn.execute(
      'SELECT reset_id, user_id FROM password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > NOW() FOR UPDATE',
      [tokenHash]
    );
    return rows[0] || null;
  },

  /** Burns every open token for the user, not just the one used. */
  async markAllUsed(userId, conn = pool) {
    await conn.execute('UPDATE password_resets SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL', [userId]);
  },
};
