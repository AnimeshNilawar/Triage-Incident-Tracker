import { Link } from 'react-router-dom';

// One number in the summary line. With `to`, it opens the matching list.
// `main` is the number to read first, `alert` one that needs attention.
export default function Stat({ label, value, to, main = false, alert = false }) {
  const className = `stat${main ? ' stat-main' : ''}${alert ? ' stat-alert' : ''}`;
  const content = (
    <>
      <span className="stat-value">{value}</span> <span className="stat-label">{label}</span>
    </>
  );
  return to ? (
    <Link to={to} className={className}>
      {content}
    </Link>
  ) : (
    <div className={className}>{content}</div>
  );
}
