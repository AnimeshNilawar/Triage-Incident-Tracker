import { formatDate, timeAgo } from '../utils/incidentLabels';

// "2h ago", with the exact time on hover.
export default function TimeAgo({ date }) {
  if (!date) return '—';
  return (
    <time dateTime={date} title={formatDate(date)}>
      {timeAgo(date)}
    </time>
  );
}
