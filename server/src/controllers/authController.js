// FILE: server/src/controllers/authController.js — HTTP handlers for the /api/auth routes.
// Design pattern: Controller (MVC) — thin: reads the request, calls the service, sends the response. No business rules here.
// Connected to: routes/authRoutes.js (maps URLs here), services/authService.js (the logic).

// The auth service layer.
const auth = require('../services/authService');

// One handler per endpoint.
module.exports = {
  // POST /api/auth/register → 201 Created with { token, user }.
  async register(req, res) {
    // Delegate to the service.
    res.status(201).json(await auth.register(req.body));
  },

  // POST /api/auth/login → { token, user }.
  async login(req, res) {
    // Delegate to the service.
    res.json(await auth.login(req.body));
  },

  // GET /api/auth/me → the signed-in user (req.user was set by the authenticate middleware).
  async me(req, res) {
    // Look up the user.
    res.json({ user: await auth.me(req.user.id) });
  },

  // POST /api/auth/forgot-password → always the same message (does not reveal whether the email exists).
  async forgotPassword(req, res) {
    // Create and email a reset link if the account exists.
    await auth.forgotPassword(req.body.email);
    // Neutral response.
    res.json({ message: 'If an account uses that email, a reset link is on its way.' });
  },

  // POST /api/auth/reset-password → set a new password using the emailed token.
  async resetPassword(req, res) {
    // Validate the token and save the new password.
    await auth.resetPassword(req.body.token, req.body.password);
    // Success message.
    res.json({ message: 'Password updated. You can sign in now.' });
  },
};
