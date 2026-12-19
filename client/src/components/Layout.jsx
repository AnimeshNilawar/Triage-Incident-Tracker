import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { LayoutDashboard, LogOut, Plus, ShieldCheck, Siren, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { can } from '../utils/permissions';
import Brand from './Brand';
import Can from './Can';
import ThemeToggle from './ThemeToggle';

function NavItem({ to, icon: Icon, children }) {
  return (
    <NavLink to={to}>
      <Icon size={18} aria-hidden="true" />
      {children}
    </NavLink>
  );
}

export default function Layout() {
  const { user, memberships, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const canCreateSomewhere =
    can('createIncident', { user, role: null }) ||
    memberships.some((m) => can('createIncident', { user, role: m.role }));

  return (
    <div className="app-shell">
      <header className="sidebar">
        <Brand />
        {canCreateSomewhere && (
          <Link to="/incidents/new" className="btn">
            <Plus size={18} aria-hidden="true" />
            New incident
          </Link>
        )}
        <nav className="nav-links" aria-label="Main">
          <NavItem to="/dashboard" icon={LayoutDashboard}>
            Dashboard
          </NavItem>
          <NavItem to="/incidents" icon={Siren}>
            Incidents
          </NavItem>
          {/* Everyone sees their teams; only admins, managers and leads can change them. */}
          <NavItem to="/teams" icon={Users}>
            Teams
          </NavItem>
          <Can action="manageUsers">
            <NavItem to="/admin" icon={ShieldCheck}>
              Admin
            </NavItem>
          </Can>
        </nav>
        <div className="sidebar-user">
          <span className="sidebar-name">
            <strong>{user.name}</strong>
            <span className="muted">{user.globalRole === 'admin' ? 'Platform admin' : user.email}</span>
          </span>
          <ThemeToggle />
          <button type="button" className="icon-btn" aria-label="Log out" title="Log out" onClick={handleLogout}>
            <LogOut size={18} aria-hidden="true" />
          </button>
        </div>
      </header>
      <main className="page">
        <Outlet />
      </main>
    </div>
  );
}
