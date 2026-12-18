// FILE: lib/AuthService.js — all sign-in, sign-up, password and profile operations, in one class.
// Design patterns:
//   - Singleton: exactly one AuthService object exists (private static #instance, getInstance()); everyone shares it.
//   - Facade / Service layer: hides the Supabase Auth API behind simple methods (loginWithEmail, register, ...).
//   - Adapter: mapAuthError() converts Supabase Auth error codes into friendly ApiError messages.
//   - Guard clauses / validation: failIfInvalid() stops bad input before any network call.
// Connected to: lib/auth.jsx (AuthProvider delegates to it), pages/UserDashboard.jsx (updateProfile),
//   pages/ForgotPassword.jsx and pages/ResetPassword.jsx (via the re-exports in auth.jsx), lib/api.js (ApiError).
// Database / backend: Supabase Auth (auth.users) and the public.profiles table (role, full_name).

// The shared Supabase client.
import { supabase } from './supabase.js';
// The app's error type and the converter for unknown errors.
import { ApiError, toApiError } from './api.js';

// Basic email shape: something@something.something with no spaces.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// passwordProblem: returns the first broken rule as a message, or null if the password is acceptable.
export function passwordProblem(password = '') {
  // Length 8–72 (72 is bcrypt's limit, which Supabase Auth uses).
  if (password.length < 8 || password.length > 72) return 'Password must be 8 to 72 characters';
  // At least one letter.
  if (!/[A-Za-z]/.test(password)) return 'Password must include a letter';
  // At least one digit.
  if (!/\d/.test(password)) return 'Password must include a number';
  // All rules pass.
  return null;
}

// emailProblem: null if the trimmed email looks valid, otherwise a message.
export function emailProblem(email = '') {
  // Test the regular expression on the trimmed input.
  return EMAIL.test(email.trim()) ? null : 'Enter a valid email address';
}

// mapAuthError (Adapter): Supabase Auth error → ApiError with friendly text.
function mapAuthError(error) {
  // Lookup table from Supabase error codes to messages.
  const byCode = {
    // Wrong email or password.
    invalid_credentials: 'Email or password is incorrect',
    // Signed up but has not clicked the confirmation link yet.
    email_not_confirmed: 'Confirm your email first: open the link we sent you, then sign in.',
    // Supabase limits how many emails it sends per hour.
    over_email_send_rate_limit: 'Too many emails were sent just now. Please try again in an hour.',
    // Too many requests from this client.
    over_request_rate_limit: 'Too many attempts. Please wait a few minutes and try again.',
  };
  // A weak password is shown under the password field, not only at the top of the form.
  if (error?.code === 'weak_password') {
    // fields.password is read by the form to show the message under the input.
    return new ApiError(400, 'Please fix the fields marked below.', {
      // Supabase's own explanation of what is weak.
      password: error.message,
    });
  }
  // Known code → friendly message with Supabase's status (default 400).
  if (byCode[error?.code]) return new ApiError(error.status ?? 400, byCode[error.code]);
  // Unknown → the generic adapter in api.js.
  return toApiError(error);
}

// failIfInvalid: takes { field: messageOrNull }; throws one ApiError listing every field that has a message.
function failIfInvalid(fields) {
  // Keep only the fields that have a problem (non-null message).
  const present = Object.fromEntries(Object.entries(fields).filter(([, v]) => v));
  // Any problem → stop here, before calling Supabase.
  if (Object.keys(present).length) {
    // The form shows the top message plus each field's message.
    throw new ApiError(400, 'Please fix the fields marked below.', present);
  }
}

// AuthService class (Singleton).
class AuthService {
  // Private static slot holding the one instance (# = truly private in modern JavaScript).
  static #instance = null;

  // Constructor: if an instance already exists, return it instead of making a new one (enforces Singleton).
  constructor() {
    // Already created?
    if (AuthService.#instance) {
      // Returning an object from a constructor makes `new AuthService()` give back the existing instance.
      return AuthService.#instance;
    }
    // First creation: remember this instance.
    AuthService.#instance = this;
  }

  // getInstance: the standard Singleton accessor.
  static getInstance() {
    // Create on first use (lazy initialisation).
    if (!AuthService.#instance) {
      // Runs the constructor once.
      AuthService.#instance = new AuthService();
    }
    // Always the same object.
    return AuthService.#instance;
  }

  // loginWithEmail: validate, then sign in with Supabase Auth.
  async loginWithEmail({ email, password }) {
    // Client-side checks first (saves a network round-trip).
    failIfInvalid({
      // Email must look valid.
      email: emailProblem(email),
      // Password must not be empty.
      password: password ? null : 'Enter your password',
    });
    // Supabase checks the password and creates a session (stored in localStorage by the SDK).
    const { data, error } = await supabase.auth.signInWithPassword({
      // Trim accidental spaces.
      email: email.trim(),
      // Sent as typed.
      password,
    });
    // Convert failures into friendly errors.
    if (error) throw mapAuthError(error);
    // Session data; AuthProvider also hears about it through onAuthStateChange.
    return data;
  }

  // loginWithGoogle: OAuth redirect to Google; Google sends the user back to redirectPath.
  async loginWithGoogle(redirectPath = '/dashboard') {
    // Security: only allow same-site paths starting with '/', so the redirect cannot be abused (open-redirect protection).
    const safePath =
      // Must be a string that starts with '/'.
      typeof redirectPath === 'string' && redirectPath.startsWith('/')
        // OK → use it.
        ? redirectPath
        // Otherwise → the safe default.
        : '/dashboard';
    // Starts the OAuth flow; the browser leaves the site for Google's sign-in page.
    const { data, error } = await supabase.auth.signInWithOAuth({
      // The configured Google provider (Google Cloud project bookopedia-22742).
      provider: 'google',
      // Extra options for the flow.
      options: {
        // Full URL to return to after Google sign-in (current site + safe path).
        redirectTo: `${window.location.origin}${safePath}`,
      },
    });
    // e.g. provider not enabled.
    if (error) throw mapAuthError(error);
    // Contains the redirect URL.
    return data;
  }

