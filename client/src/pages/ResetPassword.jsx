// FILE: pages/ResetPassword.jsx — page opened by the reset email link (/reset-password): choose a new password.
// Design pattern: small State-based view selection — one of four screens: checking / done / link invalid / form.
// Connected to: App.jsx (route), lib/auth.jsx (user, ready, setNewPassword → AuthService.setNewPassword → supabase.auth.updateUser).
//   How it works: Supabase's email link contains a one-time token; the Supabase SDK reads it from the URL and signs the
//   visitor in, so `user` becomes set and the form can update the password.

// Links in the footer.
import { Link } from 'react-router';
// Shared form pieces.
import { Field, FormAlert, NoticeBoard, useSubmit } from '../components/NoticeBoard.jsx';
// Action and auth state.
import { setNewPassword, useAuth } from '../lib/auth.jsx';

// The emailed link signs the visitor in (Supabase reads the token from the URL), then this page sets the new password.
// ResetPassword page component.
export default function ResetPassword() {
  // ready = the session check has finished.
  const { user, ready } = useAuth();
  // submit calls setNewPassword({ password, confirm }).
  const [s, submit] = useSubmit(setNewPassword);
  // If the link was expired or invalid, Supabase puts error_description in the URL hash (#error_description=...).
  const linkError = new URLSearchParams(window.location.hash.slice(1)).get('error_description');

  // The JSX to show inside the board, chosen below.
  let content;
  // 1) Still checking the link.
  if (!ready) {
    // Waiting message.
    content = <p className="board__lede">Checking your reset link…</p>;
  // 2) Password saved.
  } else if (s.done) {
    // "Password updated. You are signed in."
    content = <FormAlert tone="ok">{s.done.message}</FormAlert>;
  // 3) Not signed in → the link did not work.
  } else if (!user) {
    // Error message, including Supabase's reason if available.
    content = (
      <FormAlert>
        {linkError ? `${linkError}. ` : ''}This reset link is invalid or has expired. Request a new one below.
      </FormAlert>
    );
  // 4) Signed in through the link → show the form.
  } else {
    // The new-password form.
    content = (
      <form className="board__form" onSubmit={submit} noValidate>
        {/* Top error. */}
        {s.error && <FormAlert>{s.error}</FormAlert>}
        {/* Shows which account is being changed. */}
        <p className="board__lede">Choosing a new password for <strong>{user.email}</strong>.</p>
        {/* New password with the rules as a hint. */}
        <Field
          name="password"
          type="password"
          label="New password"
          hint="At least 8 characters, with a letter and a number."
          autoComplete="new-password"
          required
          error={s.fields.password}
        />
        {/* Confirmation (must match; checked in AuthService). */}
        <Field name="confirm" type="password" label="Type it again" autoComplete="new-password" required error={s.fields.confirm} />
        {/* Submit. */}
        <button className="btn btn--red" type="submit" disabled={s.busy}>{s.busy ? 'Saving…' : 'Save new password'}</button>
      </form>
    );
  }

  // Page markup.
  return (
    // Fragment.
    <>
      {/* Tab title. */}
      <title>Choose a new password — Bookopedia</title>
      {/* Board frame; the footer depends on whether the password was saved. */}
      <NoticeBoard
        // Heading.
        title="Choose a new password"
        // Done → go shopping; otherwise → request a fresh link.
        footer={s.done ? <Link className="btn btn--red" to="/books">Browse books</Link> : <Link className="link-paint" to="/forgot-password">Request a new link</Link>}
      >
        {/* The screen chosen above. */}
        {content}
      </NoticeBoard>
    </>
  );
}
