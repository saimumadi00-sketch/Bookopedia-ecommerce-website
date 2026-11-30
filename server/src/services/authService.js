const crypto = require('crypto');
const bcrypt = require('bcrypt');
const env = require('../config/env');
const pool = require('../db/pool');
const users = require('../repositories/userRepository');
const resets = require('../repositories/passwordResetRepository');
const { signToken } = require('../middleware/auth');
const { sendMail } = require('./mailer');
const AppError = require('../utils/AppError');

// Compared against when the email is unknown, so a miss costs the same time as a wrong password.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', env.bcryptRounds);

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const publicUser = ({ user_id, name, email, role, phone, address }) => ({ id: user_id, name, email, role, phone, address });
const session = (user) => ({ token: signToken(user), user: publicUser(user) });

module.exports = {
  async register({ name, email, password }) {
    const normalized = email.toLowerCase();
    if (await users.findByEmail(normalized)) throw AppError.conflict('An account with this email already exists');
    const passwordHash = await bcrypt.hash(password, env.bcryptRounds);
    return session(await users.create({ name, email: normalized, passwordHash }));
  },

  async login({ email, password }) {
    const user = await users.findByEmail(email.toLowerCase());
    const ok = await bcrypt.compare(password, user?.password_hash ?? DUMMY_HASH);
    if (!user || !ok) throw AppError.unauthorized('Email or password is incorrect');
    return session(user);
  },

  async me(userId) {
    const user = await users.findById(userId);
    if (!user) throw AppError.unauthorized();
    return publicUser(user);
  },

  /** Always resolves the same way, so the response never reveals whether an email is registered. */
  async forgotPassword(email) {
    const user = await users.findByEmail(email.toLowerCase());
    if (!user) return;
    const token = crypto.randomBytes(32).toString('hex');
    await resets.create(user.user_id, sha256(token), env.resetTtlMinutes);
    const link = `${env.frontendUrl}/reset-password?token=${token}`;
    await sendMail({
      to: user.email,
      subject: 'Reset your Bookopedia password',
      text: `Hello ${user.name},\n\nUse this link to choose a new password. It works once and expires in ${env.resetTtlMinutes} minutes:\n\n${link}\n\nIf you did not ask for this, ignore this email; your password stays the same.\n\nBookopedia`,
    });
  },

  async resetPassword(token, password) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const reset = await resets.findUsable(sha256(token), conn);
      if (!reset) throw AppError.badRequest('This reset link is invalid or has expired. Request a new one.');
      await users.updatePassword(reset.user_id, await bcrypt.hash(password, env.bcryptRounds), conn);
      await resets.markAllUsed(reset.user_id, conn);
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },
};
