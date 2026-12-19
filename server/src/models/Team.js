const mongoose = require('mongoose');

const CASE_INSENSITIVE = { locale: 'en', strength: 2 };

const teamSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // Bumped inside every membership transaction. Two concurrent changes to
    // the same team then conflict, so the "at least one Team Lead" check can
    // never pass for both of them.
    memberVersion: { type: Number, default: 0, select: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

// "Platform" and "platform" are the same team name.
teamSchema.index({ name: 1 }, { unique: true, collation: CASE_INSENSITIVE });

teamSchema.set('toJSON', {
  transform: (doc, ret) => {
    delete ret.memberVersion;
    delete ret.__v;
    return ret;
  },
});

const Team = mongoose.model('Team', teamSchema);
Team.CASE_INSENSITIVE = CASE_INSENSITIVE;

module.exports = Team;
