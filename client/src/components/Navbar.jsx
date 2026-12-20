import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  return (
    <header className="navbar">
      <div className="navbar-inner">
        <Link to="/" className="brand"><span className="brand-mark">₹</span> SplitEase</Link>
        {user && (
          <div className="navbar-user">
            <span className="navbar-name">Hi, {user.name}</span>
            <button type="button" className="btn btn-ghost" onClick={() => { logout(); navigate('/login'); }}>Log out</button>
          </div>
        )}
      </div>
    </header>
  );
}
