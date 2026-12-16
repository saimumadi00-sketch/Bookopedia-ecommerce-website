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
  const [profile, setProfile] = useState(null);
  const account = session?.user;
  const role = account && profile?.id === account.id ? profile.role : null;

  useEffect(() => {
    // Supabase also sends INITIAL_SESSION on subscription.
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      if (!next) setProfile(null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const id = session?.user.id;
    if (!id) return;
    let active = true;
    authService.fetchUserRole(id).then((role) => {
      if (active) setProfile({ id, role });
    });
    return () => { active = false; };
  }, [session]);

  // full_name is display-only (user-editable metadata); never use it for permissions.
  const user = account
    ? {
        id: account.id,
        email: account.email,
        name: account.user_metadata?.full_name || account.email.split('@')[0],
        role,
      }
    : null;

  const value = {
    user,
    role,
    canShop: session !== undefined && (!user || role === 'customer'),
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
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
