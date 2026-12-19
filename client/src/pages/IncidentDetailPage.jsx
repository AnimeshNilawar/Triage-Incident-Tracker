import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import AssigneesPanel from '../components/AssigneesPanel';
import { SeverityBadge } from '../components/Badges';
import { MarkdownView } from '../components/LazyMarkdown';
import CommentsTab from '../components/CommentsTab';
import EscalateAction from '../components/EscalateAction';
import HistoryTab from '../components/HistoryTab';
import StatusSteps from '../components/StatusSteps';
import TimeAgo from '../components/TimeAgo';
import TimelineTab from '../components/TimelineTab';
import { useToast } from '../components/Toast';
import WorkflowActions from '../components/WorkflowActions';
import { useAuth } from '../context/AuthContext';
import { useTeam } from '../context/TeamContext';
import { deleteIncident, getIncident } from '../api/incidents';
import { can, ROLE_LABELS } from '../utils/permissions';
import { formatDate } from '../utils/incidentLabels';
import { describeNextStep } from '../utils/workflow';

const TABS = { overview: 'Overview', comments: 'Comments', timeline: 'Timeline', history: 'History' };

function Overview({ incident }) {
  return (
    <>
      <article className="card">
        <h2>Description</h2>
        <MarkdownView source={incident.description} />
      </article>
      {incident.rootCause && (
        <article className="card">
          <h2>Root cause</h2>
          <MarkdownView source={incident.rootCause} />
        </article>
      )}
      {incident.resolutionNotes && (
        <article className="card">
          <h2>Resolution notes</h2>
          <MarkdownView source={incident.resolutionNotes} />
        </article>
      )}
    </>
  );
}

export default function IncidentDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { user } = useAuth();
  const { roleFor } = useTeam();
  const [incident, setIncident] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [params, setParams] = useSearchParams();
  const tab = Object.hasOwn(TABS, params.get('tab')) ? params.get('tab') : 'overview';

  const load = useCallback(() => {
    getIncident(id)
      .then(setIncident)
      .catch((err) => {
        if (err.status === 404 || err.status === 400) setNotFound(true);
        else toast.error(err.message);
      });
  }, [id, toast]);

  useEffect(load, [load]);

  if (notFound) {
    return (
      <div className="empty-state">
        Incident not found. <Link to="/incidents">Back to incidents</Link>
      </div>
    );
  }
  if (!incident) {
    return (
      <div role="status" aria-label="Loading incident">
        <div className="skeleton skeleton-stats" />
        <div className="skeleton skeleton-list" />
      </div>
    );
  }

  const role = roleFor(incident.team._id);
  const context = { user, role, incident };

  const handleDelete = async () => {
    if (!window.confirm(`Delete “${incident.title}” and its whole history? This cannot be undone.`)) return;
    try {
      await deleteIncident(incident._id);
      toast.success('Incident deleted');
      navigate('/incidents', { replace: true });
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <section>
      <Link to="/incidents" className="back-link">
        ← Incidents
      </Link>
      <div className="page-header incident-header">
        <div>
          <h1>{incident.title}</h1>
          <div className="badge-row">
            <SeverityBadge severity={incident.severity} status={incident.status} />
            <span className="muted">
              {incident.service} · reported by {incident.createdBy?.name ?? 'a deleted user'}{' '}
              <TimeAgo date={incident.createdAt} />
            </span>
          </div>
        </div>
        <div className="form-actions">
          <EscalateAction context={context} onChanged={setIncident} />
          {can('editIncident', context) && (
            <Link to={`/incidents/${incident._id}/edit`} className="btn btn-secondary">
              Edit
            </Link>
          )}
        </div>
      </div>

      <div className="progress">
        <StatusSteps status={incident.status} />
        <div className="next-step">
          <p>{describeNextStep(context)}</p>
          <div className="form-actions">
            <WorkflowActions context={context} onChanged={setIncident} onStale={load} />
          </div>
        </div>
      </div>

      <div className="detail-grid">
        <div>
          <nav className="tabs" aria-label="Incident sections">
            {Object.entries(TABS).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-current={tab === key ? 'page' : undefined}
                onClick={() => setParams(key === 'overview' ? {} : { tab: key }, { replace: true })}
              >
                {label}
              </button>
            ))}
          </nav>
          {tab === 'overview' && <Overview incident={incident} />}
          {tab === 'comments' && (
            <CommentsTab key={incident._id} incidentId={incident._id} canComment={can('comment', context)} />
          )}
          {tab === 'timeline' && (
            <TimelineTab key={`${incident._id}-${incident.currentVersion}`} incidentId={incident._id} />
          )}
          {tab === 'history' && (
            <HistoryTab
              key={`${incident._id}-${incident.currentVersion}`}
              incident={incident}
              canRevert={can('revertIncident', context)}
              onChanged={setIncident}
              onStale={load}
            />
          )}
        </div>

        <aside className="card detail-meta">
          <AssigneesPanel
            key={incident.assignees.map((a) => a._id).join()}
            incident={incident}
            canAssign={can('assignIncident', context)}
            onAssigned={setIncident}
          />
          <dl>
            <dt>Team</dt>
            <dd>{incident.team.name}</dd>
            {role && (
              <>
                <dt>Your role</dt>
                <dd>{ROLE_LABELS[role]}</dd>
              </>
            )}
            {incident.escalatedTo && (
              <>
                <dt>Escalated to</dt>
                <dd>
                  {incident.escalatedTo.name}, <TimeAgo date={incident.escalatedAt} />
                </dd>
              </>
            )}
            {incident.resolvedAt && (
              <>
                <dt>Resolved</dt>
                <dd>
                  <TimeAgo date={incident.resolvedAt} />
                  {incident.resolvedBy && `, approved by ${incident.resolvedBy.name}`}
                </dd>
              </>
            )}
            <dt>Created</dt>
            <dd>{formatDate(incident.createdAt)}</dd>
            <dt>Updated</dt>
            <dd>{formatDate(incident.updatedAt)}</dd>
            <dt>Version</dt>
            <dd>{incident.currentVersion}</dd>
          </dl>
          {can('deleteIncident', context) && (
            <button type="button" className="link-btn link-danger" onClick={handleDelete}>
              Delete incident
            </button>
          )}
        </aside>
      </div>
    </section>
  );
}
