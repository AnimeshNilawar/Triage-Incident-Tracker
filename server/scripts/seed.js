// Fills an empty database with demo teams, people and incidents.
//
//   npm run seed
//
// Incidents are walked through the real services, so their revisions and
// timelines are genuine; only the dates are moved into the past. The script
// never deletes anything, and stops if the demo accounts already exist.
const dns = require('dns');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const env = require('../src/config/env');
const { connectDB } = require('../src/config/db');
const ActivityLog = require('../src/models/ActivityLog');
const Comment = require('../src/models/Comment');
const Incident = require('../src/models/Incident');
const IncidentRevision = require('../src/models/IncidentRevision');
const Membership = require('../src/models/Membership');
const Team = require('../src/models/Team');
const User = require('../src/models/User');
const commentService = require('../src/services/commentService');
const incidentService = require('../src/services/incidentService');
const teamService = require('../src/services/teamService');
const userService = require('../src/services/userService');

const DEMO_PASSWORD = 'triage-demo';
const HOUR_MS = 60 * 60 * 1000;

const PEOPLE = {
  admin: 'Asha Admin',
  manager: 'Meera Manager',
  lead: 'Priya Lead',
  lead2: 'Arjun Lead',
  sde: 'Rahul Sde',
  sde2: 'Neha Sde',
  viewer: 'Vikram Viewer',
  newcomer: 'Nisha Newcomer', // on no team, so she can be added to one
  inactive: 'Dev Deactivated', // can't log in until an admin reactivates him
};
const emailOf = (key) => `${key}@triage.demo`;

// Priya leads Platform and is an SDE on Payments, as in the project guide.
const TEAMS = [
  {
    name: 'Platform',
    description: 'Databases, deploys and shared infrastructure',
    lead: 'lead',
    members: { manager: 'manager', sde: 'sde', sde2: 'sde', viewer: 'viewer' },
  },
  {
    name: 'Payments',
    description: 'Checkout, cards and refunds',
    lead: 'lead2',
    members: { manager: 'manager', lead: 'sde', sde2: 'sde' },
  },
];

const ROOT_CAUSE = 'The connection pool was **exhausted** by a slow query.';
const NOTES = '- Added an index\n- Raised the pool limit to 50';

