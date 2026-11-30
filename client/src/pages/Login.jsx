import { Link, Navigate, useLocation } from 'react-router';
import { Field, FormAlert, NoticeBoard, useSubmit } from '../components/NoticeBoard.jsx';
import { useAuth } from '../lib/auth.jsx';

export default function Login() {
  const { user, login } = useAuth();
  const from = useLocation().state?.from ?? '/';
  const [s, submit] = useSubmit(login);
  if (user) return <Navigate to={from} replace />;

  return (
    <>
      <title>Sign in — Bookopedia</title>
      <NoticeBoard
        title="Sign in"
        lede="You can browse without an account. Sign in to keep a cart and place orders."
        footer={
          <>
            <Link className="link-paint" to="/forgot-password">Forgot your password?</Link>
            <p>New here? <Link className="link-paint" to="/register" state={{ from }}>Create an account</Link></p>
          </>
        }
      >
        <form className="board__form" onSubmit={submit} noValidate>
          {s.error && <FormAlert>{s.error}</FormAlert>}
          <Field name="email" type="email" label="Email" autoComplete="email" required error={s.fields.email} />
          <Field name="password" type="password" label="Password" autoComplete="current-password" required error={s.fields.password} />
          <button className="btn btn--red" type="submit" disabled={s.busy}>{s.busy ? 'Signing in…' : 'Sign in'}</button>
        </form>
      </NoticeBoard>
    </>
  );
}
