import { STATUS_LABELS, STATUSES } from '../utils/incidentLabels';

// How far along the workflow an incident is. Phones have no room for five
// labels, so there only the current one shows, above the bar.
export default function StatusSteps({ status }) {
  const current = STATUSES.indexOf(status);
  return (
    <div className="steps">
      <p className="steps-now" aria-hidden="true">
        <strong>{STATUS_LABELS[status]}</strong>{' '}
        <span className="muted">
          step {current + 1} of {STATUSES.length}
        </span>
      </p>
      <ol aria-label="Progress">
        {STATUSES.map((step, index) => (
          <li
            key={step}
            className={index <= current ? 'reached' : undefined}
            aria-current={index === current ? 'step' : undefined}
          >
            <span>{STATUS_LABELS[step]}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
