const ActivityLog = require('../models/ActivityLog');

// Writes one activity entry, inside the caller's transaction when given one.
async function log(entry, session) {
  const [created] = await ActivityLog.create([entry], { session });
  return created;
}

module.exports = { log };
