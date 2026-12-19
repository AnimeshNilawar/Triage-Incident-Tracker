import { useCallback } from 'react';
import { listActivity } from '../api/incidents';
import useFeed from '../hooks/useFeed';
import { formatDate } from '../utils/incidentLabels';
import Feed from './Feed';

// Render with key={incident.currentVersion}, so a change made while the tab
// is open reloads it.
export default function TimelineTab({ incidentId }) {
  const feed = useFeed(useCallback((before) => listActivity(incidentId, { before }), [incidentId]));
  return (
    <div className="card">
      <h2>Timeline</h2>
      <Feed
        feed={feed}
        empty="Nothing has happened yet."
        renderItem={(entry) => (
          <li key={entry._id}>
            <div>
              {entry.text} <span className="muted">{formatDate(entry.createdAt)}</span>
            </div>
            {entry.note && <p className="plain-text feed-note">{entry.note}</p>}
          </li>
        )}
      />
    </div>
  );
}
