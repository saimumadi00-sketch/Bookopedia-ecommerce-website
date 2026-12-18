// FILE: server/src/repositories/userRepository.js — data access for the users table (legacy MySQL API).
// Design patterns: Repository; parameterised queries (`?`) everywhere to prevent SQL injection; a public column list so
//   password hashes are never returned except where login needs them (findByEmail).
// Connected to: services/authService.js, src/db/migrations/001_initial_schema.sql (users table).
// Shared MySQL pool.
const pool = require('../db/pool');

// Columns safe to return to clients (no password_hash).
const PUBLIC_COLUMNS = 'user_id, name, email, role, phone, address, created_at';

// Repository methods.
module.exports = {
  // findByEmail: the full row including password_hash (needed to check a login), or null.
  async findByEmail(email) {
    const [rows] = await pool.execute('SELECT * FROM users WHERE email = ?', [email]);
    return rows[0] || null;
  },

  // findById: public columns only, or null.
  async findById(id) {
    const [rows] = await pool.execute(`SELECT ${PUBLIC_COLUMNS} FROM users WHERE user_id = ?`, [id]);
    return rows[0] || null;
  },

  // create: insert a new Customer and return its public record.
  async create({ name, email, passwordHash, phone = null, address = null }) {
    const [result] = await pool.execute(
      `INSERT INTO users (name, email, password_hash, role, phone, address)
       VALUES (?, ?, ?, 'Customer', ?, ?)`,
      [name, email, passwordHash, phone, address]
    );
    return this.findById(result.insertId);
  },

  // updateProfile: change only the fields given (COALESCE keeps the old value when null is passed).
  async updateProfile(id, { name, phone, address }) {
    await pool.execute(
      `UPDATE users SET name = COALESCE(?, name), phone = COALESCE(?, phone), address = COALESCE(?, address)
       WHERE user_id = ?`,
      [name ?? null, phone ?? null, address ?? null, id]
    );
    return this.findById(id);
  },

  // updatePassword: store a new bcrypt hash (conn lets it join the reset transaction).
  async updatePassword(id, passwordHash, conn = pool) {
    await conn.execute('UPDATE users SET password_hash = ? WHERE user_id = ?', [passwordHash, id]);
  },

  // listCustomers: one page of customers (newest first) plus the total count.
  async listCustomers({ limit, offset }) {
    const [rows] = await pool.query(
      `SELECT ${PUBLIC_COLUMNS} FROM users WHERE role = 'Customer' ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [limit, offset]
    );
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM users WHERE role = 'Customer'`);
    return { rows, total };
  },
};
