import { Fragment } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useAuth } from '../lib/auth.jsx';

export default function ProtectedRoute({ children, requiredRole }) {
  const { user, role, ready } = useAuth();
  const location = useLocation();

  if (!ready) {
    return (
      <section className="section">
        <div className="container">
          <p>Checking your session…</p>
        </div>
      </section>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (role === 'unknown') {
    return <p className="lane__status" role="alert">Couldn’t verify your account role. Reload the page to try again.</p>;
  }

  if (requiredRole && role !== requiredRole) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Fragment key={user.id}>{children}</Fragment>;
}
