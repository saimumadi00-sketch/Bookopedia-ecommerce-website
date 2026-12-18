// FILE: pages/ForgotPassword.jsx — asks for an email and sends a password reset link (/forgot-password).
// Design pattern: Custom Hook (useSubmit) + presentational form pieces (NoticeBoard, Field, FormAlert).
// Connected to: App.jsx (route), lib/auth.jsx → AuthService.requestPasswordReset → supabase.auth.resetPasswordForEmail.
//   The email link opens pages/ResetPassword.jsx.

// Link back to sign in.
import { Link } from 'react-router';
// Shared form pieces.
import { Field, FormAlert, NoticeBoard, useSubmit } from '../components/NoticeBoard.jsx';
// The action this form runs.
import { requestPasswordReset } from '../lib/auth.jsx';

// ForgotPassword page component.
export default function ForgotPassword() {
  // submit calls requestPasswordReset({ email }); s.done holds { message } on success.
  const [s, submit] = useSubmit(requestPasswordReset);

  // Page markup.
  return (
    // Fragment.
    <>
      {/* Tab title. */}
      <title>Reset your password — Bookopedia</title>
      {/* Board frame. */}
      <NoticeBoard
        // Heading.
        title="Reset your password"
        // What will happen.
        lede="Enter the email you signed up with. We will send a link that works once and expires in 15 minutes."
        // Way back.
        footer={<Link className="link-paint" to="/login">Back to sign in</Link>}
      >
        {/* After sending: show the confirmation (worded the same whether or not the account exists). */}
        {s.done ? (
          // Success message.
          <FormAlert tone="ok">{s.done.message} Check your inbox, and the spam folder too.</FormAlert>
        ) : (
          // The form.
          <form className="board__form" onSubmit={submit} noValidate>
            {/* Error, e.g. invalid email or rate limit. */}
            {s.error && <FormAlert>{s.error}</FormAlert>}
            {/* Email input. */}
            <Field name="email" type="email" label="Email" autoComplete="email" required error={s.fields.email} />
            {/* Submit with a busy label. */}
            <button className="btn btn--red" type="submit" disabled={s.busy}>{s.busy ? 'Sending…' : 'Send reset link'}</button>
          </form>
        )}
      </NoticeBoard>
    </>
  );
}
