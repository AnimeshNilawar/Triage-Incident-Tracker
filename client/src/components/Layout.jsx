import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Layout() {
  const { user, memberships, logout } = useAuth();
  const navigate = useNavigate();

  // The Teams page is for admins and for the managers and leads who run a team.
  const showTeams =
    user.globalRole === 'admin' || memberships.some((m) => ['manager', 'team_lead'].includes(m.role));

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
          {showTeams && <NavLink to="/teams">Teams</NavLink>}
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
