// FILE: lib/api.js — one error type for the whole app, and a converter from Supabase errors into it.
// Design patterns:
//   - Custom Exception: ApiError extends the built-in Error with an HTTP-like status and per-field messages.
//   - Adapter: toApiError() converts many different error shapes (network failure, PostgREST, Supabase Auth)
//     into one ApiError shape, so the forms only need to understand one kind of error.
// Connected to: lib/AuthService.js (throws ApiError, uses toApiError), components/NoticeBoard.jsx (useSubmit reads
//   .message and .fields to show the form alert and the red messages under each field).

// ApiError: an Error that also carries `status` and `fields`.
export class ApiError extends Error {
  // status: 0 = network, 400 = bad input, 500 = server; message: text for the visitor; fields: { email: '...', password: '...' }.
  constructor(status, message, fields = {}) {
    // Sets this.message via the built-in Error constructor.
    super(message);
    // Stored so callers can tell input errors from server or network errors.
    this.status = status;
    // Per-field messages shown next to each form input.
    this.fields = fields;
  }
}

/** Turns a Supabase/PostgREST error into something a visitor can read. */
// toApiError: Adapter from "any error" to ApiError.
export function toApiError(error) {
  // Already converted → return it unchanged (safe to call twice).
  if (error instanceof ApiError) return error;
  // The browser could not reach the server (offline, DNS, CORS): show a connection message instead of "Failed to fetch".
  if (/fetch|network/i.test(error?.message ?? '')) {
    // Status 0 means "no response at all".
    return new ApiError(0, 'Cannot reach the store. Check your connection and try again.');
  }
  // PostgreSQL error 22023 (invalid_parameter_value): the database functions raise it with a readable message, so show it as is.
  if (error?.code === '22023') return new ApiError(400, error.message);
  // Anything else: keep its status and message if present, otherwise use a generic message.
  return new ApiError(error?.status ?? 500, error?.message || 'Something went wrong. Please try again.');
}