// [hours ago, team, reporter, fields, steps]. A step is [hours after
// creation, person, action, body]. Oldest first, so ids follow time.
const INCIDENTS = [
  [
    650, 'Platform', 'sde',
    { title: 'Database failover took 12 minutes', severity: 'critical', service: 'postgres' },
    [
      [1, 'lead', 'edit', { assigneeEmails: [emailOf('sde'), emailOf('sde2')] }],
      [2, 'sde', 'investigate'],
      [3, 'sde', 'comment', 'The replica was lagging by 40 seconds when the primary went away.'],
      [9, 'sde', 'propose', { rootCause: 'A network blip.' }],
      [10, 'lead', 'reject', { reason: 'That doesn’t explain the lag. Please check the slow query log.' }],
      [20, 'sde', 'propose', { rootCause: ROOT_CAUSE, resolutionNotes: NOTES }],
      [22, 'lead', 'approve'],
      [48, 'manager', 'close'],
    ],
  ],
  [
    500, 'Payments', 'lead2',
    { title: 'Refunds stuck in pending', severity: 'high', service: 'refunds-worker' },
    [
      [1, 'lead2', 'edit', { assigneeEmails: [emailOf('lead')] }],
      [3, 'lead', 'investigate'],
      [30, 'lead', 'propose', { rootCause: 'The worker stopped after an unhandled timeout.' }],
      [32, 'lead2', 'approve'],
    ],
  ],
  [
    340, 'Platform', 'lead',
    { title: 'Deploy pipeline fails on large images', severity: 'medium', service: 'ci' },
    [
      [2, 'lead', 'edit', { assigneeEmails: [emailOf('sde2')] }],
      [5, 'sde2', 'investigate'],
      [29, 'sde2', 'propose', { rootCause: 'The runner’s disk was full.', resolutionNotes: 'Prune images nightly.' }],
      [30, 'manager', 'approve'],
    ],
  ],
  [
    200, 'Platform', 'sde2',
    { title: 'Alert emails arrive twice', severity: 'low', service: 'alerting' },
    [[4, 'lead', 'edit', { title: 'Alert emails are sent twice', message: 'Clearer title' }]],
  ],
  [
    160, 'Platform', 'sde2',
    { title: 'Nightly backup skipped a run', severity: 'medium', service: 'backups' },
    [
      [1, 'lead', 'edit', { assigneeEmails: [emailOf('sde')] }],
      [2, 'sde', 'investigate'],
      [8, 'sde', 'propose', { rootCause: 'The job’s credentials had expired.' }],
      [9, 'lead', 'approve'],
      [60, 'lead', 'reopen', { reason: 'It skipped again last night.' }],
    ],
  ],
  [
    120, 'Payments', 'sde2',
    { title: 'Card declines spike for one bank', severity: 'high', service: 'card-gateway' },
    [
      [1, 'lead2', 'edit', { assigneeEmails: [emailOf('sde2'), emailOf('lead')], severity: 'critical', message: 'Affects 8% of payments' }],
      [2, 'sde2', 'investigate'],
      [3, 'lead2', 'escalate', { managerEmail: emailOf('manager'), reason: 'We need a contact at the bank.' }],
      [26, 'sde2', 'comment', 'The bank confirmed they rotated a certificate.'],
    ],
  ],
  [
    72, 'Platform', 'sde',
    { title: 'API latency above 2s at peak', severity: 'high', service: 'api-gateway' },
    [
      [1, 'lead', 'edit', { assigneeEmails: [emailOf('sde')] }],
      [2, 'sde', 'investigate'],
      [40, 'sde', 'propose', { rootCause: ROOT_CAUSE, resolutionNotes: NOTES }],
    ],
  ],
  [
    30, 'Platform', 'lead',
    { title: 'Search index out of date', severity: 'medium', service: 'search' },
    [[1, 'lead', 'edit', { assigneeEmails: [emailOf('sde2')] }]],
  ],
  // Critical and not yet escalated, with several edits to compare and revert.
  [
    14, 'Platform', 'sde',
    { title: 'Some users can’t log in', severity: 'high', service: 'auth' },
    [
      [1, 'lead', 'edit', { assigneeEmails: [emailOf('sde')], message: 'Rahul knows this service' }],
      [2, 'sde', 'investigate'],
      [3, 'sde', 'edit', {
        description: '## Impact\nAbout **one in five logins** fails.\n\n## What we know\n- Started after the 14:00 deploy\n- Only affects accounts with SSO',
        message: 'Wider than we thought',
      }],
      [5, 'lead', 'edit', { title: 'SSO users can’t log in', severity: 'critical', message: 'Password logins are fine, but SSO is down' }],
    ],
  ],
  [5, 'Payments', 'lead2', { title: 'Checkout button unresponsive on Safari', severity: 'medium', service: 'checkout-web' }, []],
];

const DESCRIPTION = '## Impact\nSome requests are **failing or slow**.\n\n## What we know\n- Started without a deploy\n- More than one customer reported it';

async function membershipOf(user, teamId) {
  return Membership.findOne({ user: user._id, team: teamId });
}

// Runs one step as the given person, through the same services as the API.
async function runStep(incidentId, user, action, body = {}) {
  const incident = await Incident.findById(incidentId);
  const context = { user, membership: await membershipOf(user, incident.team), incident };
  if (action === 'comment') return commentService.addComment({ ...context, body: { body } });
  if (action === 'edit') return incidentService.updateIncident({ ...context, body });
  if (action === 'escalate') return incidentService.escalateIncident({ ...context, body });
  return incidentService.transitionIncident(action, { ...context, body });
}

