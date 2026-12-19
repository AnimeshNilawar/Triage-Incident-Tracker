const { VERSIONED_FIELDS } = require('../models/Incident');

// Stored values come back as ObjectIds, Dates or undefined; patches carry
// strings and nulls. Normalising both sides lets them be compared and stored
// in revisions as plain JSON.
function normalize(value) {
  if (value === undefined || value === null) return null;
  // Lists (assignees) are sets: sorted, so order alone is never a change.
  if (Array.isArray(value)) return Array.from(value, (item) => normalize(item)).sort();
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object' && value._bsontype === 'ObjectId') return value.toString();
  if (typeof value === 'object' && value._id) return value._id.toString();
  return value;
}

const isSame = (a, b) =>
  Array.isArray(a) && Array.isArray(b)
    ? a.length === b.length && a.every((item, i) => item === b[i])
    : a === b;

// The versioned fields of an incident, as plain values.
function pickVersioned(incident) {
  return Object.fromEntries(VERSIONED_FIELDS.map((field) => [field, normalize(incident[field])]));
}

// [{ field, from, to }] for every versioned field in `patch` whose value
// differs from the incident's. Fields absent from the patch are untouched.
function diffFields(incident, patch) {
  return VERSIONED_FIELDS.filter((field) => field in patch)
    .map((field) => ({ field, from: normalize(incident[field]), to: normalize(patch[field]) }))
    .filter(({ from, to }) => !isSame(from, to));
}

module.exports = { diffFields, pickVersioned, normalize };
