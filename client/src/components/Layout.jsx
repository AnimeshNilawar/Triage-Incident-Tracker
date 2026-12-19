import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Can from './Can';

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <span className="brand">Triage</span>
        <nav className="nav-links">
          <NavLink to="/dashboard">Dashboard</NavLink>
          <NavLink to="/incidents">Incidents</NavLink>
          {/* Everyone sees their teams; only admins, managers and leads can change them. */}
          <NavLink to="/teams">Teams</NavLink>
          <Can action="manageUsers">
            <NavLink to="/admin">Admin</NavLink>
          </Can>
        </nav>
        <div className="topbar-user">
          <span>
            {user.name}
            {user.globalRole === 'admin' && <span className="tag">Admin</span>}
          </span>
          <button type="button" className="btn btn-secondary" onClick={handleLogout}>
            Log out
          </button>
        </div>
      </header>
      <main className="page">
        <Outlet />
      </main>
    </div>
  );
}
