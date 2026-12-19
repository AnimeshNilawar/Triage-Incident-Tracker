const mongoose = require('mongoose');

const SEVERITIES = ['low', 'medium', 'high', 'critical'];
const STATUSES = ['open', 'investigating', 'resolution_proposed', 'resolved', 'closed'];
const MAX_ASSIGNEES = 10;

// Fields whose every change is recorded as a revision. Comments are not
// versioned; they are an append-only log of their own.
const VERSIONED_FIELDS = [
  'title',
  'description',
  'severity',
  'status',
  'assignees',
  'service',
  'team',
  'rootCause',
  'resolutionNotes',
];

const { ObjectId } = mongoose.Schema.Types;

const incidentSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, minlength: 3, maxlength: 120 },
    // Markdown, rendered sanitized on the client.
    description: { type: String, required: true, trim: true, maxlength: 5000 },
    severity: { type: String, enum: SEVERITIES, default: 'medium' },
    status: { type: String, enum: STATUSES, default: 'open' },
    service: { type: String, required: true, trim: true, maxlength: 60 },
    team: { type: ObjectId, ref: 'Team', required: true },
    // Everyone working the incident. All assignees are equal; there is no owner.
    assignees: [{ type: ObjectId, ref: 'User' }],
    createdBy: { type: ObjectId, ref: 'User', required: true },
    rootCause: { type: String, trim: true, maxlength: 5000, default: '' },
    resolutionNotes: { type: String, trim: true, maxlength: 5000, default: '' },
    resolvedAt: { type: Date, default: null },
    resolvedBy: { type: ObjectId, ref: 'User', default: null },
    escalatedTo: { type: ObjectId, ref: 'User', default: null },
    escalatedAt: { type: Date, default: null },
    currentVersion: { type: Number, default: 1 },
  },
  { timestamps: true }
);

incidentSchema.index({ team: 1 });
incidentSchema.index({ status: 1 });
incidentSchema.index({ severity: 1 });
incidentSchema.index({ service: 1 });
incidentSchema.index({ assignees: 1 });
incidentSchema.index({ createdAt: -1 });
// Title search is a case-insensitive substring match rather than a $text
// index, which only matches whole words ("data" would miss "database").

incidentSchema.set('toJSON', {
  transform: (doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

const Incident = mongoose.model('Incident', incidentSchema);
Object.assign(Incident, { SEVERITIES, STATUSES, VERSIONED_FIELDS, MAX_ASSIGNEES });

module.exports = Incident;
