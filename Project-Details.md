# Triage: Incident Tracker project guide

Dec 19, 2026 · @Animesh

## Overview

Triage is a MERN web app where engineering teams log, assign, resolve and review production incidents, with per-team roles and a git-like revision history for every incident.

**The problem.** Incidents get handled in chat threads. Details are lost, nobody is sure who owns what, and after the fact no one can say what changed, when, or why.

**What Triage gives a team.**

- One place to record an incident: severity, affected service, owner, status, root cause.
- A fixed workflow, so an incident moves Open → Investigating → Resolution proposed → Resolved → Closed, with approvals where they matter.
- Roles that depend on the team: the same person can be a Team Lead on one team and an SDE on another.
- A full revision history per incident, like `git log`, with diffs and revert.
- Dashboards that show each role only what it needs: team analytics for managers, team workload for leads, a personal queue for SDEs.

**Who uses it.** Admins, managers, team leads, SDEs and read-only viewers, each with different permissions (see Roles, teams and memberships).

**Stack.** MongoDB (data), Express and Node.js (API), React (UI). The project is built for the Frigga Cloud Labs MERN assessment, so the goal is a small app that is complete, tested and fully explainable, not a large one.

## Roles, teams and memberships

A person’s permissions in Triage depend on their role in the incident’s team, not on one global role. A user can belong to several teams with a different role in each.

| Role | Who they are | Main responsibility |
| --- | --- | --- |
| Admin | Platform owner (global role) | Manages users, teams and roles; full access |
| Manager | Engineering or ops manager, assigned to teams by an Admin | Oversees their teams, sees analytics, reassigns and closes incidents |
| Team Lead | Leads one team | Triages and assigns within the team, approves resolutions |
| SDE | Engineer | Works assigned incidents, comments, proposes resolutions |
| Viewer | Support or stakeholder | Read-only access to the team’s incidents |

**How it works.** Admin is stored on the user (`globalRole`). Every other role lives on a `Membership` record that links one user to one team with one role. Example: Priya is a Team Lead on Platform and an SDE on Payments. She can approve a Platform resolution, but on Payments she can only work incidents assigned to her.

**Rules.**

- A team must always have at least one Team Lead; removing the last one is rejected.
- Only Admins are global. Managers are assigned to teams by Admins and can access only those teams.
- Only Admins create teams, and only they can grant, change or remove the Manager role.
- Admins, and the team’s own managers and leads, can add, remove or re-role members of that team.
- An incident can have up to 10 assignees. They are all equal, and every assigned SDE has the full assignee rights.
- Someone who leaves a team, or becomes a Viewer on it, is unassigned from its incidents.
- Every membership change is written to the activity log.
- Permissions are checked on the server for every request, using the membership for the incident’s team.

### Permissions matrix

Manager rights apply only on teams the manager belongs to.

| Action | Admin | Manager | Team Lead | SDE | Viewer |
| --- | --- | --- | --- | --- | --- |
| Create incident | Yes | Yes | Yes | Yes | No |
| View incidents | All | Own teams | Own team | Own team | Own team |
| Edit details | Yes | Yes | Own team | Own or assigned | No |
| Assign or reassign | Yes | Yes | Own team | No | No |
| Change severity | Yes | Yes | Own team | Request only | No |
| Move to Investigating | Yes | Yes | Yes | If assigned | No |
| Propose resolution | Yes | Yes | Yes | If assigned | No |
| Approve or reject resolution | Yes | Yes | Own team | No | No |
| Close or reopen | Yes | Yes | Own team | No | No |
| Revert to an earlier version | Yes | Yes | Own team | No | No |
| Delete incident | Yes | No | No | No | No |
| Comment | Yes | Yes | Yes | Yes | No |
| Escalate a critical incident | Yes | No | Yes | Yes | No |
| Manage users and roles | Yes | No | No | No | No |
| Create teams | Yes | No | No | No | No |
| Manage team members | Yes | Own teams | Own team | No | No |

## Features

Build the must-haves first; each later tier only starts once the one above works and is tested.

### Must-have

