import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { SeverityBadge, StatusBadge } from '../components/Badges';
import { useToast } from '../components/Toast';
import { useAuth } from '../context/AuthContext';
import { listIncidents } from '../api/incidents';
import { listTeams } from '../api/teams';
import useDebouncedValue from '../hooks/useDebouncedValue';
import { can } from '../utils/permissions';
import {
  SEVERITIES,
  SEVERITY_LABELS,
  STATUSES,
  STATUS_LABELS,
  formatDate,
} from '../utils/incidentLabels';

const PAGE_SIZE = 20;
const FILTER_KEYS = ['q', 'status', 'severity', 'service', 'team', 'assignee', 'page'];

export default function IncidentsPage() {
  const { user, memberships } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [teams, setTeams] = useState([]);
  const [result, setResult] = useState(null);

  // Text inputs update the URL once typing pauses; selects update it at once.
  const [q, setQ] = useState(params.get('q') ?? '');
  const [service, setService] = useState(params.get('service') ?? '');
  const debouncedQ = useDebouncedValue(q);
  const debouncedService = useDebouncedValue(service);

  const filters = Object.fromEntries(FILTER_KEYS.map((key) => [key, params.get(key) ?? '']));
  const page = Number(filters.page) || 1;

  const setFilter = (key, value) => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(key, value);
        else next.delete(key);
        if (key !== 'page') next.delete('page');
        return next;
      },
      { replace: true }
    );
  };

  useEffect(() => {
    if (debouncedQ !== (params.get('q') ?? '')) setFilter('q', debouncedQ);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedQ]);

  useEffect(() => {
    if (debouncedService !== (params.get('service') ?? '')) setFilter('service', debouncedService);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedService]);

  useEffect(() => {
    listTeams()
      .then(setTeams)
      .catch(() => setTeams([]));
  }, []);

  const queryKey = params.toString();
  useEffect(() => {
    let cancelled = false;
    listIncidents({ ...filters, page, limit: PAGE_SIZE })
      .then((data) => !cancelled && setResult(data))
      .catch((err) => !cancelled && toast.error(err.message));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryKey]);

  const canCreateSomewhere =
    can('createIncident', { user, role: null }) ||
    memberships.some((m) => can('createIncident', { user, role: m.role }));
  const totalPages = result ? Math.max(1, Math.ceil(result.total / PAGE_SIZE)) : 1;

  return (
    <section>
      <div className="page-header">
        <h1>Incidents</h1>
        {canCreateSomewhere && (
          <Link to="/incidents/new" className="btn">
            New incident
          </Link>
        )}
      </div>

      <div className="filters card">
        <input
          type="search"
          aria-label="Search titles"
          placeholder="Search titles…"
          value={q}
          onChange={(event) => setQ(event.target.value)}
        />
        <select aria-label="Status" value={filters.status} onChange={(e) => setFilter('status', e.target.value)}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s]}
            </option>
          ))}
        </select>
        <select
          aria-label="Severity"
          value={filters.severity}
          onChange={(e) => setFilter('severity', e.target.value)}
        >
          <option value="">All severities</option>
          {SEVERITIES.map((s) => (
            <option key={s} value={s}>
              {SEVERITY_LABELS[s]}
            </option>
          ))}
        </select>
        <input
          type="search"
          aria-label="Service"
          placeholder="Service…"
          value={service}
          onChange={(event) => setService(event.target.value)}
        />
        <select aria-label="Team" value={filters.team} onChange={(e) => setFilter('team', e.target.value)}>
          <option value="">All my teams</option>
          {teams.map((t) => (
            <option key={t._id} value={t._id}>
              {t.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Assignee"
          value={filters.assignee}
          onChange={(e) => setFilter('assignee', e.target.value)}
        >
          <option value="">Anyone</option>
          <option value="me">Assigned to me</option>
          <option value="none">Unassigned</option>
        </select>
      </div>

      {result === null && <p className="muted">Loading…</p>}
      {result?.items.length === 0 && <div className="empty-state">No incidents match these filters.</div>}
      {result?.items.length > 0 && (
        <>
          <table className="table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Severity</th>
                <th>Status</th>
                <th>Service</th>
                <th>Team</th>
                <th>Assignees</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {result.items.map((incident) => (
                <tr key={incident._id}>
                  <td>
                    <Link to={`/incidents/${incident._id}`}>{incident.title}</Link>
                  </td>
                  <td>
                    <SeverityBadge severity={incident.severity} />
                  </td>
                  <td>
                    <StatusBadge status={incident.status} />
                  </td>
                  <td>{incident.service}</td>
                  <td>{incident.team?.name}</td>
                  <td>
                    {incident.assignees.length > 0 ? (
                      incident.assignees.map((a) => a.name).join(', ')
                    ) : (
                      <span className="muted">Unassigned</span>
                    )}
                  </td>
                  <td className="muted">{formatDate(incident.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="pagination">
            <button
              type="button"
              className="btn btn-secondary btn-small"
              disabled={page <= 1}
              onClick={() => setFilter('page', String(page - 1))}
            >
              Previous
            </button>
            <span className="muted">
              Page {page} of {totalPages} · {result.total} incidents
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-small"
              disabled={page >= totalPages}
              onClick={() => setFilter('page', String(page + 1))}
            >
              Next
            </button>
          </div>
        </>
      )}
    </section>
  );
}