  // register: validate, then create a Supabase Auth user.
  async register({ name, email, password }) {
    // Check all three fields at once so every problem is shown together.
    failIfInvalid({
      // Name required.
      name: name?.trim() ? null : 'Enter your name',
      // Email shape.
      email: emailProblem(email),
      // Password rules.
      password: passwordProblem(password),
    });
    // At most 100 characters (matches the profiles.full_name limit).
    const trimmedName = name.trim().slice(0, 100);
    // Creates auth.users; a database trigger then creates the matching public.profiles row with role 'customer'.
    const { data, error } = await supabase.auth.signUp({
      // Trimmed email.
      email: email.trim(),
      // Chosen password.
      password,
      // Extra sign-up options.
      options: {
        // Saved in auth.users.raw_user_meta_data.full_name.
        data: { full_name: trimmedName },
        // Where the "confirm your email" link sends the user.
        emailRedirectTo: window.location.origin,
      },
    });
    // Same answer for a taken email as for a new one, so sign-up can't be used to probe who has an account.
    if (error?.code === 'user_already_exists') return { confirm: true };
    // Other errors → friendly messages.
    if (error) throw mapAuthError(error);
    // A session means signed in now (email confirmation off); otherwise ask the user to check their email.
    return data.session ? undefined : { confirm: true };
  }

  // fetchUserRole: reads profiles.role for a user id.
  async fetchUserRole(userId) {
    // No id → no role.
    if (!userId) return null;
    // SELECT role FROM public.profiles WHERE id = userId (Row Level Security lets users read their own row).
    const { data, error } = await supabase
      // The profiles table (one row per user).
      .from('profiles')
      // Only the role column.
      .select('role')
      // This user's row.
      .eq('id', userId)
      // 0 or 1 row; no error if missing.
      .maybeSingle();

    // On error or no row → 'unknown' (ProtectedRoute then shows "couldn't verify your account role").
    return error || !data?.role ? 'unknown' : data.role;
  }

  // updateProfile: change the display name and/or password (used by UserDashboard).
  async updateProfile({ userId, fullName, password }) {
    // Clean the name.
    const trimmedName = fullName?.trim();
    // Only if a new name was given.
    if (trimmedName) {
      // Update the name in Supabase Auth metadata (what AuthProvider shows).
      const { error: authError } = await supabase.auth.updateUser({
        // Metadata update, capped at 100 characters.
        data: { full_name: trimmedName.slice(0, 100) },
      });
      // Stop on failure.
      if (authError) throw mapAuthError(authError);

      // Also update the profiles table (what the store snapshot, receipts and admin pages show).
      if (userId) {
        // UPDATE public.profiles SET full_name = ... WHERE id = userId.
        const { error: profileError } = await supabase
          // Profiles table.
          .from('profiles')
          // New name.
          .update({ full_name: trimmedName.slice(0, 100) })
          // This user only (Row Level Security also enforces this).
          .eq('id', userId);
        // Database errors through the generic adapter.
        if (profileError) throw toApiError(profileError);
      }
    }

    // Only if a new password was typed.
    if (password) {
      // Enforce the password rules.
      failIfInvalid({ password: passwordProblem(password) });
      // Change the password in Supabase Auth.
      const { error: passError } = await supabase.auth.updateUser({ password });
      // e.g. weak or reused password.
      if (passError) throw mapAuthError(passError);
      // A stolen session elsewhere must not survive a password change.
      // Signs out every other device; this one stays signed in.
      await supabase.auth.signOut({ scope: 'others' });
    }
  }

  // requestPasswordReset: email a reset link.
  async requestPasswordReset({ email }) {
    // Validate the email.
    failIfInvalid({ email: emailProblem(email) });
    // Supabase emails a magic link that opens /reset-password signed in.
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      // Where the link points.
      redirectTo: `${window.location.origin}/reset-password`,
    });
    // e.g. rate limit.
    if (error) throw mapAuthError(error);
    // Same message whether or not the account exists (does not reveal who has an account).
    return { message: 'If an account uses that email, a reset link is on its way.' };
  }

  // setNewPassword: used on /reset-password after the email link has signed the user in.
  async setNewPassword({ password, confirm }) {
    // Check the rules and that both boxes match.
    failIfInvalid({
      // Password rules.
      password: passwordProblem(password),
      // Both entries must be identical.
      confirm: password === confirm ? null : 'The two passwords do not match',
    });
    // Save the new password.
    const { error } = await supabase.auth.updateUser({ password });
    // Friendly error.
    if (error) throw mapAuthError(error);
    // Sign out other devices for safety.
    await supabase.auth.signOut({ scope: 'others' });
    // Shown by the ResetPassword page.
    return { message: 'Password updated. You are signed in.' };
  }

  // logout: end the session on this device.
  async logout() {
    // Clears the stored session; AuthProvider hears SIGNED_OUT.
    const { error } = await supabase.auth.signOut();
    // Rare (e.g. network); the caller shows it.
    if (error) throw mapAuthError(error);
  }
}



// The single shared instance, created when this module is first imported.
export const authService = AuthService.getInstance();

// Convenience functions so pages can call requestPasswordReset(...) without the service object.
export const requestPasswordReset = (input) => authService.requestPasswordReset(input);
// Same idea for saving a new password.
export const setNewPassword = (payload) => authService.setNewPassword(payload);

