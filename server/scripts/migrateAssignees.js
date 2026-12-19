// Converts incidents from a single `assignee` to the `assignees` list, along
// with their revisions and timeline entries, so history stays consistent.
//
//   npm run migrate:assignees
//
// Stop the API first, and run this before starting the new version. Anything
// already converted is skipped, so it is safe to run again.
const dns = require('dns');
const mongoose = require('mongoose');
const { connectDB } = require('../src/config/db');

const BATCH_SIZE = 500;

const toList = (value) => (value ? [value] : []);

// Revision 1 records every field as changing from null, as createIncident does.
const convertChange = (change, isFirst) =>
  change.field === 'assignee'
    ? { field: 'assignees', from: isFirst ? null : toList(change.from), to: toList(change.to) }
    : change;

const convertIncident = (doc) => ({
  // Keep a list that was already written by the new version.
  $set: { assignees: doc.assignees ?? toList(doc.assignee) },
  $unset: { assignee: '' },
});

function convertRevision({ version, snapshot, changes = [] }) {
  const { assignee, ...rest } = snapshot;
  return {
    $set: {
      snapshot: { ...rest, assignees: rest.assignees ?? toList(assignee) },
      changes: changes.map((change) => convertChange(change, version === 1)),
    },
  };
}

const convertActivity = ({ from, to }) => ({
  $set: { field: 'assignees', from: toList(from), to: toList(to) },
});

async function convertAll(collection, filter, convert) {
  let converted = 0;
  let batch = [];
  const flush = async () => {
    if (batch.length === 0) return;
    const result = await collection.bulkWrite(batch);
    converted += result.modifiedCount;
    batch = [];
  };
  for await (const doc of collection.find(filter)) {
    batch.push({ updateOne: { filter: { _id: doc._id }, update: convert(doc) } });
    if (batch.length === BATCH_SIZE) await flush();
  }
  await flush();
  return converted;
}

// Works on the raw collections, because the schemas no longer know `assignee`.
async function migrateAssignees(db) {
  const incidents = db.collection('incidents');
  const result = {
    incidents: await convertAll(incidents, { assignee: { $exists: true } }, convertIncident),
    revisions: await convertAll(
      db.collection('incidentrevisions'),
      { 'snapshot.assignee': { $exists: true } },
      convertRevision
    ),
    activities: await convertAll(
      db.collection('activitylogs'),
      { type: 'assigned', field: 'assignee' },
      convertActivity
    ),
  };

  // The old index is no longer used; the API creates the new one on startup.
  if (result.incidents > 0 && (await incidents.indexExists('assignee_1'))) {
    await incidents.dropIndex('assignee_1');
  }
  return result;
}

async function main() {
  // Same DNS override as src/server.js, so the Atlas SRV lookup works here too.
  dns.setServers(['8.8.8.8', '8.8.4.4']);
  const connection = await connectDB();
  const { incidents, revisions, activities } = await migrateAssignees(connection.db);
  console.log(`Converted ${incidents} incidents, ${revisions} revisions and ${activities} timeline entries.`);
}

if (require.main === module) {
  main()
    .catch((err) => {
      console.error(err.message);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}

module.exports = { migrateAssignees };
