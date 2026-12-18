// FILE: pages/Register.jsx — the create-account page (/register): name, email, password, or Google.
// Design patterns:
//   - Container/Presentational split, Custom Hook (useSubmit) — same structure as Login.jsx, so both forms behave alike.
// Connected to: App.jsx (route "register"), lib/auth.jsx (register → AuthService.register → supabase.auth.signUp).
//   In the database, a trigger on auth.users creates the matching public.profiles row with role 'customer'.

// Google button state.
import { useState } from 'react';
// Router helpers.
import { Link, Navigate, useLocation } from 'react-router';
// Shared form pieces.
import { Field, FormAlert, NoticeBoard, useSubmit } from '../components/NoticeBoard.jsx';
// Auth context.
import { useAuth } from '../lib/auth.jsx';

// Register page component.
export default function Register() {
  // Current user, the register action and Google OAuth.
  const { user, register, signInWithGoogle } = useAuth();
  // Page to return to after creating the account.
  const from = useLocation().state?.from ?? '/dashboard';
  // Form state; submit calls register({ name, email, password }).
  const [s, submit] = useSubmit(register);
  // Google redirect in progress.
  const [googleBusy, setGoogleBusy] = useState(false);
  // Google start failure message.
  const [googleError, setGoogleError] = useState('');

  // Signed in (e.g. sign-up returned a session immediately) → go on.
  if (user) return <Navigate to={from} replace />;

  // Google button handler (Google creates the account on first sign-in).
  async function handleGoogleRegister() {
    // Disable the buttons.
    setGoogleBusy(true);
    // Clear the old error.
    setGoogleError('');
    // Start OAuth.
    try {
      // Same-site paths only.
      await signInWithGoogle(from.startsWith('/') ? from : '/dashboard');
    // Could not start.
    } catch (err) {
      // Show the reason.
      setGoogleError(err?.message || 'Could not start Google sign-in.');
      // Re-enable.
      setGoogleBusy(false);
    }
  }

  // Page markup.
  return (
    // Fragment.
    <>
      {/* Browser tab title. */}
      <title>Create an account — Bookopedia</title>
      {/* Board frame. */}
      <NoticeBoard
        // Heading.
        title="Create an account"
        // Why an account helps.
        lede="An account keeps your cart, your delivery address and every order with its receipt."
        // Link to sign in instead, keeping the destination.
        footer={<p>Already have one? <Link className="link-paint" to="/login" state={{ from }}>Sign in</Link></p>}
      >
        {/* register() returns { confirm: true } when Supabase needs the email confirmed first. */}
        {s.done?.confirm ? (
          // Success message replaces the form.
          <FormAlert tone="ok">Almost done: we sent a confirmation link to your email. Open it, then sign in.</FormAlert>
        ) : (
          // The sign-up form.
          <form className="board__form" onSubmit={submit} noValidate>
            {/* Top error message. */}
            {(s.error || googleError) && <FormAlert>{s.error || googleError}</FormAlert>}
            {/* Name, limited to 100 characters (same as the database column). */}
            <Field name="name" label="Full name" autoComplete="name" required maxLength={100} error={s.fields.name} />
            {/* Email. */}
            <Field name="email" type="email" label="Email" autoComplete="email" required error={s.fields.email} />
            {/* Password with its rules shown as a hint (checked by AuthService.passwordProblem). */}
            <Field
              name="password"
              type="password"
              label="Password"
              hint="At least 8 characters, with a letter and a number."
              autoComplete="new-password"
              required
              minLength={8}
              maxLength={72}
              error={s.fields.password}
            />
            {/* Submit. */}
            <button className="btn btn--red" type="submit" disabled={s.busy || googleBusy}>
              {/* Busy label. */}
              {s.busy ? 'Creating account…' : 'Create account'}
            </button>
            {/* Google alternative. */}
            <button
              className="btn"
              type="button"
              disabled={s.busy || googleBusy}
              onClick={handleGoogleRegister}
            >
              {/* Busy label. */}
              {googleBusy ? 'Redirecting to Google…' : 'Continue with Google'}
            </button>
          </form>
        )}
      </NoticeBoard>
    </>
  );
}