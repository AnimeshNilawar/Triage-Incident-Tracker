const mongoose = require('mongoose');
// Registers the models the shared setup connects and cleans up.
require('../src/app');
const { migrateAssignees } = require('../scripts/migrateAssignees');

const id = () => new mongoose.Types.ObjectId();

describe('migrateAssignees', () => {
  const person = id();
  const assigned = id();
  const unassigned = id();
  let db;

  beforeEach(async () => {
    db = mongoose.connection.db;
    const updatedAt = new Date('2026-12-01T00:00:00Z');
    await db.collection('incidents').insertMany([
      { _id: assigned, title: 'Assigned', assignee: person, updatedAt },
      { _id: unassigned, title: 'Unassigned', assignee: null, updatedAt },
    ]);
    await db.collection('incidentrevisions').insertMany([
      {
        incident: assigned,
        version: 1,
        snapshot: { title: 'Assigned', assignee: null },
        changes: [{ field: 'title', from: null, to: 'Assigned' }],
      },
      {
        incident: assigned,
        version: 2,
        snapshot: { title: 'Assigned', assignee: person.toString() },
        changes: [{ field: 'assignee', from: null, to: person.toString() }],
      },
      {
        incident: unassigned,
        version: 1,
        snapshot: { title: 'Unassigned', assignee: person.toString() },
        changes: [{ field: 'assignee', from: null, to: person.toString() }],
      },
    ]);
    await db.collection('activitylogs').insertMany([
      { incident: assigned, type: 'assigned', field: 'assignee', from: null, to: person.toString() },
      { incident: assigned, type: 'created' },
    ]);
  });

  it('converts incidents, revisions and timeline entries', async () => {
    expect(await migrateAssignees(db)).toEqual({ incidents: 2, revisions: 3, activities: 1 });

    const incident = await db.collection('incidents').findOne({ _id: assigned });
    expect(incident.assignees.map(String)).toEqual([person.toString()]);
    expect(incident).not.toHaveProperty('assignee');
    expect(incident.updatedAt).toEqual(new Date('2026-12-01T00:00:00Z'));
    expect((await db.collection('incidents').findOne({ _id: unassigned })).assignees).toEqual([]);

    const second = await db.collection('incidentrevisions').findOne({ incident: assigned, version: 2 });
    expect(second.snapshot).toEqual({ title: 'Assigned', assignees: [person.toString()] });
    expect(second.changes).toEqual([{ field: 'assignees', from: [], to: [person.toString()] }]);
    const first = await db.collection('incidentrevisions').findOne({ incident: unassigned, version: 1 });
    expect(first.changes).toEqual([{ field: 'assignees', from: null, to: [person.toString()] }]);

    const entry = await db.collection('activitylogs').findOne({ type: 'assigned' });
    expect(entry).toMatchObject({ field: 'assignees', from: [], to: [person.toString()] });
  });

  it('changes nothing the second time', async () => {
    await migrateAssignees(db);
    const before = await db.collection('incidentrevisions').find().toArray();

    expect(await migrateAssignees(db)).toEqual({ incidents: 0, revisions: 0, activities: 0 });
    expect(await db.collection('incidentrevisions').find().toArray()).toEqual(before);
  });
});
