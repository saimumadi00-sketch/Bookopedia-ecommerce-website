import { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from './supabase.js';
import { ApiError, toApiError } from './api.js';

const AuthContext = createContext(null);

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Same rules the old API enforced. Also set "Minimum password length: 8" in Supabase Auth settings. */
export function passwordProblem(password = '') {
  if (password.length < 8 || password.length > 72) return 'Password must be 8 to 72 characters';
  if (!/[A-Za-z]/.test(password)) return 'Password must include a letter';
  if (!/\d/.test(password)) return 'Password must include a number';
  return null;
}

export function emailProblem(email = '') {
  return EMAIL.test(email.trim()) ? null : 'Enter a valid email address';
}

function authError(error) {
  const byCode = {
    invalid_credentials: 'Email or password is incorrect',
    email_not_confirmed: 'Confirm your email first: open the link we sent you, then sign in.',
    over_email_send_rate_limit: 'Too many emails were sent just now. Please try again in an hour.',
    over_request_rate_limit: 'Too many attempts. Please wait a few minutes and try again.',
  };
  if (error?.code === 'user_already_exists') {
    return new ApiError(409, 'Please fix the fields marked below.', { email: 'An account with this email already exists' });
  }
  if (error?.code === 'weak_password') {
    return new ApiError(400, 'Please fix the fields marked below.', { password: error.message });
  }
  if (byCode[error?.code]) return new ApiError(error.status ?? 400, byCode[error.code]);
  return toApiError(error);
}

const fail = (fields) => {
  const present = Object.fromEntries(Object.entries(fields).filter(([, v]) => v));
  if (Object.keys(present).length) throw new ApiError(400, 'Please fix the fields marked below.', present);
};

export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  const account = session?.user;
  // full_name is display-only (user-editable metadata); never use it for permissions.
  const user = account
    ? { id: account.id, email: account.email, name: account.user_metadata?.full_name || account.email.split('@')[0] }
    : null;

  const value = {
    user,
    ready: session !== undefined,

    async login({ email, password }) {
      fail({ email: emailProblem(email), password: password ? null : 'Enter your password' });
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw authError(error);
    },

    /** Resolves to { confirm: true } when the project requires email confirmation before sign-in. */
    async register({ name, email, password }) {
      fail({ name: name?.trim() ? null : 'Enter your name', email: emailProblem(email), password: passwordProblem(password) });
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { full_name: name.trim().slice(0, 100) }, emailRedirectTo: window.location.origin },
      });
      if (error) throw authError(error);
      return data.session ? undefined : { confirm: true };
    },

    async logout() {
      await supabase.auth.signOut();
    },
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

/** Sends the reset link; Supabase answers the same whether or not the email is registered. */
export async function requestPasswordReset({ email }) {
  fail({ email: emailProblem(email) });
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: `${window.location.origin}/reset-password`,
  });
  if (error) throw authError(error);
  return { message: 'If an account uses that email, a reset link is on its way.' };
}

export async function setNewPassword({ password, confirm }) {
  fail({ password: passwordProblem(password), confirm: password === confirm ? null : 'The two passwords do not match' });
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw authError(error);
  return { message: 'Password updated. You are signed in.' };
}
