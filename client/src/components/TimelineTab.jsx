import { useCallback } from 'react';
import {
  ArrowRight,
  MessageSquare,
  Pencil,
  Plus,
  RotateCcw,
  TriangleAlert,
  UserPlus,
} from 'lucide-react';
import { listActivity } from '../api/incidents';
import useFeed from '../hooks/useFeed';
import { formatDay, formatTime } from '../utils/incidentLabels';
import Feed from './Feed';

const ICONS = {
  created: Plus,
  commented: MessageSquare,
  reverted: RotateCcw,
  assigned: UserPlus,
  status_changed: ArrowRight,
  escalated: TriangleAlert,
};

// The sentence starts with the actor's name, which is set in bold.
function Sentence({ entry }) {
  const name = entry.actor?.name;
  if (!name || !entry.text.startsWith(name)) return entry.text;
  return (
    <>
      <strong>{name}</strong>
      {entry.text.slice(name.length)}
    </>
  );
}

// Render with key={incident.currentVersion}, so a change made while the tab
// is open reloads it.
export default function TimelineTab({ incidentId }) {
  const feed = useFeed(useCallback((before) => listActivity(incidentId, { before }), [incidentId]));
  return (
    <Feed
      feed={feed}
      className="timeline"
      empty="Nothing has happened yet."
      renderItem={(entry, index, entries) => {
        const Icon = ICONS[entry.type] ?? Pencil;
        const day = formatDay(entry.createdAt);
        const startsDay = index === 0 || day !== formatDay(entries[index - 1].createdAt);
        return (
          <li key={entry._id}>
            {startsDay && <h2 className="timeline-day">{day}</h2>}
            <div className="timeline-entry">
              <span className="timeline-icon" aria-hidden="true">
                <Icon size={14} />
              </span>
              <div>
                <Sentence entry={entry} />{' '}
                <time className="muted" dateTime={entry.createdAt}>
                  {formatTime(entry.createdAt)}
                </time>
                {entry.note && <p className="plain-text timeline-note">{entry.note}</p>}
              </div>
            </div>
          </li>
        );
      }}
    />
  );
}
