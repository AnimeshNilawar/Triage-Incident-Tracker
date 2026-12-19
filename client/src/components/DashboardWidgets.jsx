import { Link } from 'react-router-dom';
import { SEVERITY_LABELS, STATUS_LABELS, formatDate } from '../utils/incidentLabels';
import { SeverityBadge, StatusBadge } from './Badges';
import { CountBars, TrendLine } from './LazyCharts';

function Widget({ title, wide = false, children }) {
  return (
    <section className={`card widget${wide ? ' widget-wide' : ''}`}>
      <h2>{title}</h2>
      {children}
    </section>
  );
}

function Stat({ label, value }) {
  return (
    <div className="card stat">
      <span className="stat-value">{value}</span>
      <span className="muted">{label}</span>
    </div>
  );
}

const total = (rows) => rows.reduce((sum, row) => sum + row.count, 0);
const labelled = (rows, labels) => rows.map(({ value, count }) => ({ label: labels[value], count }));

function IncidentList({ incidents, empty, detail }) {
  if (incidents.length === 0) return <p className="muted">{empty}</p>;
  return (
    <ul className="feed">
      {incidents.map((incident) => (
        <li key={incident._id}>
          <div className="badge-row">
            <Link to={`/incidents/${incident._id}`}>{incident.title}</Link>
            <SeverityBadge severity={incident.severity} />
            <StatusBadge status={incident.status} />
          </div>
          <span className="muted">
            {incident.team?.name} · {detail(incident)}
          </span>
        </li>
      ))}
    </ul>
  );
}

const reported = (incident) => `Reported ${formatDate(incident.createdAt)}`;
const resolved = (incident) => `Resolved ${formatDate(incident.resolvedAt)}`;

function ActivityList({ entries }) {
  if (entries.length === 0) return <p className="muted">Nothing has happened yet.</p>;
  return (
    <ul className="feed">
      {entries.map((entry) => (
        <li key={entry._id}>
          <div>{entry.text}</div>
          <span className="muted">
            {entry.incident && (
              <>
                <Link to={`/incidents/${entry.incident._id}`}>{entry.incident.title}</Link> ·{' '}
              </>
            )}
            {formatDate(entry.createdAt)}
          </span>
        </li>
      ))}
    </ul>
  );
}

// 90 minutes, 26 hours or 3.5 days, whichever reads best.
export function formatDuration(hours) {
  if (hours < 2) return `${Math.round(hours * 60)} min`;
  if (hours < 48) return `${Math.round(hours)} h`;
  return `${(hours / 24).toFixed(1)} days`;
}

function AdminWidgets({ totals, incidentsByTeam, roleChanges, recentActivity }) {
  return (
    <>
      <div className="stats widget-wide">
        <Stat label="Incidents" value={totals.incidents} />
        <Stat label="Unresolved" value={totals.unresolved} />
        <Stat label="Teams" value={totals.teams} />
        <Stat label="Active users" value={totals.users} />
      </div>
      <Widget title="Incidents by team" wide>
        {incidentsByTeam.length === 0 ? (
          <p className="muted">No teams yet.</p>
        ) : (
          <CountBars data={incidentsByTeam.map(({ team, count }) => ({ label: team.name, count }))} />
        )}
      </Widget>
      <Widget title="Recent role changes">
        <ActivityList entries={roleChanges} />
      </Widget>
      <Widget title="Recent activity">
        <ActivityList entries={recentActivity} />
      </Widget>
    </>
  );
}

function ManagerWidgets({ openBySeverity, meanTimeToResolve, trend, escalations }) {
  return (
    <>
      <Widget title={`Open incidents by severity (${total(openBySeverity)})`}>
        <CountBars data={labelled(openBySeverity, SEVERITY_LABELS)} />
      </Widget>
      <Widget title="Mean time to resolve">
        <table className="table">
          <thead>
            <tr>
              <th>Team</th>
              <th>Average</th>
              <th>Resolved</th>
            </tr>
          </thead>
          <tbody>
            {meanTimeToResolve.map(({ team, hours, resolved: count }) => (
              <tr key={team._id}>
                <td>{team.name}</td>
                <td>{hours === null ? '—' : formatDuration(hours)}</td>
                <td>{count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Widget>
      <Widget title={`Incidents reported in the last 30 days (${total(trend)})`} wide>
        <TrendLine data={trend} />
      </Widget>
      <Widget title="Escalations" wide>
        <IncidentList
          incidents={escalations}
          empty="No open escalations."
          detail={(i) => `Escalated to ${i.escalatedTo?.name ?? 'a deleted user'} ${formatDate(i.escalatedAt)}`}
        />
      </Widget>
    </>
  );
}

function TeamLeadWidgets({ workload, openByStatus, pendingApprovals, oldestUnresolved }) {
  return (
    <>
      <Widget title="Waiting for your approval" wide>
        <IncidentList incidents={pendingApprovals} empty="Nothing to approve." detail={reported} />
      </Widget>
      <Widget title="Open incidents per member">
        <CountBars data={workload.map(({ user, count }) => ({ label: user.name, count }))} />
      </Widget>
      <Widget title={`Open incidents by status (${total(openByStatus)})`}>
        <CountBars data={labelled(openByStatus, STATUS_LABELS)} />
      </Widget>
      <Widget title="Oldest unresolved" wide>
        <IncidentList incidents={oldestUnresolved} empty="Nothing unresolved." detail={reported} />
      </Widget>
    </>
  );
}

function SdeWidgets({ assigned, proposals, recentlyResolved }) {
  return (
    <>
      <Widget title="Assigned to me" wide>
        <IncidentList incidents={assigned} empty="Nothing is assigned to you." detail={reported} />
      </Widget>
      <Widget title="My proposals awaiting approval">
        <IncidentList incidents={proposals} empty="No proposals are waiting." detail={reported} />
      </Widget>
      <Widget title="My recently resolved">
        <IncidentList incidents={recentlyResolved} empty="Nothing resolved yet." detail={resolved} />
      </Widget>
    </>
  );
}

function ViewerWidgets({ byStatus, recentActivity }) {
  return (
    <>
      <Widget title={`Incidents by status (${total(byStatus)})`}>
        <CountBars data={labelled(byStatus, STATUS_LABELS)} />
      </Widget>
      <Widget title="Recent activity">
        <ActivityList entries={recentActivity} />
      </Widget>
    </>
  );
}

const WIDGETS = {
  admin: AdminWidgets,
  manager: ManagerWidgets,
  team_lead: TeamLeadWidgets,
  sde: SdeWidgets,
  viewer: ViewerWidgets,
};

// The widget set for the role the server answered with.
export default function DashboardWidgets({ role, widgets }) {
  const Widgets = WIDGETS[role];
  return <div className="dashboard">{Widgets && <Widgets {...widgets} />}</div>;
}
