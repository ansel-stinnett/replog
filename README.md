# RepLog

A workout tracking web application. Users log exercises, sets, reps, and weight,
organize them into routines, and review their training history and progress over time.

**Course:** CS 415/515 — Software Design and Development
**Team:** Ansel Stinnett, Nhan Trinh
**Status:** Milestone 3 (v1.0) — complete, deployed application.

**Live:** <!-- REPLACE with your Render URL, e.g. https://replog.onrender.com -->

> The deployment runs on a free tier that sleeps when idle. The first request
> after a quiet period takes 30–60 seconds to wake it; it is not broken.

Milestone 3 documents — final report, deployment guide, risk register, maintenance
plan, AI record, retrospective — are in
[`docs/milestone-3/`](docs/milestone-3/README.md).
Milestone 2 documents — threat model, OWASP review, QA plan, evidence — are in
[`docs/milestone-2/`](docs/milestone-2/README.md). Milestone 1 design documents are in
[`docs/milestone-1/`](docs/milestone-1/README.md). Release history is in
[`CHANGELOG.md`](CHANGELOG.md).

---

## Problem

Workout records end up scattered across notes apps, paper notebooks, and memory,
or never get written down at all. That makes it hard to answer basic questions:
Am I lifting more than I was two months ago? When did I last train legs?
RepLog gives lifters one place to record a session and see progress without
maintaining a spreadsheet by hand.

## Target users

- **Primary:** people who train regularly and want a low-friction way to log
  sessions and see progress trends.
- **Secondary:** beginners who need structure — prebuilt routines and a clear
  record of what they did last time.

## MVP scope (Milestone 1)

**In scope**

- Account registration and login
- Create, edit, and delete a workout session
- Add exercises to a session with sets, reps, and weight
- View workout history, most recent first
- View a per-exercise progress view (weight over time)

**Out of scope for the MVP**

- Social features, sharing, following
- Mobile native apps
- Wearable or health-platform integrations
- Nutrition or calorie tracking
- Coach/client accounts

**Possible later features**

- Reusable routine templates
- Personal-record detection and highlights
- Rest timer
- CSV export

---

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| Frontend | React (Vite) | Team familiarity; component model fits a multi-screen UI |
| Backend | Node.js + Express | Same language across the stack; small, well-documented REST surface |
| Database | PostgreSQL | Relational data (users → workouts → exercises → sets) with real constraints |
| Auth | Session or JWT with hashed passwords | Required for per-user data isolation |
| Local dev | Docker Compose | One command to bring up API + database identically on any machine |
| CI | GitHub Actions | Lint and test on every pull request |

## Architecture

```
┌──────────────┐     HTTPS      ┌──────────────────┐     SQL     ┌──────────────┐
│   Browser    │ ─────────────▶ │  Express REST    │ ──────────▶ │  PostgreSQL  │
│  React SPA   │ ◀───────────── │  API             │ ◀────────── │              │
└──────────────┘   JSON         └──────────────────┘             └──────────────┘
                                        │
                                        │  auth middleware
                                        ▼
                                 session / token store
```

Main entities: `users`, `workouts`, `exercises`, `workout_exercises`, `sets`.

---

## Getting started

### Prerequisites

- Node.js 20 or later
- npm 10 or later
- Git
- PostgreSQL 16 — either via Docker Compose (below) or installed locally

### Setup

```bash
git clone https://github.com/ansel-stinnett/replog.git
cd replog

# copy the example environment file; the defaults match the Docker database
cp .env.example .env
```

**Start a database.** Either route works; pick one.

*Option A — Docker Compose (recommended):*

```bash
docker compose up -d db
```

This creates both `replog` and `replog_test` with the user and password the
`.env.example` defaults expect.

*Option B — a PostgreSQL already installed on your machine.* Docker is not
available in every environment, including some WSL setups, so this path is
supported and tested. Create the role and both databases once:

