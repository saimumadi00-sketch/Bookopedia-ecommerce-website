// FILE: server/src/services/authService.js — account business logic for the legacy API: register, login, me,
//   forgot password, reset password.
// Design patterns:
//   - Service layer: business rules live here, between the controllers (HTTP) and the repositories (SQL).
//   - Timing-attack defence: login always runs bcrypt (against DUMMY_HASH for unknown emails), so response time
//     does not reveal which emails are registered.
//   - Unit of Work / transaction: resetPassword checks the token, saves the password and burns the tokens atomically.
//   - Hashed one-time tokens: only the SHA-256 of a random 32-byte token is stored.
// Connected to: controllers/authController.js, repositories/userRepository.js and passwordResetRepository.js,
//   middleware/auth.js (signToken), services/mailer.js.
// Random tokens and SHA-256.
const crypto = require('crypto');
// Password hashing.
const bcrypt = require('bcrypt');
// bcrypt cost, reset TTL, front-end URL.
const env = require('../config/env');
// For the reset transaction.
const pool = require('../db/pool');
// User data access.
const users = require('../repositories/userRepository');
// Reset token data access.
const resets = require('../repositories/passwordResetRepository');
// Creates login tokens.
const { signToken } = require('../middleware/auth');
// Sends the reset email.
const { sendMail } = require('./mailer');
// HTTP error helper.
const AppError = require('../utils/AppError');

// Compared against when the email is unknown, so a miss costs the same time as a wrong password.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', env.bcryptRounds);

// sha256(text): hex digest (how reset tokens are stored).
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
// publicUser(row): the user fields safe to send to a client (no password hash).
const publicUser = ({ user_id, name, email, role, phone, address }) => ({ id: user_id, name, email, role, phone, address });
// session(user): login response = a signed token plus the public user.
const session = (user) => ({ token: signToken(user), user: publicUser(user) });

// Service methods.
module.exports = {
  // register: create a Customer account and sign them in.
  async register({ name, email, password }) {
    // Emails are compared in lower case.
    const normalized = email.toLowerCase();
    // Email already taken → 409.
    if (await users.findByEmail(normalized)) throw AppError.conflict('An account with this email already exists');
    // Hash the password with bcrypt.
    const passwordHash = await bcrypt.hash(password, env.bcryptRounds);
    // Insert, then return { token, user }.
    return session(await users.create({ name, email: normalized, passwordHash }));
  },

  // login: check email and password.
  async login({ email, password }) {
    // Look up the account.
    const user = await users.findByEmail(email.toLowerCase());
    // Always run bcrypt (against a dummy hash if the user doesn't exist) so timing reveals nothing.
    const ok = await bcrypt.compare(password, user?.password_hash ?? DUMMY_HASH);
    // Same message for an unknown email and a wrong password.
    if (!user || !ok) throw AppError.unauthorized('Email or password is incorrect');
    // { token, user }.
    return session(user);
  },

  // me: the current user's public profile.
  async me(userId) {
    // Look up by id.
    const user = await users.findById(userId);
    // Deleted meanwhile → 401.
    if (!user) throw AppError.unauthorized();
    // Public fields.
    return publicUser(user);
  },

  /** Always resolves the same way, so the response never reveals whether an email is registered. */
  async forgotPassword(email) {
    // Look up the account.
    const user = await users.findByEmail(email.toLowerCase());
    // Unknown email → silently do nothing.
    if (!user) return;
    // 32 random bytes → 64 hex characters.
    const token = crypto.randomBytes(32).toString('hex');
    // Store only the hash, with an expiry.
    await resets.create(user.user_id, sha256(token), env.resetTtlMinutes);
    // The raw token goes only into the emailed link.
    const link = `${env.frontendUrl}/reset-password?token=${token}`;
    // Send the email.
    await sendMail({
      to: user.email,
      subject: 'Reset your Bookopedia password',
      text: `Hello ${user.name},\n\nUse this link to choose a new password. It works once and expires in ${env.resetTtlMinutes} minutes:\n\n${link}\n\nIf you did not ask for this, ignore this email; your password stays the same.\n\nBookopedia`,
    });
  },

  // resetPassword: use a reset token to set a new password (all-or-nothing transaction).
  async resetPassword(token, password) {
    // One dedicated connection for the transaction.
    const conn = await pool.getConnection();
    // Commit on success, roll back on any error.
    try {
      // BEGIN.
      await conn.beginTransaction();
      // Find and lock an unused, unexpired token by its hash.
      const reset = await resets.findUsable(sha256(token), conn);
      // Invalid or expired → 400.
      if (!reset) throw AppError.badRequest('This reset link is invalid or has expired. Request a new one.');
      // Save the new password hash.
      await users.updatePassword(reset.user_id, await bcrypt.hash(password, env.bcryptRounds), conn);
      // Burn every open token for this user.
      await resets.markAllUsed(reset.user_id, conn);
      // COMMIT.
      await conn.commit();
    // Something failed.
    } catch (err) {
      // Undo everything.
      await conn.rollback();
      // Let errorHandler respond.
      throw err;
    // Always return the connection to the pool.
    } finally {
      conn.release();
    }
  },
};
