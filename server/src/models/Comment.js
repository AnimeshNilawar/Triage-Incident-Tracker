const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

// An append-only discussion on an incident. Comments are not versioned.
const commentSchema = new mongoose.Schema(
  {
    incident: { type: ObjectId, ref: 'Incident', required: true },
    author: { type: ObjectId, ref: 'User', required: true },
    body: { type: String, required: true, trim: true, maxlength: 2000 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

commentSchema.index({ incident: 1, _id: -1 });

commentSchema.set('toJSON', {
  transform: (doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('Comment', commentSchema);
