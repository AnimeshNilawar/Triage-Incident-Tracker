const mongoose = require('mongoose');

const ACTIVITY_TYPES = [
  'created',
  'status_changed',
  'assigned',
  'commented',
  'escalated',
  'reverted',
  'updated',
  'member_added',
  'member_role_changed',
  'member_removed',
  'global_role_changed',
  'user_activated',
  'user_deactivated',
];

// Human-readable history. Incident entries set `incident`; membership
// entries set `team` and `subject` (the member who was changed). Account
// changes set only `subject`, and escalations `incident` and `subject`.
const activityLogSchema = new mongoose.Schema(
  {
    incident: { type: mongoose.Schema.Types.ObjectId, ref: 'Incident' },
    team: { type: mongoose.Schema.Types.ObjectId, ref: 'Team' },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: ACTIVITY_TYPES, required: true },
    subject: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    field: { type: String },
    from: { type: mongoose.Schema.Types.Mixed },
    to: { type: mongoose.Schema.Types.Mixed },
    // Why: the change note, or the reason for a rejection or reopening.
    note: { type: String, trim: true, maxlength: 500 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

activityLogSchema.index({ incident: 1, _id: -1 });
activityLogSchema.index({ team: 1, createdAt: -1 });
activityLogSchema.index({ createdAt: -1 });

const ActivityLog = mongoose.model('ActivityLog', activityLogSchema);
ActivityLog.ACTIVITY_TYPES = ACTIVITY_TYPES;

module.exports = ActivityLog;
