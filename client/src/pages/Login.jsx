import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import { Field, FormAlert, NoticeBoard, useSubmit } from '../components/NoticeBoard.jsx';
import { useAuth } from '../lib/auth.jsx';

export default function Login() {
  const { user, login, signInWithGoogle } = useAuth();
  const from = useLocation().state?.from ?? '/dashboard';
  const [s, submit] = useSubmit(login);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleError, setGoogleError] = useState('');

  if (user) return <Navigate to={from} replace />;

  async function handleGoogleLogin() {
    setGoogleBusy(true);
    setGoogleError('');
    try {
      await signInWithGoogle(from.startsWith('/') ? from : '/dashboard');
    } catch (err) {
      setGoogleError(err?.message || 'Could not start Google sign-in.');
      setGoogleBusy(false);
    }
  }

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
          {(s.error || googleError) && <FormAlert>{s.error || googleError}</FormAlert>}
          <Field name="email" type="email" label="Email" autoComplete="email" required error={s.fields.email} />
          <Field name="password" type="password" label="Password" autoComplete="current-password" required error={s.fields.password} />
          <button className="btn btn--red" type="submit" disabled={s.busy || googleBusy}>
            {s.busy ? 'Signing in…' : 'Sign in'}
          </button>
          <button
            className="btn"
            type="button"
            disabled={s.busy || googleBusy}
            onClick={handleGoogleLogin}
          >
            {googleBusy ? 'Redirecting to Google…' : 'Continue with Google'}
          </button>
        </form>
      </NoticeBoard>
    </>
  );
}