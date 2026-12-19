const mongoose = require('mongoose');

const { ObjectId, Mixed } = mongoose.Schema.Types;

// One numbered, immutable version of an incident, like a git commit: the
// full snapshot of the versioned fields plus what changed. Nothing updates
// or deletes these; a revert writes a new one.
const incidentRevisionSchema = new mongoose.Schema(
  {
    incident: { type: ObjectId, ref: 'Incident', required: true },
    version: { type: Number, required: true, min: 1 },
    snapshot: { type: Mixed, required: true },
    changes: [{ _id: false, field: String, from: Mixed, to: Mixed }],
    message: { type: String, trim: true, maxlength: 500, default: '' },
    author: { type: ObjectId, ref: 'User', required: true },
    revertedFrom: { type: Number, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

// The safety net behind the optimistic lock: two writers can never both
// record the same version of an incident.
incidentRevisionSchema.index({ incident: 1, version: 1 }, { unique: true });

incidentRevisionSchema.set('toJSON', {
  transform: (doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('IncidentRevision', incidentRevisionSchema);
