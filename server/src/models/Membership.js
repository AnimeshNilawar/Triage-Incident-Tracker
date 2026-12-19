const mongoose = require('mongoose');

const TEAM_ROLES = ['manager', 'team_lead', 'sde', 'viewer'];

// Links one user to one team with one role. Every role except Admin lives
// here, so the same person can hold different roles on different teams.
const membershipSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  team: { type: mongoose.Schema.Types.ObjectId, ref: 'Team', required: true },
  role: { type: String, enum: TEAM_ROLES, required: true },
  addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  joinedAt: { type: Date, default: Date.now },
});

membershipSchema.index({ user: 1, team: 1 }, { unique: true });
membershipSchema.index({ team: 1 });

membershipSchema.set('toJSON', {
  transform: (doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

const Membership = mongoose.model('Membership', membershipSchema);
Membership.TEAM_ROLES = TEAM_ROLES;

module.exports = Membership;
