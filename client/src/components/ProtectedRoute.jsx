// FILE: components/ProtectedRoute.jsx — blocks pages from visitors who are not signed in or lack the right role.
// Design patterns:
//   - Guard (route guard) / Protection Proxy: stands in front of a page and decides whether to show it, redirect, or wait.
//   - Decorator-style wrapper: adds access control around any page without changing the page.
// Connected to: App.jsx (protect() wraps /cart, /checkout, /orders, /wishlist, /notifications, /receipt, /dashboard,
//   /admin, /analytics), lib/auth.jsx (user, role, ready).
// Security note: this is a user-interface guard only. The real protection is in the database: Row Level Security and
//   the store_* functions check the role again on every request.

// Fragment with a key lets us reset the page's state when the user changes.
import { Fragment } from 'react';
// Navigate redirects; useLocation gives the page the visitor was trying to open.
import { Navigate, useLocation } from 'react-router';
// Auth context.
import { useAuth } from '../lib/auth.jsx';

// ProtectedRoute: children = the page; requiredRole = 'customer' | 'admin' | undefined (any signed-in user).
export default function ProtectedRoute({ children, requiredRole }) {
  // ready = session and role are known.
  const { user, role, ready } = useAuth();
  // Remembered so the user can be sent back after signing in.
  const location = useLocation();

  // Still checking the session or loading the role: show a neutral message (prevents redirecting an admin too early).
  if (!ready) {
    // Placeholder while waiting.
    return (
      // Standard page section.
      <section className="section">
        {/* Width-limited wrapper. */}
        <div className="container">
          {/* Message while waiting. */}
          <p>Checking your session…</p>
        </div>
      </section>
    );
  }

  // Signed out → go to /login, remembering this page in navigation state (Login sends the user back here).
  if (!user) {
    // replace: the protected page is not kept in history, so "Back" doesn't loop.
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  // Signed in but the role could not be read (AuthService.fetchUserRole returned 'unknown').
  if (role === 'unknown') {
    // Ask the user to reload instead of guessing a role.
    return <p className="lane__status" role="alert">Couldn’t verify your account role. Reload the page to try again.</p>;
  }

  // Wrong role (e.g. an admin opening /cart, or a customer opening /admin) → send to their dashboard.
  if (requiredRole && role !== requiredRole) {
    // Redirect without adding a history entry.
    return <Navigate to="/dashboard" replace />;
  }

  // Allowed: render the page. key={user.id} remounts it if a different user signs in, clearing the old user's form state.
  return <Fragment key={user.id}>{children}</Fragment>;
}
