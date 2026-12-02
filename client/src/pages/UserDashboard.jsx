import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../lib/auth.jsx';
import { supabase } from '../lib/supabase.js';

export default function UserDashboard() {
  const { user, role, logout } = useAuth();
  const [fullName, setFullName] = useState(user?.name || '');
  const [newPassword, setNewPassword] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user?.name && !fullName) {
      setFullName(user.name);
    }
  }, [user?.name, fullName]);

  async function handleProfileSave(e) {
    e.preventDefault();
    setSaving(true);
    setStatusMsg('');
    setErrorMsg('');

    try {
      const trimmedName = fullName.trim();
      if (trimmedName) {
        const { error: authErr } = await supabase.auth.updateUser({
          data: { full_name: trimmedName },
        });
        if (authErr) throw authErr;

        await supabase
          .from('profiles')
          .update({ full_name: trimmedName })
          .eq('id', user.id);
      }

      if (newPassword) {
        if (newPassword.length < 8) {
          throw new Error('New password must be at least 8 characters.');
        }
        const { error: passErr } = await supabase.auth.updateUser({
          password: newPassword,
        });
        if (passErr) throw passErr;
        setNewPassword('');
      }

      setStatusMsg('Profile updated.');
    } catch (err) {
      setErrorMsg(err?.message || 'Could not update profile.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <title>My Dashboard — Bookopedia</title>
      <section className="section">
        <div className="container">
          <h1>Account Dashboard</h1>
          <p className="board__lede">
            Signed in as <strong>{user?.email}</strong> · Role: <strong>{role}</strong>
          </p>

          {role === 'admin' && (
            <p style={{ marginTop: '1rem' }}>
              <Link className="btn btn--red" to="/admin">Open Admin Dashboard</Link>
            </p>
          )}

          {statusMsg && <p className="form-alert form-alert--ok" role="status">{statusMsg}</p>}
          {errorMsg && <p className="form-alert form-alert--error" role="alert">{errorMsg}</p>}

          <form className="board__form" onSubmit={handleProfileSave} style={{ maxWidth: '460px' }}>
            <div className="field">
              <label className="field__label" htmlFor="dash-name">Full name</label>
              <input
                id="dash-name"
                className="field__input"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>

            <div className="field">
              <label className="field__label" htmlFor="dash-password">New password (optional)</label>
              <input
                id="dash-password"
                className="field__input"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Leave blank to keep current"
              />
            </div>

            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
              <button className="btn btn--red" type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save changes'}
              </button>
              <button className="btn" type="button" onClick={logout}>
                Sign out
              </button>
            </div>
          </form>

          <h2 style={{ marginTop: '2.5rem' }}>Orders &amp; Cart</h2>
          <p className="board__lede">
            Your order history and cart actions connect here as order records are placed.
          </p>
        </div>
      </section>
    </>
  );
}
