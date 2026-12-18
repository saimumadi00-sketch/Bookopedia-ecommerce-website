// FILE: lib/auth.jsx — who is signed in, and what role they have, available to every component.
// Design patterns:
//   - Provider pattern (React Context): <AuthProvider> stores auth state once; any component reads it with useAuth().
//   - Observer (publish/subscribe): supabase.auth.onAuthStateChange notifies this provider on every sign-in, sign-out,
//     and token refresh, and React re-renders subscribers automatically.
//   - Facade: the context exposes simple login/register/logout methods that delegate to the AuthService Singleton.
// Connected to: App.jsx (wraps the app in <AuthProvider>), showcase/store.jsx (reloads data when the user changes),
//   components/Layout.jsx, components/ProtectedRoute.jsx, pages/Login, Register, ForgotPassword, ResetPassword, UserDashboard.
// Database: reads public.profiles.role through AuthService.fetchUserRole.

// React hooks: createContext/useContext for the Provider pattern, useEffect for subscriptions, useState for state.
import { createContext, useContext, useEffect, useState } from 'react';
// The shared Supabase client (Singleton module).
import { supabase } from './supabase.js';
// Functions from the AuthService Singleton module.
import {
  // The single AuthService instance.
  authService,
  // Email validator (returns an error message or null).
  emailProblem,
  // Password rule checker (returns an error message or null).
  passwordProblem,
  // Sends the "reset your password" email.
  requestPasswordReset,
  // Saves a new password after the reset link.
  setNewPassword,
} from './AuthService.js';

// Re-export so pages can import everything auth-related from one module.
export { emailProblem, passwordProblem, requestPasswordReset, setNewPassword };

// The context object; null default means "used outside <AuthProvider>".
const AuthContext = createContext(null);

// AuthProvider: wraps the app and publishes { user, role, ready, canShop, login, ... }.
export function AuthProvider({ children }) {
  // Supabase session. undefined = still checking; null = signed out; an object = signed in.
  const [session, setSession] = useState(undefined);
  // { id, role } loaded from the profiles table for the signed-in user.
  const [profile, setProfile] = useState(null);
  // The Supabase user record inside the session (id, email, user_metadata).
  const account = session?.user;
  // Use the role only if it belongs to the current account, which prevents a stale role showing after switching accounts.
  const role = account && profile?.id === account.id ? profile.role : null;

  // Effect 1 (runs once): subscribe to auth changes (Observer).
  useEffect(() => {
    // Supabase also sends INITIAL_SESSION on subscription.
    // The callback fires on INITIAL_SESSION, SIGNED_IN, SIGNED_OUT, TOKEN_REFRESHED and USER_UPDATED.
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      // Store the new session (or null on sign-out).
      setSession(next);
      // On sign-out, forget the role too.
      if (!next) setProfile(null);
    });
    // Cleanup: unsubscribe when the provider unmounts (avoids memory leaks and duplicate listeners).
    return () => data.subscription.unsubscribe();
  }, []);

  // Effect 2: whenever the session changes, load that user's role from the database.
  useEffect(() => {
    // The signed-in user's id, if any.
    const id = session?.user.id;
    // Signed out → nothing to load.
    if (!id) return;
    // Guard against a slow response arriving after the user changed (a race condition).
    let active = true;
    // SELECT role FROM profiles WHERE id = :id (through AuthService).
    authService.fetchUserRole(id).then((role) => {
      // Save only if this effect is still the current one.
      if (active) setProfile({ id, role });
    });
    // Cleanup marks this request as outdated.
    return () => { active = false; };
  }, [session]);

  // full_name is display-only (user-editable metadata); never use it for permissions.
  // A simple user object for the UI, or null when signed out.
  const user = account
    ? {
        // Supabase Auth user id (a UUID); same as profiles.id.
        id: account.id,
        // Email address used to sign in.
        email: account.email,
        // Display name from sign-up metadata, falling back to the part of the email before '@'.
        name: account.user_metadata?.full_name || account.email.split('@')[0],
        // 'customer' | 'admin' | 'unknown' | null (null = still loading).
        role,
      }
    : null;

  // Everything published to consumers of useAuth().
  const value = {
    // The current user or null.
    user,
    // Shortcut to user.role.
    role,
    // Shopping is allowed for guests (they get sent to sign in) and customers; admins cannot shop.
    canShop: session !== undefined && (!user || role === 'customer'),
    // wait for the role too, or a hard load of /admin reads 'customer' and redirects an admin away
    // ready = the session is known, and if signed in, the role has loaded. ProtectedRoute waits for this.
    ready: session !== undefined && (!session || role !== null),

    // login: email/password sign-in (Facade over AuthService).
    login({ email, password }) {
      // Returns a promise; on success onAuthStateChange fires and updates `session`.
      return authService.loginWithEmail({ email, password });
    },

    // signInWithGoogle: redirects to Google, then back to redirectPath.
    signInWithGoogle(redirectPath) {
      // Delegates to the Singleton.
      return authService.loginWithGoogle(redirectPath);
    },

    // register: creates an account ({ name, email, password }).
    register(payload) {
      // Delegates to the Singleton.
      return authService.register(payload);
    },

    // logout: ends the session; onAuthStateChange then sets session to null.
    async logout() {
      // Delegates to the Singleton; errors bubble up to the caller (Layout shows them as a toast).
      await authService.logout();
    },
  };

  // Publish `value` to all descendants.
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// useAuth: custom hook used by components to read the auth context.
export const useAuth = () => useContext(AuthContext);
