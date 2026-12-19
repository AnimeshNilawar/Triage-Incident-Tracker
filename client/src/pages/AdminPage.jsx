import { useCallback, useEffect, useState } from 'react';
import { changeGlobalRole, changeUserStatus, listUsers } from '../api/users';
import { useCan } from '../components/Can';
import { useToast } from '../components/Toast';
import { useAuth } from '../context/AuthContext';
import useDebouncedValue from '../hooks/useDebouncedValue';
import { ROLE_LABELS } from '../utils/permissions';
import NotFoundPage from './NotFoundPage';

const PAGE_SIZE = 20;

function UserRow({ person, isSelf, onChange }) {
  const [saving, setSaving] = useState(false);
  const run = async (change) => {
    setSaving(true);
    await onChange(change);
    setSaving(false);
  };

  const handleRole = (event) => {
    const globalRole = event.target.value;
    const question =
      globalRole === 'admin'
        ? `Make ${person.name} an admin? They will have full access to every team.`
        : `Remove admin rights from ${person.name}?`;
    if (!window.confirm(question)) return;
    run({
      request: () => changeGlobalRole(person._id, globalRole),
      done: `${person.name} is now ${globalRole === 'admin' ? 'an admin' : 'a member'}`,
    });
  };

  const handleStatus = () => {
    const isActive = !person.isActive;
    if (!isActive && !window.confirm(`Deactivate ${person.name}? They will be signed out at once.`)) return;
    run({
      request: () => changeUserStatus(person._id, isActive),
      done: `${person.name} ${isActive ? 'reactivated' : 'deactivated'}`,
    });
  };

  return (
    <tr>
      <td>
        {person.name}
        {isSelf && <span className="tag">You</span>}
      </td>
      <td className="muted">{person.email}</td>
      <td>
        {isSelf ? (
          ROLE_LABELS[person.globalRole]
        ) : (
          <select
            aria-label={`Global role for ${person.name}`}
            value={person.globalRole}
            disabled={saving}
            onChange={handleRole}
          >
            <option value="member">Member</option>
            <option value="admin">Admin</option>
          </select>
        )}
      </td>
      <td>{person.isActive ? 'Active' : <span className="muted">Deactivated</span>}</td>
      <td>
        {!isSelf && (
          <button
            type="button"
            className="btn btn-secondary btn-small"
            aria-label={`${person.isActive ? 'Deactivate' : 'Reactivate'} ${person.name}`}
            disabled={saving}
            onClick={handleStatus}
          >
            {person.isActive ? 'Deactivate' : 'Reactivate'}
          </button>
        )}
      </td>
    </tr>
  );
}

function UserTable() {
  const { user } = useAuth();
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const q = useDebouncedValue(query);

  // Returns a cancel function, so a slow response never replaces a newer one.
  const load = useCallback(() => {
    let cancelled = false;
    listUsers({ ...(q.trim() && { q: q.trim() }), page, limit: PAGE_SIZE })
      .then((data) => !cancelled && setResult(data))
      .catch((err) => !cancelled && toast.error(err.message));
    return () => {
      cancelled = true;
    };
  }, [q, page, toast]);
  useEffect(load, [load]);

  const handleChange = async ({ request, done }) => {
    try {
      const updated = await request();
      setResult((current) => ({
        ...current,
        items: current.items.map((u) => (u._id === updated._id ? updated : u)),
      }));
      toast.success(done);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const totalPages = result ? Math.max(1, Math.ceil(result.total / PAGE_SIZE)) : 1;
  return (
    <section>
      <h1>Users</h1>
      <div className="filters card">
        <input
          type="search"
          aria-label="Search users"
          placeholder="Search by name or email…"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setPage(1);
          }}
        />
      </div>
      {!result && <p className="muted">Loading…</p>}
      {result?.items.length === 0 && <div className="empty-state">No users match.</div>}
      {result?.items.length > 0 && (
        <>
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Global role</th>
                <th>Status</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {result.items.map((person) => (
                <UserRow
                  key={person._id}
                  person={person}
                  isSelf={person._id === user._id}
                  onChange={handleChange}
                />
              ))}
            </tbody>
          </table>
          <div className="pagination">
            <button
              type="button"
              className="btn btn-secondary btn-small"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </button>
            <span className="muted">
              Page {page} of {totalPages} · {result.total} users
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-small"
              disabled={page >= totalPages}
              onClick={() => setPage(page + 1)}
            >
              Next
            </button>
          </div>
        </>
      )}
    </section>
  );
}

// Everyone else sees the same page as for a wrong address.
export default function AdminPage() {
  const check = useCan();
  return check('manageUsers') ? <UserTable /> : <NotFoundPage />;
}
