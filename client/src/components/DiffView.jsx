import { FIELD_LABELS, formatFieldValue } from '../utils/incidentLabels';

const LINE_MARKS = { added: '+', removed: '−', same: ' ' };

// Splits each run of lines from the API so every line gets its own marker.
const toRows = (lines) =>
  lines.flatMap(({ type, text }) => text.replace(/\n$/, '').split('\n').map((line) => ({ type, line })));

function LineDiff({ lines }) {
  return (
    <div className="line-diff">
      {toRows(lines).map(({ type, line }, index) => (
        <div key={index} className={`line-${type}`}>
          <span className="line-mark" aria-label={type === 'same' ? undefined : type}>
            {LINE_MARKS[type]}
          </span>
          {line || ' '}
        </div>
      ))}
    </div>
  );
}

// What differs between two versions, as returned by the diff endpoint: short
// fields side by side, long text line by line.
export default function DiffView({ diff }) {
  const { from, to, changes } = diff;
  if (changes.length === 0) return <p className="muted">These versions are identical.</p>;
  return (
    <div className="diff">
      {changes.map((change) => (
        <section key={change.field}>
          <h3>{FIELD_LABELS[change.field] ?? change.field}</h3>
          {change.lines ? (
            <LineDiff lines={change.lines} />
          ) : (
            <div className="diff-sides">
              <div className="line-removed">
                <span className="muted">v{from.version}</span>
                {formatFieldValue(change.field, change.from)}
              </div>
              <div className="line-added">
                <span className="muted">v{to.version}</span>
                {formatFieldValue(change.field, change.to)}
              </div>
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
