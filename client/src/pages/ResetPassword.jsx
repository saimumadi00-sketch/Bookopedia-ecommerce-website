import { Link } from 'react-router';
import { Field, FormAlert, NoticeBoard, useSubmit } from '../components/NoticeBoard.jsx';
import { setNewPassword, useAuth } from '../lib/auth.jsx';

// The emailed link signs the visitor in (Supabase reads the token from the URL), then this page sets the new password.
export default function ResetPassword() {
  const { user, ready } = useAuth();
  const [s, submit] = useSubmit(setNewPassword);
  const linkError = new URLSearchParams(window.location.hash.slice(1)).get('error_description');

  let content;
  if (!ready) {
    content = <p className="board__lede">Checking your reset link…</p>;
  } else if (s.done) {
    content = <FormAlert tone="ok">{s.done.message}</FormAlert>;
  } else if (!user) {
    content = (
      <FormAlert>
        {linkError ? `${linkError}. ` : ''}This reset link is invalid or has expired. Request a new one below.
      </FormAlert>
    );
  } else {
    content = (
      <form className="board__form" onSubmit={submit} noValidate>
        {s.error && <FormAlert>{s.error}</FormAlert>}
        <p className="board__lede">Choosing a new password for <strong>{user.email}</strong>.</p>
        <Field
          name="password"
          type="password"
          label="New password"
          hint="At least 8 characters, with a letter and a number."
          autoComplete="new-password"
          required
          error={s.fields.password}
        />
        <Field name="confirm" type="password" label="Type it again" autoComplete="new-password" required error={s.fields.confirm} />
        <button className="btn btn--red" type="submit" disabled={s.busy}>{s.busy ? 'Saving…' : 'Save new password'}</button>
      </form>
    );
  }

  return (
    <>
      <title>Choose a new password — Bookopedia</title>
      <NoticeBoard
        title="Choose a new password"
        footer={s.done ? <Link className="btn btn--red" to="/books">Browse books</Link> : <Link className="link-paint" to="/forgot-password">Request a new link</Link>}
      >
        {content}
      </NoticeBoard>
    </>
  );
}