```bash
sudo -u postgres psql -c "CREATE ROLE replog LOGIN PASSWORD 'replog';"
sudo -u postgres createdb -O replog replog
sudo -u postgres createdb -O replog replog_test
```

**Then, either way:**

```bash
# install dependencies
npm ci --prefix server
npm ci --prefix client

# create tables and load sample data
npm run migrate --prefix server
npm run seed --prefix server
```

**Run it** — two terminals, both left running:

```bash
npm run dev --prefix server    # terminal 1: API on :3001
npm run dev --prefix client    # terminal 2: client on :5173
```

The application will be available at `http://localhost:5173`. The client
proxies `/api` to the server, so there is only ever one origin to open.

### Environment variables

Documented in `.env.example`. No real secrets are committed to the repository.

| Variable | Purpose | Example |
|---|---|---|
| `DATABASE_URL` | Postgres connection string | `postgres://replog:replog@localhost:5432/replog` |
| `PORT` | API port | `3001` |
| `TEST_DATABASE_URL` | Database used only by `npm test` (wiped on every run) | `postgres://replog:replog@localhost:5432/replog_test` |
| `SESSION_SECRET` | Signs session cookies | *(generate a random value; command in `.env.example`)* |
| `NODE_ENV` | Runtime mode | `development` |

### Demonstration accounts

Created by the seed script:

| Email | Password | Notes |
|---|---|---|
| `demo@replog.test` | `demo1234` | Has ~8 weeks of sample workout history |
| `empty@replog.test` | `demo1234` | New account with no data, for first-run testing |

### Running tests

```bash
npm test --prefix server              # unit and integration tests
npm run test:coverage --prefix server # coverage report
```

```bash
npm run lint --prefix server          # ESLint; also runs in CI
npm run lint --prefix client
```

Tests run against `replog_test`, a separate database. The suite rebuilds it
from the migrations on every run, so it never touches your dev data.

> **`password authentication failed for user "replog"`** means the database
> exists but the role does not, or its password differs from `.env`. Create
> it with the commands in Option B above.
>
> **Using Docker and the test database is missing?** If the volume was
> created before `docker/initdb/` existed, run
> `docker compose down -v && docker compose up -d db` once to recreate it.

### API