// Dates everything recorded since the last step. Uses the raw collections,
// because the models do not allow createdAt to change.
async function backdate(incidentId, seen, date) {
  for (const Model of [IncidentRevision, ActivityLog, Comment]) {
    await Model.collection.updateMany(
      { incident: incidentId, _id: { $nin: seen } },
      { $set: { createdAt: date } }
    );
    const ids = await Model.distinct('_id', { incident: incidentId });
    seen.push(...ids.filter((id) => !seen.some((s) => s.equals(id))));
  }
  await Incident.collection.updateOne({ _id: incidentId }, { $set: { updatedAt: date } });
  await Incident.collection.updateOne(
    { _id: incidentId, resolvedAt: { $gt: date } },
    { $set: { resolvedAt: date } }
  );
  await Incident.collection.updateOne(
    { _id: incidentId, escalatedAt: { $gt: date } },
    { $set: { escalatedAt: date } }
  );
}

async function seed(now = Date.now()) {
  if (await User.exists({ email: { $in: Object.keys(PEOPLE).map(emailOf) } })) {
    throw new Error('The demo accounts already exist, so nothing was changed.');
  }
  if (await Team.exists({ name: { $in: TEAMS.map((t) => t.name) } }).collation(Team.CASE_INSENSITIVE)) {
    throw new Error('A team with a demo name already exists, so nothing was changed.');
  }

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const people = {};
  for (const [key, name] of Object.entries(PEOPLE)) {
    people[key] = await User.create({
      name,
      email: emailOf(key),
      passwordHash,
      globalRole: key === 'admin' ? 'admin' : 'member',
    });
  }

  await userService.changeStatus(people.admin, people.inactive._id, false);

  const teams = {};
  for (const { name, description, lead, members } of TEAMS) {
    teams[name] = await teamService.createTeam(people.admin, {
      name,
      description,
      teamLeadEmail: emailOf(lead),
    });
    for (const [key, role] of Object.entries(members)) {
      await teamService.addMember(people.admin, teams[name]._id, { email: emailOf(key), role });
    }
  }

  for (const [hoursAgo, team, reporter, fields, steps] of INCIDENTS) {
    const start = now - hoursAgo * HOUR_MS;
    const { _id } = await incidentService.createIncident(people[reporter], {
      description: DESCRIPTION,
      ...fields,
      team: teams[team]._id,
    });
    const seen = [];
    await Incident.collection.updateOne({ _id }, { $set: { createdAt: new Date(start) } });
    await backdate(_id, seen, new Date(start));
    for (const [hours, who, action, body] of steps) {
      await runStep(_id, people[who], action, body);
      await backdate(_id, seen, new Date(start + hours * HOUR_MS));
    }
  }
  return { people: Object.keys(PEOPLE).length, teams: TEAMS.length, incidents: INCIDENTS.length };
}

async function main() {
  if (env.nodeEnv === 'production') {
    throw new Error('The demo accounts use a public password, so seeding is disabled in production.');
  }
  // Same DNS override as src/server.js, so the Atlas SRV lookup works here too.
  dns.setServers(['8.8.8.8', '8.8.4.4']);
  await connectDB();
  // Collections must exist before the first transaction uses them.
  await Promise.all(mongoose.modelNames().map((name) => mongoose.model(name).init()));
  const created = await seed();
  console.log(`Created ${created.people} people, ${created.teams} teams and ${created.incidents} incidents.`);
  console.log(`Log in with any of these and the password "${DEMO_PASSWORD}":`);
  for (const key of Object.keys(PEOPLE)) console.log(`  ${emailOf(key)}`);
}

if (require.main === module) {
  main()
    .catch((err) => {
      console.error(err.message);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}

module.exports = { seed, emailOf, DEMO_PASSWORD };
