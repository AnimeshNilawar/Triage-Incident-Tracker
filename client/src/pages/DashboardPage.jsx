import { useCallback, useEffect, useRef, useState } from 'react';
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

// The incident list filter that shows the same teams as a view. There is none
// for "all teams I manage" when the user can also see other teams.
function listScopeFor(view, user, memberships) {
  if (view === 'all') return {};
  if (view !== 'managed') return { team: view };
  const seesOthers = user.globalRole === 'admin' || memberships.some((m) => m.role !== 'manager');
  return seesOthers ? null : {};
}

function DashboardSkeleton() {
  return (
    <div className="dashboard" role="status" aria-label="Loading the dashboard">
      <div className="stats">
        <div className="skeleton skeleton-stats" />
      </div>
      <div className="dashboard-main">
        <div className="skeleton skeleton-list" />
      </div>
      <div className="dashboard-side">
        <div className="skeleton skeleton-list" />
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const { memberships, selectedId, selectTeam } = useTeam();
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const latestRequest = useRef(0);

  const options = viewOptions(user, memberships);
  const view = (options.find((o) => o.value === selectedId) ?? options[0])?.value;

  // Only the newest request counts. After an approval the old numbers stay
  // until the new ones arrive; after a change of view they do not.
  const load = useCallback(() => {
    if (!view) return;
    latestRequest.current += 1;
    const request = latestRequest.current;
    const isLatest = () => request === latestRequest.current;
    setError('');
    getDashboard(view === 'all' ? undefined : view)
      .then((data) => isLatest() && setResult({ view, data }))
      .catch((err) => isLatest() && setError(err.message));
  }, [view]);
  useEffect(load, [load]);

  const dashboard = result && result.view === view ? result.data : null;

  return (
    <section>
      <div className="page-header">
        <h1>Dashboard</h1>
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
      {view && !dashboard && !error && <DashboardSkeleton />}
      {dashboard && (
        <DashboardWidgets {...dashboard} listScope={listScopeFor(view, user, memberships)} onChanged={load} />
      )}
    </section>
  );
}