1. **Authentication.** Register and log in with email and password. Passwords are hashed with bcrypt, sessions use JWT, and protected routes exist on both API and UI.
2. **Teams and memberships.** Create teams, add members with a role, change roles, remove members (never the last Team Lead).
3. **Incident CRUD.** Title, description, severity (Low, Medium, High, Critical), status, affected service, team, assignees and creator.
4. **Status workflow with approval.** Open → Investigating → Resolution proposed → Resolved → Closed. An SDE proposes a resolution with root cause notes; a Team Lead or above approves or rejects it. Invalid jumps are refused by the server.
5. **Git-like history.** Every change to an incident creates a numbered revision with a snapshot and a field-level diff. Users can list versions, view any version, compare two, and revert.
6. **Comments.** Add and read comments on an incident.
7. **Activity timeline.** A readable log such as “Priya moved status from Open to Investigating”.
8. **List, search and filter.** Pagination, title search, and filters for status, severity, service and team.
9. **Role-based dashboards.** A different set of widgets for Admin, Manager, Team Lead, SDE and Viewer.
10. **Validation and error handling.** Schema validation, a consistent error format and friendly UI messages.

### Should-have

- **Escalation.** A Team Lead or SDE escalates a Critical incident to a Manager, recorded in the timeline.
- **Admin panel.** List users, change global roles, deactivate accounts.
- **Team switcher.** Choose which team (and role) the dashboard is showing.
- **Commit message on edits.** A short note stored with each revision.

### Nice-to-have

- Line-level text diffs for description and root cause.
- Field blame (who last changed each field).
- CSV export, SLA breach flags, tags, dark mode.

If time runs short, cut from the bottom of this list upward.

## How it works end to end

An incident moves through five statuses, and each move is checked by the server against the user’s role on the incident’s team.

*Diagram: Only a Team Lead or above can turn a proposed fix into Resolved (incident status flow · 5 statuses, 1 approval gate)*

Moves run left to right; a rejected proposal returns to Investigating, and the highlighted Resolved status is the approval gate.

**Typical lifecycle.**

1. **Report.** A user with a team role clicks New incident and fills in title, description, severity, service and team. The incident is saved as Open, revision 1 is written, and the timeline records the creation.
2. **Triage.** A Team Lead assigns one or more people and moves the incident to Investigating. Both changes create revisions and timeline entries.
3. **Investigate.** The assignees and teammates add comments. If the impact grows, severity is raised, and a Critical incident can be escalated to a Manager.
4. **Propose a fix.** An assignee (an SDE) enters root cause and resolution notes and proposes a resolution, which moves the incident to Resolution proposed.
5. **Review.** A Team Lead approves it, which sets Resolved and stores `resolvedAt` and the approver, or rejects it with a reason, which sends it back to Investigating.
6. **Close.** After review, a Team Lead or Manager closes the incident. A Resolved or Closed incident can be reopened if the problem returns.
7. **Learn.** Managers use the dashboard (MTTR, trends, escalations) and the History tab to see exactly what changed and who changed it.

**What one edit does inside the server.** The request passes `authenticate` (who are you), `loadMembership` (what is your role on this team), validation (is the input legal), the policy (are you allowed), and then `incidentService.update`, which computes the diff, bumps the version atomically, saves the revision and writes the activity entry before the response is sent.

**What each role sees.** The same incident list shows an Admin every team, and everyone else, Managers included, only the teams they belong to. Buttons such as Assign, Approve and Revert appear only when the role allows them, and the API rejects the request anyway if someone bypasses the UI.

## Architecture and tech stack

Triage is a three-tier app: a React single-page client talks to an Express API over HTTPS and JSON, and the API reads and writes MongoDB.

*Diagram: Every request is authenticated and role-checked before it reaches MongoDB (Triage architecture · client, API layers, database)*

The client only talks to the API; inside the API a request passes middleware, a thin controller and the service layer (where permissions and revisions are applied) before any model touches the database.

| Layer | Technology | Notes |
| --- | --- | --- |
| Database | MongoDB Atlas, Mongoose | Free tier is enough; Mongoose handles schemas and validation |
| Backend | Node.js, Express | REST API in routes, controllers, services and policies |
| Auth | `jsonwebtoken`, `bcryptjs` | JWT with an expiry; passwords hashed, never stored in plain text |
| Validation | `zod` (or `express-validator`) | Schemas per route |
| Security | `helmet`, `cors`, `express-rate-limit` | Headers, origin limits, login throttling |
| Diffing | `diff` (optional) | Line-level diffs for long text |
| Frontend | React with Vite, React Router, Axios | Context for auth and current team |
| Charts | Recharts | Dashboard widgets |
| Backend tests | Jest, Supertest, `mongodb-memory-server` | No real database needed |
| Frontend tests | Vitest, React Testing Library | A few focused tests |
| Deployment (optional) | Render for the API, Vercel for the client | Gives a live demo link |

