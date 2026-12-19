# Triage

An incident tracker for engineering teams. Teams log, assign, resolve and review production incidents, with a different role per team and a git-like history for every incident.

- **Teams and roles:** the same person can be a Team Lead on one team and an SDE on another.
- **Workflow with approval:** Open → Investigating → Resolution proposed → Resolved → Closed.
- **History:** every change is a numbered version you can view, compare and revert.
- **Comments and timeline** on each incident, and **escalation** to a manager.
- **Dashboards** for each role, and an **admin panel** for accounts.

Built with MongoDB, Express, React and Node.js. [Project-Details.md](Project-Details.md) is the full specification.

## Run it

You need Node.js 18 or later and a MongoDB **replica set**. MongoDB Atlas is one already, including the free tier. A plain local `mongod` is not, and the transactions this app uses will fail on it.

```bash
npm install --prefix server
npm install --prefix client
cp server/.env.example server/.env    # then fill it in

npm run seed --prefix server          # optional demo data
npm run dev --prefix server           # API on http://localhost:5000
npm run dev --prefix client           # app on http://localhost:5173
```

| Variable (`server/.env`) | Purpose |
| --- | --- |
| `PORT` | API port, 5000 by default |
| `MONGODB_URI` | Connection string, including the database name |
| `JWT_SECRET` | Long random string that signs the login tokens |
| `JWT_EXPIRES_IN` | Token lifetime, such as `1d` |
| `CLIENT_ORIGIN` | The only origin the API accepts browser requests from |

The client calls `/api` on its own origin, which the dev server forwards to the API. Set `VITE_API_URL` when building if the API lives elsewhere.

### Demo accounts

`npm run seed` adds two teams, nine people and ten incidents at different stages. It never deletes anything, stops if the demo accounts exist, and refuses to run with `NODE_ENV=production`. The password is always `triage-demo`.

| Email | Role |
| --- | --- |
| `admin@triage.demo` | Admin |
| `manager@triage.demo` | Manager of Platform and Payments |
| `lead@triage.demo` | Team Lead on Platform, SDE on Payments |
| `lead2@triage.demo` | Team Lead on Payments |
| `sde@triage.demo` | SDE on Platform |
| `sde2@triage.demo` | SDE on Platform and Payments |
| `viewer@triage.demo` | Viewer on Platform |
| `newcomer@triage.demo` | On no team yet, to try adding a member |
| `inactive@triage.demo` | Deactivated, so login is refused until an admin reactivates it |

To see the whole workflow, log in as `sde2`, start investigating "Search index out of date" and propose a resolution. Then log in as `lead` to reject or approve it.

### Other scripts (in `server/`)

- `npm run make-admin -- you@example.com` makes a registered account an admin. Use it to create your first admin without the demo data.
- `npm run migrate:assignees` converts data from before incidents could have several assignees. Stop the API first. It is safe to run twice.

## Tests

```bash
npm test --prefix server    # Jest and Supertest, on an in-memory replica set
npm test --prefix client    # Vitest and React Testing Library
```

The first server run downloads a MongoDB binary.

## How it works

```text
client/src   pages → components → api (Axios)
server/src   routes → middleware → controllers → services → models
                                                 ↳ policies
```

A request to change an incident passes through:

1. `authenticate`: checks the token and loads the user. A deactivated account is refused at once.
2. `loadIncident` and `loadMembership`: find the incident and the user's role on its team. Someone outside the team gets a 404, so they can't tell the incident exists.
3. `validate`: checks the input against a zod schema.
4. The service: asks the policy whether the action is allowed, then applies it.

Controllers stay thin, and every permission rule lives in `server/src/policies`. The client has a copy of the rules, but only to hide buttons. Every failure has the same shape: `{ success: false, message, errors? }`.

### Permissions

Only **Admin** is global. Every other role is a membership on one team.

- **Manager:** assigned to teams by an admin, with full control of incidents on those teams only.
- **Team Lead:** manages the team's members (except managers), assigns, approves, closes and reverts.
- **SDE:** reports incidents, edits those they reported or are assigned, and investigates and proposes fixes for those they are assigned.
- **Viewer:** read-only.

An incident can have up to 10 equal assignees. Someone who leaves a team is unassigned from its incidents, and a team always keeps at least one Team Lead. The full matrix is in [Project-Details.md](Project-Details.md#permissions-matrix).

### Versions

Every change to an incident's content goes through one function, which in a single transaction:

1. raises `currentVersion`, but only if nobody else changed the incident first (otherwise the API answers 409);
2. stores an `IncidentRevision` with a full snapshot, the changed fields, the author and an optional note;
3. adds the timeline entries.

A unique index on `(incident, version)` backs this up. An edit that changes nothing writes nothing.

Reverting writes a **new** version with the old content, so history is never rewritten. It leaves the status and team alone, so it can't be used to skip approval.

## Known limitations

- No real-time updates: reload to see other people's changes.
- No email or chat notifications, including for escalations.
- Fixed roles, and no file attachments.
- Comments can't be edited or deleted.
- A Team Lead can approve a resolution they proposed themselves.
- No password reset. Login tokens can't be revoked one by one, only by deactivating the account.
- The login rate limit counts by IP address. Behind a proxy, set Express's `trust proxy` first, or all users share one limit.
