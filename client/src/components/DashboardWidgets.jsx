import { createContext, useContext } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTeam } from '../context/TeamContext';
import { SEVERITY_LABELS, STATUS_LABELS } from '../utils/incidentLabels';
import Avatar from './Avatar';
import { SeverityBadge, StatusBadge } from './Badges';
import { CountBars, TrendLine } from './LazyCharts';
import Stat from './Stat';
import TimeAgo from './TimeAgo';
import WorkflowActions from './WorkflowActions';

// The server sends at most this many incidents per list.
const LIST_SIZE = 10;

// How the incident list is narrowed to the same teams as the dashboard, for
// links from the numbers. Null when no filter matches those teams exactly.
const ListScope = createContext(null);

function useListLink() {
  const scope = useContext(ListScope);
  return (filters) => scope && `/incidents?${new URLSearchParams({ ...scope, ...filters })}`;
}

// A titled group. Only `boxed` ones get a card: work waiting for a decision.
function Widget({ title, count, boxed = false, children }) {
  return (
    <section className={`widget${boxed ? ' card' : ''}`}>
      <h2>
        {title}
        {count ? <span className="widget-count">{count}</span> : null}
      </h2>
      {children}
    </section>
  );
}

const Stats = ({ children }) => <div className="stats">{children}</div>;
const Main = ({ children }) => <div className="dashboard-main">{children}</div>;
const Side = ({ children }) => <div className="dashboard-side">{children}</div>;
const Empty = ({ children }) => <p className="muted empty-text">{children}</p>;

