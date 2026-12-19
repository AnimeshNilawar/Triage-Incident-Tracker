import { useEffect, useId, useMemo, useState } from 'react';
import { getTeam } from '../api/teams';
import { ROLE_LABELS } from '../utils/permissions';

const ASSIGNABLE_ROLES = ['manager', 'team_lead', 'sde'];
const MAX_OPTIONS = 8;
// Same limit as the server.
const MAX_ASSIGNEES = 10;

const matches = (member, query) => {
  const q = query.trim().toLowerCase();
  return !q || member.user.name.toLowerCase().includes(q) || member.user.email.toLowerCase().includes(q);
};

// Search the incident's team by name or email and pick who to assign; the
// people picked show as removable chips. Viewers are left out because they
// cannot work incidents. Reports the full list of emails through onChange.
export default function AssigneePicker({ teamId, selectedEmails, onChange, label = 'Assignees', error }) {
  const id = useId();
  const listId = `${id}-list`;
  const [members, setMembers] = useState([]);
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (!teamId) return undefined;
    let cancelled = false;
    getTeam(teamId)
      .then((team) => {
        if (cancelled) return;
        setMembers(
          team.members.filter((m) => ASSIGNABLE_ROLES.includes(m.role) && m.user.isActive !== false)
        );
      })
      .catch((err) => !cancelled && setLoadError(err.message));
    return () => {
      cancelled = true;
    };
  }, [teamId]);

  const options = useMemo(
    () =>
      members
        .filter((m) => !selectedEmails.includes(m.user.email) && matches(m, query))
        .slice(0, MAX_OPTIONS),
    [members, selectedEmails, query]
  );
  const isFull = selectedEmails.length >= MAX_ASSIGNEES;
  const nameOf = (email) => members.find((m) => m.user.email === email)?.user.name ?? email;

  const choose = (member) => {
    onChange([...selectedEmails, member.user.email]);
    setQuery('');
    setActive(0);
    setOpen(false);
  };

  const handleKeyDown = (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      if (open) setActive((i) => Math.max(0, Math.min(i + 1, options.length - 1)));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (event.key === 'Enter' && open && options[active]) {
      event.preventDefault();
      choose(options[active]);
    } else if (event.key === 'Escape') {
      setOpen(false);
    }
  };

  const shownError = error || loadError;

  return (
    <div className={`field assignee-picker${shownError ? ' has-error' : ''}`}>
      <label htmlFor={id}>{label}</label>
      {selectedEmails.length > 0 && (
        <ul className="chips" aria-label="Selected assignees">
          {selectedEmails.map((email) => (
            <li key={email} className="chip" title={email}>
              {nameOf(email)}
              <button
                type="button"
                aria-label={`Remove ${nameOf(email)}`}
                onClick={() => onChange(selectedEmails.filter((e) => e !== email))}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="combobox">
        <input
          id={id}
          type="text"
          role="combobox"
          autoComplete="off"
          placeholder={isFull ? `At most ${MAX_ASSIGNEES} assignees` : 'Search by name or email…'}
          disabled={isFull}
          aria-expanded={open}
          aria-controls={listId}
          aria-invalid={Boolean(shownError)}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          // Picking someone closes the list but keeps focus, so a click reopens it.
          onClick={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={handleKeyDown}
        />
        {open && !isFull && (
          <ul id={listId} role="listbox" className="combobox-options">
            {options.length === 0 && <li className="muted combobox-empty">No team member matches</li>}
            {options.map((member, index) => (
              <li
                key={member._id}
                role="option"
                aria-selected={index === active}
                className={index === active ? 'active' : undefined}
                // mousedown fires before the input's blur closes the list.
                onMouseDown={(event) => {
                  event.preventDefault();
                  choose(member);
                }}
                onMouseEnter={() => setActive(index)}
              >
                <span>
                  <strong>{member.user.name}</strong> <span className="muted">{member.user.email}</span>
                </span>
                <span className="tag">{ROLE_LABELS[member.role]}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {shownError && <span className="field-error">{shownError}</span>}
    </div>
  );
}
