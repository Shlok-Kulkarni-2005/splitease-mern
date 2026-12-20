import { createContext, useContext, useEffect, useState } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('splitease_user')); } catch { return null; }
  });
  const [loading, setLoading] = useState(true);

  // Verify a stored token on load so expired sessions don't look logged in.
  useEffect(() => {
    if (!localStorage.getItem('splitease_token')) { setLoading(false); return; }
    api.get('/auth/me')
      .then((res) => setUser(res.data.data.user))
      .catch(() => { localStorage.removeItem('splitease_token'); localStorage.removeItem('splitease_user'); setUser(null); })
      .finally(() => setLoading(false));
  }, []);

  function saveSession(data) {
    localStorage.setItem('splitease_token', data.token);
    localStorage.setItem('splitease_user', JSON.stringify(data.user));
    setUser(data.user);
  }
  async function login(email, password) {
    const res = await api.post('/auth/login', { email, password });
    saveSession(res.data.data);
    return res.data.data.user;
  }
  async function register(name, email, password) {
    const res = await api.post('/auth/register', { name, email, password });
    saveSession(res.data.data);
    return res.data.data.user;
  }
  function logout() {
    localStorage.removeItem('splitease_token');
    localStorage.removeItem('splitease_user');
    setUser(null);
  }
  return <AuthContext.Provider value={{ user, loading, login, register, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
