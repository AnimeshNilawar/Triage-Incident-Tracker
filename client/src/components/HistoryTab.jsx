import { useCallback, useEffect, useState } from 'react';
import { diffVersions, getVersion, listHistory, revertIncident } from '../api/incidents';
import useFeed from '../hooks/useFeed';
import { FIELD_LABELS, formatDate, formatFieldValue } from '../utils/incidentLabels';
import ActionDialog from './ActionDialog';
import DiffView from './DiffView';
import Feed from './Feed';
import { MarkdownView } from './LazyMarkdown';
import Modal from './Modal';
import { useToast } from './Toast';

const LONG_TEXT_FIELDS = ['description', 'rootCause', 'resolutionNotes'];

function VersionDialog({ incidentId, version, onClose }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getVersion(incidentId, version)
      .then(setData)
      .catch((err) => setError(err.message));
  }, [incidentId, version]);

  return (
    <Modal title={`Version ${version}`} onClose={onClose}>
      {error && <div className="form-error">{error}</div>}
      {!data && !error && <p className="muted">Loading…</p>}
      {data && (
        <dl className="snapshot">
          {Object.entries(data.snapshot).map(([field, value]) => (
            <div key={field}>
              <dt>{FIELD_LABELS[field] ?? field}</dt>
              <dd>
                {LONG_TEXT_FIELDS.includes(field) ? (
                  <MarkdownView source={value} />
                ) : (
                  formatFieldValue(field, value)
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
      <button type="button" className="btn btn-secondary" onClick={onClose}>
        Close
      </button>
    </Modal>
  );
}

function Compare({ incidentId, range, currentVersion, onChange }) {
  const { from, to } = range;
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setError('');
    setResult(null);
    diffVersions(incidentId, { from, to })
      .then((diff) => !cancelled && setResult(diff))
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [incidentId, from, to]);

  const versions = Array.from({ length: currentVersion }, (_, i) => currentVersion - i);
  const picker = (label, key) => (
    <select
      aria-label={label}
      value={range[key]}
      onChange={(event) => onChange({ ...range, [key]: Number(event.target.value) })}
    >
      {versions.map((v) => (
        <option key={v} value={v}>
          Version {v}
        </option>
      ))}
    </select>
  );

  return (
    <div className="card">
      <h2>Compare versions</h2>
      <div className="compare-controls">
        {picker('From version', 'from')} <span>→</span> {picker('To version', 'to')}
      </div>
      {error && <div className="form-error">{error}</div>}
      {!result && !error && <p className="muted">Loading…</p>}
      {result && <DiffView diff={result} />}
    </div>
  );
}

// Every version of the incident: view one, compare any two, revert. Render
// with key={incident.currentVersion}, so a new version reloads the list.
export default function HistoryTab({ incident, canRevert, onChanged, onStale }) {
  const { _id: id, currentVersion } = incident;
  const toast = useToast();
  const feed = useFeed(useCallback((before) => listHistory(id, { before }), [id]));
  const [viewing, setViewing] = useState(null);
  const [reverting, setReverting] = useState(null);
  const [range, setRange] = useState(
    currentVersion > 1 ? { from: currentVersion - 1, to: currentVersion } : null
  );

  const revert = async ({ message }) => {
    try {
      const updated = await revertIncident(id, reverting, message);
      toast.success(`Reverted to version ${reverting}`);
      onChanged(updated);
    } catch (err) {
      if (err.status === 409) onStale();
      throw err;
    }
  };

  return (
    <>
      {range && (
        <Compare incidentId={id} range={range} currentVersion={currentVersion} onChange={setRange} />
      )}
      <div className="card">
        <h2>Versions</h2>
        <Feed
          feed={feed}
          empty="No versions recorded."
          renderItem={(revision) => (
            <li key={revision.version}>
              <div>
                <strong>v{revision.version}</strong> {revision.summary}
                {revision.version === currentVersion && <span className="tag">Current</span>}
              </div>
              <div className="muted">
                {revision.author?.name ?? 'A deleted user'} · {formatDate(revision.createdAt)}
              </div>
              {revision.message && revision.version > 1 && (
                <p className="plain-text feed-note">{revision.message}</p>
              )}
              <div className="form-actions feed-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-small"
                  aria-label={`View version ${revision.version}`}
                  onClick={() => setViewing(revision.version)}
                >
                  View
                </button>
                {revision.version > 1 && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-small"
                    aria-label={`Show what changed in version ${revision.version}`}
                    onClick={() => setRange({ from: revision.version - 1, to: revision.version })}
                  >
                    Changes
                  </button>
                )}
                {canRevert && revision.version !== currentVersion && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-small"
                    aria-label={`Revert to version ${revision.version}`}
                    onClick={() => setReverting(revision.version)}
                  >
                    Revert
                  </button>
                )}
              </div>
            </li>
          )}
        />
      </div>
      {viewing && <VersionDialog incidentId={id} version={viewing} onClose={() => setViewing(null)} />}
      {reverting && (
        <ActionDialog
          title={`Revert to version ${reverting}`}
          intro="This adds a new version with the earlier content. The status stays as it is, nothing is deleted, and people who can no longer be assigned are left out."
          fields={[{ name: 'message', label: 'Reason (optional)', max: 200 }]}
          onSubmit={revert}
          onClose={() => setReverting(null)}
        />
      )}
    </>
  );
}
