import { useState } from 'react';
import { escalateIncident } from '../api/incidents';
import { getTeam } from '../api/teams';
import { can } from '../utils/permissions';
import ActionDialog from './ActionDialog';
import { useToast } from './Toast';

const UNRESOLVED = ['open', 'investigating', 'resolution_proposed'];

// Asks a manager of the team to step in. Offered on unresolved critical
// incidents, to the roles that may escalate.
export default function EscalateAction({ context, onChanged }) {
  const { incident } = context;
  const toast = useToast();
  const [managers, setManagers] = useState(null);
  const [loading, setLoading] = useState(false);

  const offered =
    incident.severity === 'critical' &&
    UNRESOLVED.includes(incident.status) &&
    can('escalateIncident', context);

  const open = async () => {
    setLoading(true);
    try {
      const { members } = await getTeam(incident.team._id);
      const found = members.filter(
        (m) => m.role === 'manager' && m.user.isActive !== false && m.user._id !== incident.escalatedTo?._id
      );
      if (found.length > 0) setManagers(found.map((m) => m.user));
      else {
        toast.info(
          incident.escalatedTo
            ? 'This team has no other manager to escalate to'
            : 'This team has no manager to escalate to'
        );
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  const submit = async (body) => {
    const updated = await escalateIncident(incident._id, body);
    setManagers(null);
    toast.success(`Escalated to ${updated.escalatedTo.name}`);
    onChanged(updated);
  };

  if (!offered) return null;
  return (
    <>
      <button type="button" className="btn btn-secondary" disabled={loading} onClick={open}>
        Escalate
      </button>
      {managers && (
        <ActionDialog
          title="Escalate incident"
          fields={[
            {
              name: 'managerEmail',
              label: 'Manager',
              options: managers.map((m) => ({ value: m.email, label: `${m.name} (${m.email})` })),
              initial: managers[0].email,
            },
            { name: 'reason', label: 'Reason (optional)', max: 500 },
          ]}
          onSubmit={submit}
          onClose={() => setManagers(null)}
        />
      )}
    </>
  );
}
