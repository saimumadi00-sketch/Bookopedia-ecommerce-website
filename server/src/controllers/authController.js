const auth = require('../services/authService');

module.exports = {
  async register(req, res) {
    res.status(201).json(await auth.register(req.body));
  },

  async login(req, res) {
    res.json(await auth.login(req.body));
  },

  async me(req, res) {
    res.json({ user: await auth.me(req.user.id) });
  },

  async forgotPassword(req, res) {
    await auth.forgotPassword(req.body.email);
    res.json({ message: 'If an account uses that email, a reset link is on its way.' });
  },

  async resetPassword(req, res) {
    await auth.resetPassword(req.body.token, req.body.password);
    res.json({ message: 'Password updated. You can sign in now.' });
  },
};
