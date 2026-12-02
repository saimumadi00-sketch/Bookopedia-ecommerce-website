import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import { Field, FormAlert, NoticeBoard, useSubmit } from '../components/NoticeBoard.jsx';
import { useAuth } from '../lib/auth.jsx';

export default function Register() {
  const { user, register, signInWithGoogle } = useAuth();
  const from = useLocation().state?.from ?? '/dashboard';
  const [s, submit] = useSubmit(register);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleError, setGoogleError] = useState('');

  if (user) return <Navigate to={from} replace />;

  async function handleGoogleRegister() {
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
      <title>Create an account — Bookopedia</title>
      <NoticeBoard
        title="Create an account"
        lede="An account keeps your cart, your delivery address and every order with its receipt."
        footer={<p>Already have one? <Link className="link-paint" to="/login" state={{ from }}>Sign in</Link></p>}
      >
        {s.done?.confirm ? (
          <FormAlert tone="ok">Almost done: we sent a confirmation link to your email. Open it, then sign in.</FormAlert>
        ) : (
          <form className="board__form" onSubmit={submit} noValidate>
            {(s.error || googleError) && <FormAlert>{s.error || googleError}</FormAlert>}
            <Field name="name" label="Full name" autoComplete="name" required maxLength={100} error={s.fields.name} />
            <Field name="email" type="email" label="Email" autoComplete="email" required error={s.fields.email} />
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
            <button className="btn btn--red" type="submit" disabled={s.busy || googleBusy}>
              {s.busy ? 'Creating account…' : 'Create account'}
            </button>
            <button
              className="btn"
              type="button"
              disabled={s.busy || googleBusy}
              onClick={handleGoogleRegister}
            >
              {googleBusy ? 'Redirecting to Google…' : 'Continue with Google'}
            </button>
          </form>
        )}
      </NoticeBoard>
    </>
  );
}