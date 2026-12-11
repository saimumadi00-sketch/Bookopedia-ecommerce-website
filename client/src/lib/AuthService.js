import { supabase } from './supabase.js';
import { ApiError, toApiError } from './api.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function passwordProblem(password = '') {
  if (password.length < 8 || password.length > 72) return 'Password must be 8 to 72 characters';
  if (!/[A-Za-z]/.test(password)) return 'Password must include a letter';
  if (!/\d/.test(password)) return 'Password must include a number';
  return null;
}

export function emailProblem(email = '') {
  return EMAIL.test(email.trim()) ? null : 'Enter a valid email address';
}

function mapAuthError(error) {
  const byCode = {
    invalid_credentials: 'Email or password is incorrect',
    email_not_confirmed: 'Confirm your email first: open the link we sent you, then sign in.',
    over_email_send_rate_limit: 'Too many emails were sent just now. Please try again in an hour.',
    over_request_rate_limit: 'Too many attempts. Please wait a few minutes and try again.',
  };
  if (error?.code === 'weak_password') {
    return new ApiError(400, 'Please fix the fields marked below.', {
      password: error.message,
    });
  }
  if (byCode[error?.code]) return new ApiError(error.status ?? 400, byCode[error.code]);
  return toApiError(error);
}

function failIfInvalid(fields) {
  const present = Object.fromEntries(Object.entries(fields).filter(([, v]) => v));
  if (Object.keys(present).length) {
    throw new ApiError(400, 'Please fix the fields marked below.', present);
  }
}

class AuthService {
  static #instance = null;

  constructor() {
    if (AuthService.#instance) {
      return AuthService.#instance;
    }
    this.currentRole = null;
    AuthService.#instance = this;
  }

  static getInstance() {
    if (!AuthService.#instance) {
      AuthService.#instance = new AuthService();
    }
    return AuthService.#instance;
  }

  async loginWithEmail({ email, password }) {
    failIfInvalid({
      email: emailProblem(email),
      password: password ? null : 'Enter your password',
    });
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) throw mapAuthError(error);
    if (data?.user?.id) {
      await this.fetchUserRole(data.user.id);
    }
    return data;
  }

  async loginWithGoogle(redirectPath = '/dashboard') {
    const safePath =
      typeof redirectPath === 'string' && redirectPath.startsWith('/')
        ? redirectPath
        : '/dashboard';
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}${safePath}`,
      },
    });
    if (error) throw mapAuthError(error);
    return data;
  }

  async register({ name, email, password }) {
    failIfInvalid({
      name: name?.trim() ? null : 'Enter your name',
      email: emailProblem(email),
      password: passwordProblem(password),
    });
    const trimmedName = name.trim().slice(0, 100);
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { full_name: trimmedName },
        emailRedirectTo: window.location.origin,
      },
    });
    // Same answer for a taken email as for a new one, so sign-up can't be used to probe who has an account.
    if (error?.code === 'user_already_exists') return { confirm: true };
    if (error) throw mapAuthError(error);
    return data.session ? undefined : { confirm: true };
  }

  async fetchUserRole(userId) {
    if (!userId) {
      this.currentRole = null;
      return null;
    }
    const { data, error } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', userId)
      .maybeSingle();

    if (error || !data?.role) {
      this.currentRole = 'customer';
      return 'customer';
    }
    this.currentRole = data.role;
    return data.role;
  }

  async updateProfile({ userId, fullName, password }) {
    const trimmedName = fullName?.trim();
    if (trimmedName) {
      const { error: authError } = await supabase.auth.updateUser({
        data: { full_name: trimmedName.slice(0, 100) },
      });
      if (authError) throw mapAuthError(authError);

      if (userId) {
        const { error: profileError } = await supabase
          .from('profiles')
          .update({ full_name: trimmedName.slice(0, 100) })
          .eq('id', userId);
        if (profileError) throw toApiError(profileError);
      }
    }

    if (password) {
      failIfInvalid({ password: passwordProblem(password) });
      const { error: passError } = await supabase.auth.updateUser({ password });
      if (passError) throw mapAuthError(passError);
      // A stolen session elsewhere must not survive a password change.
      await supabase.auth.signOut({ scope: 'others' });
    }
  }

  async requestPasswordReset({ email }) {
    failIfInvalid({ email: emailProblem(email) });
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) throw mapAuthError(error);
    return { message: 'If an account uses that email, a reset link is on its way.' };
  }

  async setNewPassword({ password, confirm }) {
    failIfInvalid({
      password: passwordProblem(password),
      confirm: password === confirm ? null : 'The two passwords do not match',
    });
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw mapAuthError(error);
    await supabase.auth.signOut({ scope: 'others' });
    return { message: 'Password updated. You are signed in.' };
  }

  async fetchBooks() {
    const { data, error } = await supabase
      .from('books')
      .select('book_id, title, author, price, stock_qty, low_stock_threshold')
      .order('book_id', { ascending: true });
    if (error) throw toApiError(error);
    return data || [];
  }

  async createBook({ title, author, price, stock_qty, low_stock_threshold }) {
    const { error } = await supabase.from('books').insert({
      title: title.trim(),
      author: author.trim(),
      price: Number(price),
      stock_qty: Math.max(0, Number(stock_qty) || 0),
      low_stock_threshold: Math.max(0, Number(low_stock_threshold) ?? 3),
    });
    if (error) throw toApiError(error);
  }

  async updateBookStock(bookId, stockQty) {
    const safeStock = Math.max(0, Number(stockQty) || 0);
    const { error } = await supabase
      .from('books')
      .update({ stock_qty: safeStock })
      .eq('book_id', bookId);
    if (error) throw toApiError(error);
  }

  async logout() {
    const { error } = await supabase.auth.signOut();
    if (error) throw mapAuthError(error);
    this.currentRole = null;
  }
}



export const authService = AuthService.getInstance();

export const requestPasswordReset = (input) => authService.requestPasswordReset(input);
export const setNewPassword = (payload) => authService.setNewPassword(payload);

