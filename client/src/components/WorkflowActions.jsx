import { useState } from 'react';
import { transitionIncident } from '../api/incidents';
import { availableActions } from '../utils/workflow';
import ActionDialog from './ActionDialog';
import { useToast } from './Toast';

// Buttons for the status moves the user can make now. `onStale` reloads the
// incident when the server refused because someone else changed it first.
export default function WorkflowActions({ context, onChanged, onStale }) {
  const { incident } = context;
  const toast = useToast();
  const [dialogAction, setDialogAction] = useState(null);
  const [saving, setSaving] = useState(false);

  const run = async (action, body) => {
    try {
      const updated = await transitionIncident(incident._id, action.path, body);
      setDialogAction(null);
      toast.success(action.done);
      onChanged(updated);
    } catch (err) {
      if (err.status === 409 || err.status === 422) onStale();
      throw err;
    }
  };

  const handleClick = async (action) => {
    if (action.fields) {
      // A rejected proposal is prefilled, so it can be revised.
      const fields = action.fields.map((f) => ({ ...f, initial: incident[f.name] }));
      setDialogAction({ ...action, fields });
      return;
    }
    setSaving(true);
    try {
      await run(action);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      {availableActions(context).map((action) => (
        <button
          key={action.path}
          type="button"
          className={`btn${action.secondary ? ' btn-secondary' : ''}`}
          disabled={saving}
          onClick={() => handleClick(action)}
        >
          {action.label}
        </button>
      ))}
      {dialogAction && (
        <ActionDialog
          title={dialogAction.title ?? dialogAction.label}
          fields={dialogAction.fields}
          onSubmit={(body) => run(dialogAction, body)}
          onClose={() => setDialogAction(null)}
        />
      )}
    </>
  );
}
