// FILE: pages/Login.jsx — the sign-in page (/login): email + password, or "Continue with Google".
// Design patterns:
//   - Container/Presentational split: this page holds the behaviour; NoticeBoard, Field and FormAlert render it.
//   - Custom Hook: useSubmit (components/NoticeBoard.jsx) runs login() and manages busy/error state.
//   - Redirect-after-login: remembers the page the visitor wanted (state.from, set by ProtectedRoute) and returns there.
// Connected to: App.jsx (route "login"), lib/auth.jsx (user, login, signInWithGoogle → lib/AuthService.js → Supabase Auth),
//   components/ProtectedRoute.jsx (sends signed-out visitors here with state.from).

// useState for the Google button's own busy/error state.
import { useState } from 'react';
// Link = in-app links; Navigate = redirect; useLocation = read state.from.
import { Link, Navigate, useLocation } from 'react-router';
// Shared form pieces.
import { Field, FormAlert, NoticeBoard, useSubmit } from '../components/NoticeBoard.jsx';
// Auth context.
import { useAuth } from '../lib/auth.jsx';

// Login page component.
export default function Login() {
  // user = already signed in?; login = email/password; signInWithGoogle = OAuth.
  const { user, login, signInWithGoogle } = useAuth();
  // Where to go after signing in: the page ProtectedRoute remembered, or the dashboard.
  const from = useLocation().state?.from ?? '/dashboard';
  // s = { busy, error, fields, done }; submit = form handler that calls login(formValues).
  const [s, submit] = useSubmit(login);
  // True while redirecting to Google.
  const [googleBusy, setGoogleBusy] = useState(false);
  // Error message if Google sign-in could not start.
  const [googleError, setGoogleError] = useState('');

  // Already signed in (or just signed in) → go to the destination. replace: keep /login out of history.
  if (user) return <Navigate to={from} replace />;

  // Google button handler.
  async function handleGoogleLogin() {
    // Disable both buttons.
    setGoogleBusy(true);
    // Clear any old error.
    setGoogleError('');
    // Try to start the OAuth redirect.
    try {
      // Only same-site paths are allowed (AuthService checks this again).
      await signInWithGoogle(from.startsWith('/') ? from : '/dashboard');
    // If it fails, the browser stays on this page.
    } catch (err) {
      // Show why.
      setGoogleError(err?.message || 'Could not start Google sign-in.');
      // Re-enable the buttons.
      setGoogleBusy(false);
    }
  }

  // Page markup.
  return (
    // Fragment: <title> plus the board.
    <>
      {/* React 19 moves <title> into the document head (sets the browser tab text). */}
      <title>Sign in — Bookopedia</title>
      {/* The board frame with title, intro and footer links. */}
      <NoticeBoard
        // Heading.
        title="Sign in"
        // Intro text.
        lede="You can browse without an account. Sign in to keep a cart and place orders."
        // Links below the form.
        footer={
          <>
            <Link className="link-paint" to="/forgot-password">Forgot your password?</Link>
            <p>New here? <Link className="link-paint" to="/register" state={{ from }}>Create an account</Link></p>
          </>
        }
      >
        {/* noValidate: our own validation shows friendlier messages than the browser's pop-ups. */}
        <form className="board__form" onSubmit={submit} noValidate>
          {/* Top error: from the form submission or the Google attempt. */}
          {(s.error || googleError) && <FormAlert>{s.error || googleError}</FormAlert>}
          {/* Email input; s.fields.email shows a message such as "Enter a valid email address". */}
          <Field name="email" type="email" label="Email" autoComplete="email" required error={s.fields.email} />
          {/* Password input; autoComplete lets password managers fill it. */}
          <Field name="password" type="password" label="Password" autoComplete="current-password" required error={s.fields.password} />
          {/* Submit button, disabled while a request is in flight. */}
          <button className="btn btn--red" type="submit" disabled={s.busy || googleBusy}>
            {/* The label changes while signing in. */}
            {s.busy ? 'Signing in…' : 'Sign in'}
          </button>
          {/* Google button: type="button" so it doesn't submit the form. */}
          <button
            className="btn"
            type="button"
            disabled={s.busy || googleBusy}
            onClick={handleGoogleLogin}
          >
            {/* The label changes while redirecting. */}
            {googleBusy ? 'Redirecting to Google…' : 'Continue with Google'}
          </button>
        </form>
      </NoticeBoard>
    </>
  );
}