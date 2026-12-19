import { useState } from 'react';
import { toFieldErrors } from '../utils/formErrors';
import { tidyMarkdown } from '../utils/markdown';
import { MarkdownEditor } from './LazyMarkdown';
import Modal from './Modal';
import TextAreaField from './TextAreaField';

function validate(fields, values) {
  const errors = {};
  for (const { name, max, required } of fields) {
    const length = values[name].trim().length;
    if (required && length === 0) errors[name] = required;
    else if (max && length > max) errors[name] = `Must be at most ${max} characters`;
  }
  return errors;
}

function Field({ field, value, onChange, error }) {
  const { name, label, markdown, options } = field;
  if (markdown) {
    return <MarkdownEditor label={label} height={180} value={value} onChange={onChange} error={error} />;
  }
  if (options) {
    const id = `action-${name}`;
    return (
      <div className={`field${error ? ' has-error' : ''}`}>
        <label htmlFor={id}>{label}</label>
        <select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        {error && <span className="field-error">{error}</span>}
      </div>
    );
  }
  return (
    <TextAreaField label={label} value={value} onChange={(event) => onChange(event.target.value)} error={error} />
  );
}

// A dialog that collects an action's `fields`: { name, label, max?, required?,
// markdown?, options?, initial? }. `onSubmit` rejects when the server refuses,
// and the dialog stays open with the message so nothing typed is lost.
export default function ActionDialog({ title, intro, fields, onSubmit, onClose }) {
  const [initial] = useState(() => Object.fromEntries(fields.map((f) => [f.name, f.initial ?? ''])));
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
    const changed = fields.some(({ name, options }) => !options && values[name] !== initial[name]);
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
    <Modal title={title} onClose={close}>
      <form onSubmit={handleSubmit} noValidate>
        {intro && <p className="muted">{intro}</p>}
        {formError && (
          <div className="form-error" role="alert">
            {formError}
          </div>
        )}
        {fields.map((field) => (
          <Field
            key={field.name}
            field={field}
            value={values[field.name]}
            onChange={(next) => setField(field.name, next)}
            error={errors[field.name]}
          />
        ))}
        <div className="form-actions">
          <button type="submit" className="btn" disabled={saving}>
            {saving ? 'Saving…' : title}
          </button>
          <button type="button" className="btn btn-secondary" onClick={close} disabled={saving}>
            Cancel
          </button>
        </div>
      </form>
    </Modal>
  );
}
