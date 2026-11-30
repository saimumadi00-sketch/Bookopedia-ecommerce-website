import { Link } from 'react-router';
import { Field, FormAlert, NoticeBoard, useSubmit } from '../components/NoticeBoard.jsx';
import { requestPasswordReset } from '../lib/auth.jsx';

export default function ForgotPassword() {
  const [s, submit] = useSubmit(requestPasswordReset);

  return (
    <>
      <title>Reset your password — Bookopedia</title>
      <NoticeBoard
        title="Reset your password"
        lede="Enter the email you signed up with. We will send a link that works once and expires in 15 minutes."
        footer={<Link className="link-paint" to="/login">Back to sign in</Link>}
      >
        {s.done ? (
          <FormAlert tone="ok">{s.done.message} Check your inbox, and the spam folder too.</FormAlert>
        ) : (
          <form className="board__form" onSubmit={submit} noValidate>
            {s.error && <FormAlert>{s.error}</FormAlert>}
            <Field name="email" type="email" label="Email" autoComplete="email" required error={s.fields.email} />
            <button className="btn btn--red" type="submit" disabled={s.busy}>{s.busy ? 'Sending…' : 'Send reset link'}</button>
          </form>
        )}
      </NoticeBoard>
    </>
  );
}
