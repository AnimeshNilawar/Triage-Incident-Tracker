import { useState } from 'react';
import { transitionIncident } from '../api/incidents';
import { toFieldErrors } from '../utils/formErrors';
import { tidyMarkdown } from '../utils/markdown';
import { availableActions } from '../utils/workflow';
import { MarkdownEditor } from './LazyMarkdown';
import Modal from './Modal';
import TextAreaField from './TextAreaField';
import { useToast } from './Toast';

function validate(fields, values) {
  const errors = {};
  for (const { name, max, required } of fields) {
    const length = values[name].trim().length;
    if (required && length === 0) errors[name] = required;
    else if (length > max) errors[name] = `Must be at most ${max} characters`;
  }
  return errors;
}

// Collects an action's input. `onSubmit` rejects when the server refuses, and
// the dialog stays open with the message so nothing typed is lost.
function ActionDialog({ action, incident, onSubmit, onClose }) {
  const { fields } = action;
  // A rejected proposal is prefilled, so it can be revised.
  const [initial] = useState(() =>
    Object.fromEntries(fields.map(({ name }) => [name, incident[name] ?? '']))
  );
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const setField = (name, value) => {
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: undefined }));
  };

  const close = () => {
    if (saving) return;
    const changed = fields.some(({ name }) => values[name] !== initial[name]);
    if (changed && !window.confirm('Discard what you have written?')) return;
    onClose();
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const clientErrors = validate(fields, values);
    setErrors(clientErrors);
    setFormError('');
    if (Object.keys(clientErrors).length > 0) return;

    setSaving(true);
    try {
      await onSubmit(
        Object.fromEntries(
          fields.map(({ name, markdown }) => [name, markdown ? tidyMarkdown(values[name]) : values[name].trim()])
        )
      );
    } catch (err) {
      const fieldErrors = toFieldErrors(err.errors);
      setErrors(fieldErrors);
      if (Object.keys(fieldErrors).length === 0) setFormError(err.message);
      setSaving(false);
    }
  };

  return (
    <Modal title={action.title ?? action.label} onClose={close}>
      <form onSubmit={handleSubmit} noValidate>
        {formError && (
          <div className="form-error" role="alert">
            {formError}
          </div>
        )}
        {fields.map(({ name, label, markdown }) =>
          markdown ? (
            <MarkdownEditor
              key={name}
              label={label}
              height={180}
              value={values[name]}
              onChange={(next) => setField(name, next)}
              error={errors[name]}
            />
          ) : (
            <TextAreaField
              key={name}
              label={label}
              value={values[name]}
              onChange={(event) => setField(name, event.target.value)}
              error={errors[name]}
            />
          )
        )}
        <div className="form-actions">
          <button type="submit" className="btn" disabled={saving}>
            {saving ? 'Saving…' : action.title ?? action.label}
          </button>
          <button type="button" className="btn btn-secondary" onClick={close} disabled={saving}>
            Cancel
          </button>
        </div>
      </form>
    </Modal>
  );
}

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
      setDialogAction(action);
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
          action={dialogAction}
          incident={incident}
          onSubmit={(body) => run(dialogAction, body)}
          onClose={() => setDialogAction(null)}
        />
      )}
    </>
  );
}
