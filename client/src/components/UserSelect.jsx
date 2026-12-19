import { useEffect, useId, useState } from 'react';
import { listUsers } from '../api/users';

const MAX_USERS = 100;

// A labelled <select> of active users, minus any ids in `exclude`.
export default function UserSelect({ label, value, onChange, exclude = [], error, name = 'userId' }) {
  const id = useId();
  const [users, setUsers] = useState([]);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let cancelled = false;
    listUsers({ limit: MAX_USERS })
      .then((result) => !cancelled && setUsers(result.items))
      .catch((err) => !cancelled && setLoadError(err.message));
    return () => {
      cancelled = true;
    };
  }, []);

  const excluded = new Set(exclude.map(String));
  const options = users.filter((u) => !excluded.has(String(u._id)) && u.isActive !== false);

  return (
    <div className={`field${error || loadError ? ' has-error' : ''}`}>
      <label htmlFor={id}>{label}</label>
      <select id={id} name={name} value={value} onChange={onChange}>
        <option value="">Choose a person…</option>
        {options.map((u) => (
          <option key={u._id} value={u._id}>
            {u.name} ({u.email})
          </option>
        ))}
      </select>
      {(error || loadError) && <span className="field-error">{error || loadError}</span>}
    </div>
  );
}