The REST contract is documented in [`docs/milestone-1/design.md`](docs/milestone-1/design.md#api-contract).
All routes are under `/api`; everything except register, login, and health requires a session.

---

## Verification guide for the TA

1. Follow the setup steps above; the API and client should both start without errors.
2. Log in as `demo@replog.test`.
3. Create a new workout, add an exercise with two sets, and save it.
4. Confirm the new workout appears at the top of the history list.
5. Open the progress view for that exercise and confirm the new entry appears.
6. Edit that workout, then delete it, and confirm it disappears from history.
7. Log out, then log in as `empty@replog.test` and confirm the empty states on History and Progress.
8. Run the test command above and confirm the suite passes (92 tests).
   `test/isolation.test.js` is the automated check that one user can't read,
   edit, or delete another's workouts.

### Milestone 2 features

9. **Search.** On History, type `bench` in the search box. The list narrows to
   workouts containing a Bench Press, or whose note mentions it. Clear it and
   the full list returns.
10. **Date range.** Set From to a date about a month back and leave To empty.
    Only sessions on or after that date remain. Both ends are inclusive.
11. **Personal records.** On Progress, pick an exercise. The PR line shows the
    heaviest set ever logged for it, with reps and date. Log a heavier set for
    that exercise and the PR updates and is marked as set in your most recent
    session.
12. **Security control — rate limiting.** Log out. Try to log in as
    `demo@replog.test` with a wrong password six times. The first five are
    rejected normally; the sixth returns "Too many attempts." A correct
    password is also refused until the window passes, which is the control
    working as intended.

    From the command line, with the server running:

    ```bash
    ./scripts/security-evidence.sh
    ```

    Expect five `401`s followed by `429`s. Captured before-and-after output is
    in `docs/milestone-2/evidence/`.

    The limiter counts only *failed* attempts, so repeatedly logging in
    correctly never locks you out — verify by logging in successfully several
    times in a row.

13. **Coverage.** `npm run test:coverage --prefix server` prints the table and
    fails if coverage drops below the thresholds in `server/package.json`.

### Milestone 3 features

14. **Routines — save one.** Open any workout from History and choose
    **Save as routine**. Name it. The targets are taken from the heaviest set
    of each exercise in that session, which is the working weight rather than
    the warm-up.
15. **Routines — use one.** Go to **Routines** and press **Start** on it. A new
    workout opens prefilled with those exercises and sets. Change a weight and
    save; the session is recorded with your edit.
16. **Routines are independent of history.** Edit or delete that routine, then
    reopen the workout you logged from it. The workout is unchanged — a plan and
    a record are separate things.
17. **Deployment.** Open the live URL at the top of this README and sign in with
    the same demo account. Allow 30–60 seconds for the first request if the
    instance has been idle.
18. **Code quality.** `npm run lint --prefix server` and
    `npm run lint --prefix client` both pass clean. They also run in CI, as a
    separate job ahead of the test suites.
19. **CI/CD.** The Actions tab shows lint, server tests with coverage, client
    build, and a Docker job that builds the deployment image and smoke-tests it:
    the container must migrate, boot, answer its health check, serve the client,
    and survive a deep link.

Both the public URL and these local instructions should work. The deployment
does not replace reproducibility; `docs/milestone-3/deployment.md` covers
redeploying from scratch.

---

## Development process

- **Branching:** `main` is protected. Work happens on `feature/<short-name>` or
  `fix/<short-name>` branches.
- **Pull requests:** every change reaches `main` through a PR reviewed by the
  other team member. No direct pushes to `main`.
- **Commits:** Conventional Commits style — `feat:`, `fix:`, `docs:`, `test:`, `chore:`.
- **Issue tracking:** GitHub Issues, grouped in a GitHub Projects board.
- **Sprints:** one week.
- **Definition of Done:** code merged to `main`, tests written and passing,
  reviewed by the other member, README updated if setup changed, and the feature
  works end to end in a clean local checkout.

## Milestone plan

| Milestone | Goal | Tag |
|---|---|---|
| 0 | Proposal, repository, backlog, architecture | `milestone-0` (done) |
| 1 | Working end-to-end MVP with auth and logging | `milestone-1` (done) |
| 2 | Expanded features, tests, coverage, security controls | `milestone-2` (done) |
| 3 | Containerized, CI/CD, deployed at a public URL, `v1.0` | `milestone-3` (done) |

Every milestone tag points at a runnable version of the application.

## Repository layout

```
replog/
├── client/                 # React (Vite) frontend
│   └── src/pages/          # one component per screen
├── server/                 # Express API
│   ├── src/routes/         # HTTP layer: parse, validate, respond
│   ├── src/repositories/   # all SQL lives here
│   ├── src/middleware/     # auth guard, error handler
│   ├── src/db/             # migrations, runner, seed
│   └── test/               # Jest + Supertest
├── docs/                   # proposal and milestone design documents
├── docker/initdb/          # creates the test database on first start
├── .github/workflows/      # CI: server tests + client build on every PR
├── docker-compose.yml
├── .env.example
└── README.md
```

## Team

| Member | Focus |
|---|---|
| Ansel Stinnett | Ansel will design the REST API contract and implement authentication and the workout-logging features across the frontend and help with the backend. |
| Nhan Trinh | Backend and database development; testing and debugging support |

## Milestone 1 contributions

- **Ansel Stinnett:** Designed the REST API contract and implemented authentication, the workout and progress endpoints, and the React client. Set up CI and wrote the process, requirements, design, component-design, and UX documents.
- **Nhan Trinh:** Built the seed script and demo data, wrote the data-isolation test suite for story #6, and wrote the data model document. Reviewed and merged the MVP pull request.

## License

Coursework for CS 415/515. Not licensed for outside use.
