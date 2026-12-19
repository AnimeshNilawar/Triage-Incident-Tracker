import { useEffect, useState } from 'react';
import { getDashboard } from '../api/dashboard';
import DashboardWidgets from '../components/DashboardWidgets';
import { useAuth } from '../context/AuthContext';
import { useTeam } from '../context/TeamContext';
import { ROLE_LABELS } from '../utils/permissions';

// What the user can view the dashboard as: one entry per team with their role
// on it, plus the whole platform (Admins) or all teams they manage.
function viewOptions(user, memberships) {
  const options = memberships.map((m) => ({
    value: m.team._id,
    label: `${m.team.name} (${ROLE_LABELS[m.role]})`,
  }));
  if (memberships.filter((m) => m.role === 'manager').length > 1) {
    options.unshift({ value: 'managed', label: 'All teams I manage (Manager)' });
  }
  if (user.globalRole === 'admin') {
    options.unshift({ value: 'all', label: 'Whole platform (Admin)' });
  }
  return options;
}

export default function DashboardPage() {
  const { user } = useAuth();
  const { memberships, selectedId, selectTeam } = useTeam();
  const [dashboard, setDashboard] = useState(null);
  const [error, setError] = useState('');

  const options = viewOptions(user, memberships);
  const view = (options.find((o) => o.value === selectedId) ?? options[0])?.value;

  useEffect(() => {
    if (!view) return undefined;
    let cancelled = false;
    setDashboard(null);
    setError('');
    getDashboard(view === 'all' ? undefined : view)
      .then((data) => !cancelled && setDashboard(data))
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [view]);

  return (
    <section>
      <div className="page-header">
        <h1>Welcome, {user.name}</h1>
        {options.length > 0 && (
          <label className="view-switcher">
            Viewing as{' '}
            <select value={view} onChange={(event) => selectTeam(event.target.value)}>
              {options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {!view && (
        <div className="empty-state">You are not on any team yet. An admin or team lead can add you to one.</div>
      )}
      {error && <div className="form-error">{error}</div>}
      {view && !dashboard && !error && <p className="muted">Loading…</p>}
      {dashboard && <DashboardWidgets {...dashboard} />}
    </section>
  );
}
