import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getErrorMessage } from '../services/api';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function doLogin(loginEmail, loginPassword) {
    setError('');
    setBusy(true);
    try {
      await login(loginEmail, loginPassword);
      navigate('/');
    } catch (err) {
      setError(getErrorMessage(err, 'Login failed. Is the server running?'));
      setBusy(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-brand"><span className="brand-mark brand-mark-lg">₹</span></div>
        <h1>Welcome to SplitEase</h1>
        <p className="auth-subtitle">Split group expenses. Settle in the fewest payments.</p>
        {error && <div className="alert alert-error">{error}</div>}
        <form className="form" onSubmit={(e) => { e.preventDefault(); doLogin(email, password); }}>
          <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" required /></label>
          <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Your password" required /></label>
          <button type="submit" className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
        </form>
        <button type="button" className="btn btn-demo btn-block" disabled={busy}
          onClick={() => doLogin('demo@splitease.app', 'demo1234')}>
          ▶ Try the demo account
        </button>
        <p className="auth-switch">New to SplitEase? <Link to="/register">Create an account</Link></p>
      </div>
    </div>
  );
}
