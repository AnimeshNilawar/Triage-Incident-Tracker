import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useCan } from '../components/Can';
import FormField from '../components/FormField';
import { useToast } from '../components/Toast';
import { useAuth } from '../context/AuthContext';
import { addMember, changeMemberRole, getTeam, removeMember } from '../api/teams';
import { ROLE_LABELS, TEAM_ROLES } from '../utils/permissions';
import { toFieldErrors } from '../utils/formErrors';

function RoleSelect({ value, onChange, canAssignManager, label, disabled }) {
  return (
    <select aria-label={label} value={value} onChange={onChange} disabled={disabled}>
      {TEAM_ROLES.map((role) => (
        <option key={role} value={role} disabled={role === 'manager' && !canAssignManager}>
          {ROLE_LABELS[role]}
        </option>
      ))}
    </select>
  );
}

function AddMemberForm({ teamId, canAssignManager, onAdded }) {
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('sde');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!email.trim()) {
      setErrors({ email: 'Enter the email of the person to add' });
      return;
    }
    setSaving(true);
    try {
      const member = await addMember(teamId, { email: email.trim(), role });
      toast.success(`${member.user.name} added as ${ROLE_LABELS[role]}`);
      setEmail('');
      setErrors({});
      onAdded(member);
    } catch (err) {
      const fieldErrors = toFieldErrors(err.errors);
      setErrors(fieldErrors);
      if (Object.keys(fieldErrors).length === 0) toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="card inline-form" onSubmit={handleSubmit} noValidate>
      <FormField
        label="Add a member by email"
        name="email"
        type="email"
        placeholder="name@company.com"
        value={email}
        error={errors.email}
        onChange={(event) => {
          setEmail(event.target.value);
          setErrors({});
        }}
      />
      <div className="field">
        <label htmlFor="new-member-role">Role</label>
        <select id="new-member-role" value={role} onChange={(event) => setRole(event.target.value)}>
          {TEAM_ROLES.map((r) => (
            <option key={r} value={r} disabled={r === 'manager' && !canAssignManager}>
              {ROLE_LABELS[r]}
            </option>
          ))}
        </select>
      </div>
      <button type="submit" className="btn" disabled={saving}>
        {saving ? 'Adding…' : 'Add member'}
      </button>
    </form>
  );
}

export default function TeamDetailPage() {
  const { id } = useParams();
  const { user, refresh } = useAuth();
  const check = useCan();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [notFound, setNotFound] = useState(false);

  const load = useCallback(() => {
    getTeam(id)
      .then(setData)
      .catch((err) => {
        if (err.status === 404 || err.status === 400) setNotFound(true);
        else toast.error(err.message);
      });
  }, [id, toast]);

  useEffect(load, [load]);

  if (notFound) {
    return (
      <div className="empty-state">
        Team not found. <Link to="/teams">Back to teams</Link>
      </div>
    );
  }
  if (!data) return <p className="muted">Loading…</p>;

  const { team, members, myRole } = data;
  const canManage = check('manageMembers', { role: myRole });
  const canAssignManager = check('assignManagerRole', { role: myRole });

  // Changes to your own membership change what you can see, so reload the
  // session as well as the team.
  const afterChange = async (memberUserId) => {
    if (String(memberUserId) === String(user._id)) await refresh();
    load();
  };

  const handleRoleChange = async (member, role) => {
    try {
      await changeMemberRole(team._id, member.user._id, role);
      toast.success(`${member.user.name} is now ${ROLE_LABELS[role]}`);
      await afterChange(member.user._id);
    } catch (err) {
      toast.error(err.message);
      load();
    }
  };

  const handleRemove = async (member) => {
    if (!window.confirm(`Remove ${member.user.name} from ${team.name}?`)) return;
    try {
      await removeMember(team._id, member.user._id);
      toast.success(`${member.user.name} removed from ${team.name}`);
      await afterChange(member.user._id);
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <section>
      <p>
        <Link to="/teams">← Teams</Link>
      </p>
      <div className="page-header">
        <div>
          <h1>{team.name}</h1>
          {team.description && <p className="muted">{team.description}</p>}
        </div>
        {myRole && <span className="tag">You: {ROLE_LABELS[myRole]}</span>}
      </div>

      {canManage && (
        <AddMemberForm
          teamId={team._id}
          canAssignManager={canAssignManager}
          onAdded={(member) => afterChange(member.user._id)}
        />
      )}

      <table className="table">
        <thead>
          <tr>
            <th>Name</th>
            <th>Email</th>
            <th>Role</th>
            <th>Joined</th>
            {canManage && <th aria-label="Actions" />}
          </tr>
        </thead>
        <tbody>
          {members.map((member) => {
            // Only admins may change or remove a Manager.
            const editable = canManage && (member.role !== 'manager' || canAssignManager);
            return (
              <tr key={member._id}>
                <td>{member.user.name}</td>
                <td className="muted">{member.user.email}</td>
                <td>
                  {editable ? (
                    <RoleSelect
                      label={`Role for ${member.user.name}`}
                      value={member.role}
                      canAssignManager={canAssignManager}
                      onChange={(event) => handleRoleChange(member, event.target.value)}
                    />
                  ) : (
                    ROLE_LABELS[member.role]
                  )}
                </td>
                <td className="muted">{new Date(member.joinedAt).toLocaleDateString()}</td>
                {canManage && (
                  <td>
                    {editable && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-small"
                        onClick={() => handleRemove(member)}
                      >
                        Remove
                      </button>
                    )}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
