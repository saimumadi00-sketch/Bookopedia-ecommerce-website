// FILE: server/src/utils/asyncHandler.js — wraps an async route handler so any thrown error goes to errorHandler.
// Design pattern: Decorator / Higher-order function (takes a handler, returns a safer handler).
// Connected to: routes/authRoutes.js and routes/catalogueRoutes.js (wrap every controller method).
// Lets async controllers throw; Express 5 already forwards rejections, this keeps intent explicit.
// fn = the async controller; the returned function runs it and forwards a rejected promise to next(err).
module.exports = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
