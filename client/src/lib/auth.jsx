import { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from './supabase.js';
import {
  authService,
  emailProblem,
  passwordProblem,
  requestPasswordReset,
  setNewPassword,
} from './AuthService.js';

export { emailProblem, passwordProblem, requestPasswordReset, setNewPassword };

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined);
  const [role, setRole] = useState(null);

  useEffect(() => {
    let active = true;

    async function syncRole(nextSession) {
      if (!active) return;
      if (!nextSession?.user?.id) {
        setRole(null);
        authService.currentRole = null;
        return;
      }
      const resolvedRole = await authService.fetchUserRole(nextSession.user.id);
      if (active) setRole(resolvedRole);
    }

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      syncRole(data.session);
    });

    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      if (!active) return;
      setSession(next);
      syncRole(next);
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const account = session?.user;
  // full_name is display-only (user-editable metadata); never use it for permissions.
  const user = account
    ? {
        id: account.id,
        email: account.email,
        name: account.user_metadata?.full_name || account.email.split('@')[0],
        role: role ?? 'customer',
      }
    : null;

  const value = {
    user,
    role: user ? role ?? 'customer' : null,
    // wait for the role too, or a hard load of /admin reads 'customer' and redirects an admin away
    ready: session !== undefined && (!session || role !== null),

    login({ email, password }) {
      return authService.loginWithEmail({ email, password });
    },

    signInWithGoogle(redirectPath) {
      return authService.loginWithGoogle(redirectPath);
    },

    register(payload) {
      return authService.register(payload);
    },

    async logout() {
      await authService.logout();
      setRole(null);
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);