// FILE: server/src/utils/AppError.js — the server's error type: an Error that carries an HTTP status code.
// Design patterns: Custom Exception + Static Factory Methods (AppError.notFound(), .unauthorized(), …) for readable throws.
// Connected to: services/authService.js, controllers/*, middleware/auth.js and validate.js (throw it),
//   middleware/errorHandler.js (turns it into a JSON response).
/** Error with an HTTP status, thrown by services and turned into JSON by errorHandler. */
class AppError extends Error {
  // status: HTTP code; message: text for the client; details: optional list (e.g. field validation errors).
  constructor(status, message, details) {
    // Sets this.message.
    super(message);
    // HTTP status code.
    this.status = status;
    // Extra information.
    this.details = details;
  }

  // 400 Bad Request (invalid input).
  static badRequest(msg, details) { return new AppError(400, msg, details); }
  // 401 Unauthorized (not signed in or bad credentials).
  static unauthorized(msg = 'Authentication required') { return new AppError(401, msg); }
  // 403 Forbidden (signed in but not allowed).
  static forbidden(msg = 'You do not have permission to do this') { return new AppError(403, msg); }
  // 404 Not Found.
  static notFound(msg = 'Not found') { return new AppError(404, msg); }
  // 409 Conflict (e.g. email already registered).
  static conflict(msg) { return new AppError(409, msg); }
}

// Exported class.
module.exports = AppError;