**Environment variables** (in `.env`, listed in `.env.example`): `PORT`, `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `CLIENT_ORIGIN`.

**Design principles.** Thin controllers, logic in services, rules in policies, one error format, and revisions written only through the incident service.

## Data models

Six MongoDB collections. Teams and memberships are separate so one user can hold different roles on different teams; revisions are append-only so history can never be rewritten.

```js
User {
  name, email (unique), passwordHash,
  globalRole: 'admin' | 'member',
  isActive, createdAt
}

Team {
  name (unique), description, createdBy, createdAt
}

Membership {                       // unique index on (user, team)
  user -> User, team -> Team,
  role: 'manager' | 'team_lead' | 'sde' | 'viewer',
  joinedAt, addedBy -> User
}

Incident {
  title, description,
  severity: 'low' | 'medium' | 'high' | 'critical',
  status: 'open' | 'investigating' | 'resolution_proposed' | 'resolved' | 'closed',
  service, team -> Team,
  assignees: [-> User], createdBy -> User,
  rootCause, resolutionNotes, resolvedAt,
  escalatedTo -> User, escalatedAt,
  currentVersion, createdAt, updatedAt
}

IncidentRevision {                 // append-only; unique index on (incident, version)
  incident -> Incident, version,
  snapshot { ...all versioned incident fields },
  changes: [{ field, from, to }],
  message, author -> User, createdAt,
  revertedFrom
}

Comment {
  incident -> Incident, author -> User, body, createdAt
}

ActivityLog {
  incident -> Incident, actor -> User,
  type: 'created' | 'status_changed' | 'assigned' | 'commented' | 'escalated' | 'reverted' | 'updated',
  from, to, note, createdAt
}
```

**Indexes.** `Incident` gets indexes on `team`, `status`, `severity`, `service`, `assignees` and `createdAt`, plus a text index on `title`. `Membership` has the unique `(user, team)` index and an index on `team`. `IncidentRevision` has the unique `(incident, version)` index.

**References vs embedding.** Comments, revisions and activity entries are separate collections that reference the incident. They grow without limit, and embedding them would bloat the incident document and make pagination harder.

## Revision history (git-like versioning)

Every change to an incident is saved as a numbered, immutable revision, so the full history can be listed, compared and reverted, the way `git log`, `git diff` and `git revert` work.

**Two layers, two jobs.**

- The **activity timeline** is short human-readable text for the UI (“Rahul changed severity from High to Critical”).
- **Revisions** are the exact record: a full snapshot plus a list of `{ field, from, to }` changes, the author, a time and an optional commit message.

**What happens on an update.**

1. The controller never writes to the database itself; it calls `incidentService.update(id, patch, user, message)`.
2. The service loads the incident and checks permissions through the policy layer.
3. It computes the diff between the stored document and the patch. If nothing changed, it stops and writes nothing.
4. It increments `currentVersion` with an atomic update that includes the expected old version, so two simultaneous edits cannot both claim the same number. The second one fails and the client retries.
5. It writes the new `IncidentRevision` (snapshot, changes, message, author) and an `ActivityLog` entry.
6. Ideally steps 4 and 5 run inside a MongoDB transaction; if Atlas free tier makes that awkward, the unique `(incident, version)` index is the safety net.

**What is versioned.** Title, description, severity, status, assignees, service, team, root cause and resolution notes. Comments are not versioned because they already form an append-only log of their own.

**Operations.**

| Operation | Behaviour |
| --- | --- |
| List history | Returns versions newest first with author, time, message and a one-line change summary |
| View version N | Returns that snapshot, read-only |
| Diff A to B | Compares the two snapshots field by field and returns the fields that differ (long text can use the `diff` package for line-level changes) |
| Revert to N | Creates a new version with the content of version N (title, description, severity, service, assignees, root cause, resolution notes) and sets `revertedFrom = N`. Status and team are left alone, so a revert cannot bypass the workflow. People who can no longer be assigned are left out, and a proposed or approved resolution keeps its root cause. Nothing is deleted, history only moves forward |
| Blame (optional) | For each field, the latest revision whose `changes` include that field |

**Why revert creates a new version.** Deleting or rewriting history would destroy the audit trail, which is the whole point of the feature. Reverting forward keeps who reverted, when, and why on record.

**Core of the service (sketch).**

```js
async function update(id, patch, user, message) {
  const incident = await Incident.findById(id);
  policy.assert(user, 'edit', incident);
  const changes = diffFields(incident, patch);      // [{ field, from, to }]
  if (changes.length === 0) return incident;         // no change, no revision
  const updated = await Incident.findOneAndUpdate(
    { _id: id, currentVersion: incident.currentVersion },   // optimistic lock
    { ...patch, $inc: { currentVersion: 1 } },
    { new: true, runValidators: true }
  );
  if (!updated) throw new ConflictError('Incident was modified, retry');
  await IncidentRevision.create({
    incident: id, version: updated.currentVersion,
    snapshot: pickVersioned(updated), changes, message, author: user._id
  });
  await logActivity(updated, user, changes);
  return updated;
}
```

## Permissions and the policy layer

All authorization rules live in one file, `policies/incidentPolicy.js`, so they are easy to read, test and explain. Controllers never contain `if (role === ...)` checks.

**Request path for a protected route.**

1. `authenticate` verifies the JWT and loads `req.user`; an invalid or expired token returns 401.
2. `loadIncident` fetches the incident and its team.
3. `loadMembership` finds the user’s membership for that team and sets `req.membership` (admins skip this).
4. The controller calls a policy function such as `canResolve(user, membership, incident)`; if it returns false the API answers 403.

**How a policy decides.**

- Admin: always allowed, except where the matrix says otherwise.
- No membership on the incident’s team: no access (the API answers 404, so it does not reveal that the incident exists).
- Otherwise the role and, for SDEs, whether they are the creator or assignee, decide the result.

```js
const canAssign = (user, membership) =>
  user.globalRole === 'admin' ||
  ['manager', 'team_lead'].includes(membership?.role);

