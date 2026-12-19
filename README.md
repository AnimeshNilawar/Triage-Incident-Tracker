# Triage

An incident tracker for engineering teams. Teams log, assign, resolve and review production incidents, with a different role per team and a git-like history for every incident.

**Live demo:** <https://triage-incident-tracker.vercel.app>. Log in as `lead@triage.demo` with the password `triage-demo`, or use any other [demo account](#demo-accounts). The first login can take about a minute, because the free server sleeps when nobody is using it.

![The dashboard of a Team Lead](docs/screenshots/dashboard.png)

**Contents:** [Features](#features) · [Screenshots](#screenshots) · [Technologies](#technologies) · [Architecture](#architecture) · [Setup](#setup) · [Run the app](#run-the-app) · [Tests](#tests) · [How I used Code0](#how-i-used-code0) · [Known limitations](#known-limitations)

## Features

- **Teams and roles:** the same person can be a Team Lead on one team and an SDE on another. The API enforces every permission.
- **Incidents:** create, edit, search and filter them, with Markdown descriptions, four severities and up to 10 assignees.
- **Workflow with approval:** Open → Investigating → Resolution proposed → Resolved → Closed. A lead or manager approves or rejects each proposed fix, and can reopen an incident.
- **Git-like history:** every change is a numbered version you can view, compare and revert.
- **Comments and timeline** on each incident, and **escalation** of critical ones to a manager.
- **Dashboards** for each role, where a Team Lead can approve or reject proposals directly.
- **Admin panel:** change global roles and deactivate or reactivate accounts.
- **Light and dark themes**, and a layout that works on phones.

## Screenshots

| Incident page | Version history |
| --- | --- |
| ![An incident waiting for approval](docs/screenshots/incident.png) | ![Two versions compared](docs/screenshots/history.png) |
| **Incident list** | **Timeline, dark theme** |
| ![The incident list with its filters](docs/screenshots/incidents.png) | ![The timeline in the dark theme](docs/screenshots/timeline-dark.png) |

<p>
  <img src="docs/screenshots/phone-incidents.png" width="240" alt="The incident list on a phone">
  <img src="docs/screenshots/phone-incident.png" width="240" alt="An incident on a phone">
</p>

## Technologies

| Part | Used |
| --- | --- |
| Frontend | React 18, Vite, React Router, Axios, Recharts, `@uiw/react-md-editor`, plain CSS |
| Backend | Node.js, Express, Mongoose, zod |
| Database | MongoDB, with transactions |
| Security | JWT, bcrypt, Helmet, login rate limiting, sanitised Markdown |
| Tests | Jest, Supertest and an in-memory MongoDB for the API; Vitest and React Testing Library for the client |

## Architecture

A React single-page app calls a JSON API, which is the only part that talks to the database.

```mermaid
flowchart LR
  subgraph Client["client/ (React)"]
    Pages --> Components --> Axios["api/ (Axios)"]
  end
  subgraph Server["server/ (Express)"]
    Routes --> Middleware --> Controllers --> Services --> Models
    Services --> Policies
  end
  Axios -- "JSON + JWT" --> Routes
  Models --> DB[(MongoDB)]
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

## Setup

You need Node.js 18 or later and a MongoDB **replica set**. MongoDB Atlas is one already, including the free tier. A plain local `mongod` is not, and the transactions this app uses will fail on it.

```bash
git clone https://github.com/AnimeshNilawar/Triage-Incident-Tracker.git
cd Triage-Incident-Tracker
npm install --prefix server
npm install --prefix client
cp server/.env.example server/.env
```

Then fill in `server/.env`:

| Variable (`server/.env`) | Purpose |
| --- | --- |
| `PORT` | API port, 5000 by default |
| `MONGODB_URI` | Connection string, including the database name |
| `JWT_SECRET` | Long random string that signs the login tokens |
| `JWT_EXPIRES_IN` | Token lifetime, such as `1d` |
| `CLIENT_ORIGIN` | The only origin the API accepts browser requests from, with no `/` at the end |
| `TRUST_PROXY` | How many proxies are in front of the API, 0 by default |

The client calls `/api` on its own origin, which the dev server forwards to the API. Set `VITE_API_URL` when building if the API lives elsewhere.

## Run the app

```bash
npm run seed --prefix server    # optional: adds the demo data
npm run dev --prefix server     # API on http://localhost:5000
npm run dev --prefix client     # in a second terminal: app on http://localhost:5173
```

Open <http://localhost:5173> and log in with a demo account, or register your own.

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

## Put it online

The API runs on Render ([render.yaml](render.yaml)) and the client on Vercel ([client/vercel.json](client/vercel.json)).

1. **Database:** use a separate MongoDB Atlas database, allow connections from Render, and add the demo data by running `npm run seed --prefix server` with `MONGODB_URI` set to it. The demo passwords are public, so keep nothing private in it.
2. **API:** in Render, create a Blueprint from this repository. Enter `MONGODB_URI`, and the client's address as `CLIENT_ORIGIN`.
3. **Client:** in Vercel, import this repository with `client` as the root directory. Set `VITE_API_URL` to the API's address followed by `/api`.

On Render's free plan the API sleeps after 15 minutes without visitors, and the next request takes about a minute.

## Tests

```bash
npm test --prefix server    # Jest and Supertest, on an in-memory replica set
npm test --prefix client    # Vitest and React Testing Library
```

The first server run downloads a MongoDB binary.

## How I used Code0

[Code0](https://marketplace.visualstudio.com/items?itemName=frigga.code0) is an AI coding extension from [Frigga Cloud](https://www.frigga.cloud/codezero). I started from a written specification, [Project-Details.md](Project-Details.md). Code0 turned it into a plan of full-stack steps, which I approved before any code was written. The plan's checklist is in [.code0/tasks](.code0/tasks/6b264ce21b66acaa64ce6cef.md). Code0 then worked through it in small tasks, each saved as its own commit named `code0: task …`, so its work can be read one piece at a time.

### Tasks I used it for

1. **Project foundation and login**: the Express and React projects, registration and login with JWT, shared error handling, and the first tests.
2. **Teams and roles** : team membership, the permission rules and their tests, and the team pages.
3. **Incident data model and permissions** : incidents, numbered revisions, and the policy that decides who can do what.
4. **Incident API and its tests**: creating, editing, listing and filtering incidents, with a version saved for every change.
5. **Incident screens** : the filterable list, the Markdown form and the detail page, with tests.

### Understanding the code

Code0's **Code Graph** draws the project as a map of modules, files and routes. It helped me:

- see how the modules depend on each other;
- find where each route is defined;
- see which files a route or module depends on.

### What changed after review

- Adding a team member used a dropdown of users. It now takes an email address.
- Incidents had one assignee. They now have up to 10, with a script to convert older data.
- Login was hardened, and people can now only look up users on their own teams.
- Bold text with stray spaces in Markdown was not displayed properly, and now is.

### My experience

- **Interface:** I found it a bit complex to use.
- **Speed:** each task took too long to finish.

## Known limitations

- No real-time updates: reload to see other people's changes.
- No email or chat notifications, including for escalations.
- Fixed roles, and no file attachments.
- Comments can't be edited or deleted.
- A Team Lead can approve a resolution they proposed themselves.
- No password reset. Login tokens can't be revoked one by one, only by deactivating the account.
- The login rate limit counts by IP address. Behind a proxy, set `TRUST_PROXY`, or all users share one limit.