const total = (rows) => rows.reduce((sum, row) => sum + row.count, 0);
const countOf = (rows, value) => rows.find((row) => row.value === value)?.count ?? 0;
const listCount = (list) => (list.length >= LIST_SIZE ? `${LIST_SIZE}+` : list.length);
// `children` is an optional function giving the actions for an incident.
function IncidentList({ incidents, empty, detail, children }) {
  if (incidents.length === 0) return <Empty>{empty}</Empty>;
  return (
    <ul className="feed">
      {incidents.map((incident) => (
        <li key={incident._id} className="incident-row">
          <div className="incident-row-text">
            <div className="badge-row">
              <Link to={`/incidents/${incident._id}`}>{incident.title}</Link>
              <SeverityBadge severity={incident.severity} status={incident.status} />
              <StatusBadge status={incident.status} />
            </div>
            <span className="muted">
              {incident.team?.name} · {detail(incident)}
            </span>
            {incident.rootCause && (
              <p className="root-cause">
                <strong>Root cause:</strong> {incident.rootCause.replace(/[*`#>]/g, '')}
              </p>
            )}
          </div>
          {children?.(incident)}
        </li>
      ))}
    </ul>
  );
}

const reported = (incident) => (
  <>
    Reported <TimeAgo date={incident.createdAt} />
  </>
);
const resolved = (incident) => (
  <>
    Resolved <TimeAgo date={incident.resolvedAt} />
  </>
);

function ActivityList({ entries }) {
  if (entries.length === 0) return <Empty>Nothing has happened yet.</Empty>;
  return (
    <ul className="feed">
      {entries.map((entry) => (
        <li key={entry._id} className="activity">
          <div>{entry.text}</div>
          <span className="muted">
            {entry.incident && (
              <>
                <Link to={`/incidents/${entry.incident._id}`}>{entry.incident.title}</Link> ·{' '}
              </>
            )}
            <TimeAgo date={entry.createdAt} />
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
  const listLink = useListLink();
  return (
    <>
      <Stats>
        <Stat main label="unresolved" value={totals.unresolved} to={listLink({ status: 'unresolved' })} />
        <Stat label="incidents in total" value={totals.incidents} to={listLink({})} />
        <Stat label="teams" value={totals.teams} to="/teams" />
        <Stat label="active users" value={totals.users} to="/admin" />
      </Stats>
      <Main>
        <Widget title="Recent activity">
          <ActivityList entries={recentActivity} />
        </Widget>
      </Main>
      <Side>
        <Widget title="Incidents by team">
          {incidentsByTeam.length === 0 ? (
            <Empty>No teams yet. Create the first one under Teams.</Empty>
          ) : (
            <CountBars data={incidentsByTeam.map(({ team, count }) => ({ label: team.name, count }))} />
          )}
        </Widget>
        <Widget title="Recent role changes">
          <ActivityList entries={roleChanges} />
        </Widget>
      </Side>
    </>
  );
}

// Over every resolved incident, so a busy team weighs more than a quiet one.
export function overallMean(rows) {
  const count = rows.reduce((sum, row) => sum + row.resolved, 0);
  return count === 0 ? null : rows.reduce((sum, row) => sum + (row.hours ?? 0) * row.resolved, 0) / count;
}

function ManagerWidgets({ openBySeverity, meanTimeToResolve, trend, escalations }) {
  const listLink = useListLink();
  const mean = overallMean(meanTimeToResolve);
  const critical = countOf(openBySeverity, 'critical');
  return (
    <>
      <Stats>
        <Stat main label="unresolved" value={total(openBySeverity)} to={listLink({ status: 'unresolved' })} />
        <Stat
          label="critical"
          value={critical}
          alert={critical > 0}
          to={listLink({ status: 'unresolved', severity: 'critical' })}
        />
        <Stat label="average time to resolve" value={mean === null ? '—' : formatDuration(mean)} />
      </Stats>
      <Main>
        <Widget title="Escalations" count={listCount(escalations)} boxed={escalations.length > 0}>
          <IncidentList
            incidents={escalations}
            empty="No open escalations."
            detail={(i) => (
              <>
                Escalated to {i.escalatedTo?.name ?? 'a deleted user'} <TimeAgo date={i.escalatedAt} />
              </>
            )}
          />
        </Widget>
        <Widget title="Reported in the last 30 days" count={total(trend)}>
          <TrendLine data={trend} />
        </Widget>
      </Main>
      <Side>
        <Widget title="Unresolved by severity">
          <CountBars
            data={openBySeverity.map(({ value, count }) => ({
              label: SEVERITY_LABELS[value],
              count,
              color: value === 'critical' ? 'var(--danger)' : undefined,
            }))}
          />
        </Widget>
        <Widget title="Time to resolve by team">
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
      </Side>
    </>
  );
}

// Who is carrying how much, with people as faces rather than axis labels.
function Workload({ rows }) {
  const most = Math.max(1, ...rows.map((row) => row.count));
  return (
    <ul className="workload">
      {rows.map(({ user, count }) => (
        <li key={user._id}>
          <Avatar name={user.name} />
          <span className="workload-name">{user.name}</span>
          <span className="workload-track" aria-hidden="true">
            <span style={{ width: `${(count / most) * 100}%` }} />
          </span>
          <span className="workload-count">{count}</span>
        </li>
      ))}
    </ul>
  );
}

function TeamLeadWidgets({ workload, openByStatus, pendingApprovals, oldestUnresolved, onChanged }) {
  const { user } = useAuth();
  const { roleFor } = useTeam();
  const listLink = useListLink();
  return (
    <>
      <Stats>
        <Stat main label="unresolved" value={total(openByStatus)} to={listLink({ status: 'unresolved' })} />
        <Stat label="not started" value={countOf(openByStatus, 'open')} to={listLink({ status: 'open' })} />
        <Stat
          label="being investigated"
          value={countOf(openByStatus, 'investigating')}
          to={listLink({ status: 'investigating' })}
        />
        <Stat
          label="awaiting approval"
          value={countOf(openByStatus, 'resolution_proposed')}
          to={listLink({ status: 'resolution_proposed' })}
        />
      </Stats>
      <Main>
        <Widget title="Waiting for your approval" boxed={pendingApprovals.length > 0}>
          <IncidentList
            incidents={pendingApprovals}
            empty="Nothing to approve. Proposed fixes from your team show up here."
            detail={reported}
          >
            {(incident) => (
              <div className="form-actions">
                <WorkflowActions
                  context={{ user, role: roleFor(incident.team._id), incident }}
                  onChanged={onChanged}
                  onStale={onChanged}
                />
              </div>
            )}
          </IncidentList>
        </Widget>
        <Widget title="Oldest unresolved">
          <IncidentList incidents={oldestUnresolved} empty="Nothing unresolved." detail={reported} />
        </Widget>
      </Main>
      <Side>
        <Widget title="Unresolved per person">
          <Workload rows={workload} />
        </Widget>
      </Side>
    </>
  );
}

function SdeWidgets({ assigned, proposals, recentlyResolved }) {
  const listLink = useListLink();
  const all = listLink({ status: 'unresolved', assignee: 'me' });
  return (
    <>
      <Main>
        <Widget title="Assigned to you" count={listCount(assigned)}>
          <IncidentList
            incidents={assigned}
            empty="Nothing is assigned to you. Your Team Lead assigns incidents."
            detail={reported}
          />
          {assigned.length >= LIST_SIZE && all && <Link to={all}>See all</Link>}
        </Widget>
      </Main>
      <Side>
        <Widget title="Your fixes awaiting approval" count={listCount(proposals)}>
          <IncidentList incidents={proposals} empty="None right now." detail={reported} />
        </Widget>
        <Widget title="Recently resolved">
          <IncidentList incidents={recentlyResolved} empty="Nothing resolved yet." detail={resolved} />
        </Widget>
      </Side>
    </>
  );
}

function ViewerWidgets({ byStatus, recentActivity }) {
  const listLink = useListLink();
  return (
    <>
      <Stats>
        {byStatus.map(({ value, count }, index) => (
          <Stat
            key={value}
            main={index === 0}
            label={STATUS_LABELS[value].toLowerCase()}
            value={count}
            to={listLink({ status: value })}
          />
        ))}
      </Stats>
      <Main>
        <Widget title="Recent activity">
          <ActivityList entries={recentActivity} />
        </Widget>
      </Main>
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

// The widget set for the role the server answered with. `listScope` is the
// incident list filter matching this view, and `onChanged` reloads it.
export default function DashboardWidgets({ role, widgets, listScope, onChanged }) {
  const Widgets = WIDGETS[role];
  return (
    <ListScope.Provider value={listScope}>
      <div className="dashboard">{Widgets && <Widgets {...widgets} onChanged={onChanged} />}</div>
    </ListScope.Provider>
  );
}