const canEdit = (user, membership, incident) =>
  canAssign(user, membership) ||
  (membership?.role === 'sde' &&
    [incident.createdBy, ...incident.assignees].some(id => id?.equals(user._id)));
```

**Scoped queries.** List and dashboard endpoints build their filter from the user’s memberships. `getAccessibleTeamIds(user)` returns every team the user belongs to (all teams for an admin), and each query starts with `{ team: { $in: teamIds } }`. This is enforced in the backend, because hiding buttons in the UI is not security.

**Frontend mirror.** A `ProtectedRoute` checks the role for a page, and a small `<Can action="assign">` wrapper hides buttons the user cannot use. This is for convenience only; the API repeats every check.

## Role-based dashboards

One endpoint, `GET /api/dashboard`, returns the widgets for the caller’s role. Every number is computed by a MongoDB aggregation whose first stage matches only the teams the user may see, so a role can never receive data outside its scope.

| Role | Scope | Widgets |
| --- | --- | --- |
| Admin | Everything | Total and unresolved incidents, user and team counts, incidents by team, recent role changes, recent activity |
| Manager | Teams they manage | Open incidents by severity, mean time to resolve (MTTR) per team, escalations, incident trend over 30 days |
| Team Lead | Their team | Workload per member, pending approvals queue, open incidents by status, oldest unresolved incidents |
| SDE | Personal | My assigned incidents, my recently resolved, my proposals awaiting approval |
| Viewer | Their team, read-only | Status summary, recent activity |

**Users with several roles.** The dashboard has a “Viewing as” dropdown listing each team and the user’s role in it (for example “Platform (Team Lead)”). The selected team decides which widget set is shown. An Admin can also choose the whole platform, and a Manager of several teams can choose all the teams they manage (`team=managed`).

**How the numbers are computed.**

- **Counts by severity or status:** `$match` on the accessible teams, then `$group` by the field with `$sum: 1`.
- **MTTR:** `$match` resolved incidents, `$project` the duration `resolvedAt - createdAt`, then `$group` by team with `$avg`.
- **30-day trend:** `$match` on `createdAt >= now - 30 days`, then `$group` by day using `$dateToString`.
- **Workload per member:** `$match` open incidents in the team, then `$unwind` and `$group` by `assignees`.

```js
Incident.aggregate([
  { $match: { team: { $in: teamIds }, status: { $ne: 'closed' } } },
  { $group: { _id: '$severity', count: { $sum: 1 } } }
]);
```

**UI.** Stat cards for single numbers, and Recharts bar and line charts for severity, status and the 30-day trend.

## API reference

All routes are under `/api` and, except register and login, require a valid JWT in the `Authorization: Bearer` header.

| Method | Route | Purpose | Who |
| --- | --- | --- | --- |
| POST | `/auth/register` | Create account | Public |
| POST | `/auth/login` | Return a JWT | Public |
| GET | `/auth/me` | Current user and memberships | Any user |
| GET | `/users` | List users (assignee dropdown, admin panel) | Any user (admin sees more) |
| PATCH | `/users/:id/role` | Change global role | Admin |
| PATCH | `/users/:id/status` | Activate or deactivate | Admin |
| GET | `/teams` | List the teams you belong to (Admin: all) | Any user |
| POST | `/teams` | Create a team | Admin |
| POST | `/teams/:id/members` | Add member with a role | Team Lead (own), Manager, Admin |
| PATCH | `/teams/:id/members/:userId` | Change member role | Team Lead (own), Manager, Admin |
| DELETE | `/teams/:id/members/:userId` | Remove member | Team Lead (own), Manager, Admin |
| GET | `/incidents` | List with `status`, `severity`, `service`, `team`, `q`, `page`, `limit` | Scoped by membership |
| POST | `/incidents` | Create | Not Viewer |
| GET | `/incidents/:id` | Details | Team members |
| PATCH | `/incidents/:id` | Update fields (optional `message`) | Per matrix |
| DELETE | `/incidents/:id` | Delete | Admin |
| POST | `/incidents/:id/investigate` | Start investigating | Assigned SDE and above |
| POST | `/incidents/:id/propose-resolution` | Propose with root cause | Assigned SDE and above |
| POST | `/incidents/:id/approve-resolution` | Approve and resolve | Team Lead and above |
| POST | `/incidents/:id/reject-resolution` | Reject with reason | Team Lead and above |
| POST | `/incidents/:id/close` | Close a resolved incident | Team Lead and above |
| POST | `/incidents/:id/reopen` | Reopen with an optional reason | Team Lead and above |
| POST | `/incidents/:id/escalate` | Escalate an unresolved critical incident to a Manager of the team | Team Lead, SDE, Admin |
| GET, POST | `/incidents/:id/comments` | List (newest first, `before`, `limit`) or add comments | Team members (not Viewer to add) |
| GET | `/incidents/:id/activity` | Timeline | Team members |
| GET | `/incidents/:id/history` | List revisions | Team members |
| GET | `/incidents/:id/history/:version` | One snapshot | Team members |
| GET | `/incidents/:id/diff?from=2&to=5` | Compare two versions | Team members |
| POST | `/incidents/:id/revert/:version` | Revert (creates new version) | Team Lead (own), Manager, Admin |
| GET | `/dashboard?team=` | Role-scoped widgets | Any user |

**Status codes.** 200 and 201 on success, 400 for malformed input, 401 for missing or invalid token, 403 for a permission failure, 404 for not found or not visible, 409 for a version conflict, 422 for a rule violation such as an invalid status jump, and 500 for unexpected errors.

## Validation and error handling

**Input validation** runs on the server for every write, using `zod` (or `express-validator`) schemas in `validators/`.

- Title is required, 3 to 120 characters; description is required, up to 5000.
- Severity and status must be one of the allowed values; emails must be valid and unique; passwords have a minimum length.
- Route `:id` parameters must be valid MongoDB ObjectIds, otherwise the API answers 400 instead of crashing.
- Moving to Resolution proposed requires root cause notes; rejecting a resolution requires a reason.

**Business rules** are enforced in services, not in the UI.

- Allowed status moves: Open to Investigating; Investigating to Resolution proposed; Resolution proposed to Resolved or back to Investigating; Resolved to Closed; Closed or Resolved to Open (reopen, Team Lead and above).
- The last Team Lead of a team cannot be removed or demoted.
- A deactivated user cannot log in.

**One error format** for every failure:

```json
{ "success": false, "message": "Validation failed", "errors": [{ "field": "title", "message": "Title must be at least 3 characters" }] }
```

**Central error middleware.** A single handler at the end of the Express chain converts Mongoose validation errors, duplicate-key errors (409), JWT errors (401), custom `AppError` classes (their own status) and unknown routes (404) into that format. Unexpected errors return 500 with a generic message and are logged on the server only.

**Hardening.** `helmet` for headers, `cors` limited to the client origin, `express-rate-limit` on login and register, a request body size limit, and secrets only in `.env` (never committed).

**On the frontend.** Forms show inline field errors from the `errors` array, failed requests show a toast, empty lists show an empty state, and delete and revert ask for confirmation.

## Testing plan

Testing covers the workflows that matter most: access control, the status workflow, the revision history and the scoped data. Backend tests use Jest, Supertest and `mongodb-memory-server`, so they run without a real database. The app is exported from `app.js` separately from `server.js`, so Supertest can call it without opening a port.

**Backend tests.**

- **Auth:** register and login succeed; wrong password returns 401; a missing or expired token returns 401; a deactivated user cannot log in.
- **Incidents:** create with valid data returns 201; invalid payloads return 400 with field errors; a bad ObjectId returns 400; filters and pagination return the right rows.
- **Status workflow:** each allowed move works; an invalid jump returns 422; propose, approve and reject produce the right status, `resolvedAt` and approver.
- **Permissions:** an SDE cannot assign, approve or delete (403); a Team Lead cannot read another team’s incident (404); a Manager sees only their own teams; a user with two memberships gets the right permissions on each team.
- **Teams:** the last Team Lead cannot be removed; only allowed roles can add members.
- **Revisions:** every update creates exactly one revision; an update with no changes creates none; `changes` contains only fields that actually changed; revert creates a new version and deletes nothing; two simultaneous edits never produce the same version number.
- **Dashboard:** counts match seeded data, and a Team Lead’s numbers exclude other teams.

**Frontend tests (a few, with Vitest and React Testing Library).** The incident form shows validation errors; the list renders from mocked data; a button hidden by `<Can>` is absent for a role without permission.

**Manual checks.** Run the full lifecycle in the browser as each role, then open MongoDB Atlas and confirm the stored documents match what the UI shows (including revisions).

**Known limitations to document in the README.** No real-time updates, no email or chat notifications, a simple role model with fixed roles, no file attachments, and history diffs for long text are field-level unless the optional line diff is built.

## Folder structure and frontend pages

```text
triage-incident-tracker/
├── server/
│   ├── src/
│   │   ├── config/         db.js, env.js
│   │   ├── models/         User, Team, Membership, Incident, IncidentRevision, Comment, ActivityLog
│   │   ├── routes/         auth, users, teams, incidents, dashboard
│   │   ├── controllers/    thin: parse request, call a service, send response
│   │   ├── services/       incidentService (revisions), teamService, dashboardService, activityService
│   │   ├── policies/       incidentPolicy.js, teamPolicy.js
│   │   ├── middleware/     authenticate, loadMembership, validate, errorHandler, notFound
│   │   ├── validators/     zod schemas
│   │   ├── utils/          AppError, diffFields, asyncHandler
│   │   ├── app.js          Express app (exported for tests)
│   │   └── server.js       connects to DB and listens
│   ├── tests/
│   └── .env.example
├── client/
│   └── src/
│       ├── api/            axios instance and service calls
│       ├── context/        AuthContext, TeamContext (current team and role)
│       ├── components/     Can, ProtectedRoute, StatusBadge, SeverityBadge, DiffView, Toast
│       ├── pages/          see table below
│       ├── hooks/
│       └── App.jsx
├── README.md
└── .gitignore
```

**Layering rule.** Routes call controllers; controllers call services; services use models and policies. Business logic never lives in a route or a React component, which keeps each layer testable on its own.

| Page | Purpose | Roles |
| --- | --- | --- |
| Login and Register | Authentication | Public |
| Dashboard | Role-scoped widgets with a “Viewing as” switcher | All |
| Incident list | Table with search, filters, pagination and severity and status badges | All |
| Incident form | Create and edit with inline validation and an optional commit message | Not Viewer |
| Incident detail | Overview, Comments, Timeline and History tabs; status, assignee and escalation actions | All (actions by role) |
| History tab | Version list, side-by-side diff of any two versions, revert button | Team Lead and above can revert |
| Teams | Team list, member table, add member with role | Manager, Admin, Team Lead (own) |
| Admin panel | Users, global roles, activate or deactivate | Admin |


