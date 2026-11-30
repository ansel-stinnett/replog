# RepLog — Final Report

CS 415/515 Software Design and Development · Milestone 3 (Ship It)
Ansel Stinnett · Nhan Trinh

---

## 1. What RepLog is

A workout tracking web application. A lifter records exercises, sets, reps
and weight; searches their training history; sees progress and personal
records per exercise; and saves sessions as reusable routines.

The problem from the original proposal has not changed: workout records end
up scattered across notes apps and paper, which makes basic questions hard to
answer. *Am I lifting more than I was two months ago? When did I last train
legs?* RepLog answers those without maintaining a spreadsheet.

Two personas drove the scope, and both are now served:

- **Marcus, 24, consistent lifter.** Trains four days a week, enters data
  one-handed between sets on a phone. Served by fast logging, history search
  and the progress view.
- **Priya, 19, new to the gym.** Follows a beginner routine and forgets what
  she lifted last week. Served by routine templates — the feature deferred
  from Milestone 2 and delivered here — and by plain-language labels.

---

## 2. Completed features

| Feature | Milestone | Backlog story |
|---|---|---|
| Account registration and login | 1 | #1, #2 |
| Create, edit, delete a workout | 1 | #3, #7 |
| Exercises with sets, reps and weight | 1 | #4 |
| Workout history, newest first | 1 | #5 |
| Per-user data isolation | 1 | #6 |
| Per-exercise progress over time | 1 | #8 |
| History search and date filtering | 2 | #11 |
| Personal records per exercise | 2 | #12 |
| Authentication rate limiting | 2 | security |
| Routine templates | 3 | #9, #10 |

Everything in the MVP scope defined in the proposal shipped, plus three of
the five P1 items.

**Routine templates** are the Milestone 3 feature. A routine is a plan; a
workout is a record of what happened. The two are deliberately separate:
editing a routine never rewrites a logged session, and deleting one never
removes the workouts performed from it. Starting a workout from a routine
therefore *copies* values rather than linking to them. Saving a session as a
routine takes targets from the heaviest set of each exercise — the working
weight, not the warm-up, which is what a lifter means by "save this".

---

## 3. Architecture

```
                    ┌──────────────────────────────┐
  Browser ──HTTPS──▶│  Render web service (Docker) │
                    │                              │
                    │  Express                     │
                    │   ├── helmet, rate limiting  │
                    │   ├── session (Postgres)     │
                    │   ├── /api/*  JSON API       │
                    │   └── /*      React SPA      │
                    └──────────────┬───────────────┘
                                   │ SQL over TLS
                                   ▼
                    ┌──────────────────────────────┐
                    │  Neon Postgres               │
                    │  users · exercises           │
                    │  workouts · workout_exercises│
                    │  sets · routines             │
                    │  routine_exercises           │
                    └──────────────────────────────┘
```

**Stack:** React (Vite) · Node.js + Express · PostgreSQL 16 · Docker ·
GitHub Actions · Render · Neon.

The stack is unchanged from the proposal. The justification there — that both
team members already worked in JavaScript and SQL, keeping the semester about
software-development practice rather than learning new languages — held up.

### Decisions worth defending

**Authorization lives in the data layer.** Every function in every repository
takes `userId` as a required argument and filters on it. There is no code
path that returns a row without an ownership check, because the function
signature will not allow one. This was decided in Milestone 1 and paid off
three times: search, personal records and routines each inherited the
property rather than re-implementing it.

**A not-authorized request returns 404, not 403.** A 403 confirms the record
exists, which lets an attacker enumerate valid IDs.

**One container serves the API and the client.** The deployed app is a single
origin, so the session cookie is first-party, there is no CORS configuration,
and production behaves like development (where Vite proxies `/api` to Express
for the same reason). It also means one deploy rather than two that can
disagree about which version is live.

**The database is at a different provider than the app.** Render's free
Postgres is deleted after 30 days; Neon's is not. A grader opening the link
weeks after submission still finds a working application.

**Migrations run at startup, forward-only.** A deploy cannot serve traffic
against a schema the code does not expect. Each migration runs in its own
transaction, so a failure cannot leave a half-applied schema. Undoing a
change means writing a new migration — a reversible-migration framework would
be more machinery than this schema justifies.

---

## 4. Testing

**127 tests across 11 suites**, up from 39 at Milestone 1.

| | M1 | M2 | M3 |
|---|---|---|---|
| Tests | 39 | 92 | **127** |
| Statements | 89.9% | 94.1% | **93.0%** |
| Lines | 94.6% | 97.4% | **96.9%** |
| Functions | 92.7% | 98.5% | **97.9%** |
| Branches | 73.1% | 78.2% | **78.4%** |

Thresholds (85% statements, 90% lines and functions, 70% branches) are
enforced in CI, so coverage cannot quietly erode. They sit deliberately below
actual coverage: a threshold set at the current number fails the build on any
honest refactor, which teaches a team to lower the threshold rather than
write tests.

Statement coverage dipped 1.1 points this milestone because deployment and
routine code added more lines than the new tests covered proportionally. We
chose to report that rather than pad the suite.

**Most tests are integration tests against a real PostgreSQL database.** That
is deliberate. The risks in this application are about how the pieces fit —
does the session carry, does the `WHERE user_id` clause hold, does a filtered
query still return the full exercise list. Mocking the database would test
the mocks rather than the SQL, and the SQL is where the risk lives.

New in Milestone 3:

- `routines.test.js` (21) — including that a routine outlives its source
  workout, that a logged workout is unaffected by later routine edits, and
  that another user's routine is reported as missing
- `deployment.test.js` (14) — TLS selection per connection string, SPA
  fallback and asset caching, security headers, and the session cookie behind
  a TLS-terminating proxy

That last pair matters most. In production the cookie is marked `Secure`;
Render terminates TLS at its edge and forwards plain HTTP with
`X-Forwarded-Proto: https`. Without `trust proxy`, Express treats every
request as insecure and refuses to set the cookie — login appears to succeed
and then silently does not persist. It is the most common way a working
application breaks on first deploy, and there is now a test asserting both
halves: the cookie is issued when the request is forwarded as HTTPS and
withheld over plain HTTP.

**Code quality.** The project had no linter until this milestone. ESLint now
runs across both packages, with rules chosen for bugs rather than style —
unused variables, floating promises, React's rules-of-hooks and
exhaustive-deps. It found three issues on first run. One was a genuine
defect: a failed migration discarded the underlying Postgres error, which is
exactly the information needed to diagnose a failure from a deploy log. Two
were the deliberate `const { passwordHash, ...user }` idiom that keeps a
sensitive field out of a response, so the rule was configured to allow it
rather than the code changed — flagging that pattern would push people toward
riskier code.

---

## 5. Security

The full threat model and OWASP Top 10 review are in `docs/milestone-2/` and
remain accurate. Milestone 3 closed two gaps they listed.

**A05 — Security Misconfiguration.** `helmet` now sets a content security
policy, `X-Frame-Options`, `X-Content-Type-Options` and HSTS in production.
The CSP allows `'unsafe-inline'` for styles because React writes inline style
attributes and the progress chart sizes its bars inline; that is recorded as
a known limitation rather than left unexplained.

**A06 — Vulnerable and Outdated Components.** Dependabot proposes grouped
weekly dependency updates and monthly Action updates, with CI running the
full suite on each. Previously `npm audit` was run by hand, which meant it
was run when someone remembered.

**A01 and A07 remain the two that matter**, and both are addressed:
authorization enforced structurally in the data layer with adversarial tests
on every feature, and login throttling that counts only failed attempts.
That last detail is the design decision worth highlighting: had successes
counted, an attacker could deliberately fail five times against a victim's
email and lock them out of their own account, turning the security control
into a denial-of-service tool.

**A09 — Logging and Monitoring is still our weakest category.** There is no
structured logging, no record of authentication failures as security events,
and no alerting. A successful attack would probably go unnoticed. We would
rather say so than claim otherwise.

---

## 6. Deployment and CI/CD

**Public URL:** listed at the top of the repository README.

One Render web service built from the repository Dockerfile — a multi-stage
build that compiles the client, installs production-only server dependencies,
and runs as a non-root user under `dumb-init` so `SIGTERM` reaches Node and
the graceful shutdown runs. Configuration lives in `render.yaml` as a
blueprint, so the deployment is reviewable in version control rather than
clicked into a dashboard. The database URL is prompted for and the session
secret generated by Render, so no credential is ever committed.

**CI** runs on every pull request: a fast lint job first, then server tests
with coverage, a client build, and a Docker job that builds the deployment
image and smoke-tests it — the container must migrate, boot, answer its
health check, serve the client shell and survive a deep link. A broken
Dockerfile is caught in review rather than at deploy time.

**CD** has two paths and the repository documents both. Render's own
auto-deploy is active by default: zero configuration, but it will deploy a
commit whose tests failed. `deploy.yml` is the gated alternative — it deploys
only after CI passes on the same commit, waits for Render to report the
release live rather than reporting success when the API accepts the request,
and then checks the public health endpoint. It stays dormant until its
secrets are configured, so it never fails a push.

---

## 7. Reproducing it locally

Full instructions are in the repository README and have been run from a clean
clone. Summary:

```bash
git clone https://github.com/ansel-stinnett/replog.git
cd replog && git checkout milestone-3
cp .env.example .env

docker compose up -d db          # or create the role and databases locally
npm ci --prefix server && npm ci --prefix client
npm run migrate --prefix server && npm run seed --prefix server

npm run dev --prefix server      # terminal 1
npm run dev --prefix client      # terminal 2
```

Then `http://localhost:5173`, signing in as `demo@replog.test` / `demo1234`.

The README documents two database routes, Docker Compose and a locally
installed PostgreSQL, because Docker is not available in every environment —
including the WSL setup one of us develops in. We learned that the hard way:
through Milestone 2 our instructions told the grader to use Docker Compose
and neither of us had followed them on a clean machine.

```bash
npm test --prefix server              # 127 tests
npm run test:coverage --prefix server # coverage, fails below threshold
npm run lint --prefix server          # clean
```

---

## 8. Known limitations

Each of these appears in the risk register with a severity and a fix.

| Limitation | Why it matters | Fix |
|---|---|---|
| Rate-limit counters in memory | Reset when the free-tier instance restarts; a multi-instance deploy would multiply the effective limit | Move to Postgres or Redis |
| No structured security logging | A successful attack would go unnoticed; OWASP A09 | Log authentication events; add error tracking |
| No password reset | A user who forgets their password cannot recover the account | Email-based reset flow |
| No automated client-side tests | React components covered only by a manual checklist | Vitest plus Testing Library |
| Free-tier cold starts | First request after idle takes 30–60 seconds | A paid instance |
| Isolation by convention, not constraint | A careless future query could leak data | PostgreSQL row-level security |
| No CSRF tokens | `sameSite=lax` only | Accepted: same-origin JSON API |

---

## 9. Contribution statements

**Ansel Stinnett** owned the application's user-facing surface and the
repository's engineering process. He designed the REST API contract and data
model, implemented authentication and session handling, and built the
logging, history and progress features of the Milestone 1 MVP. In Milestone 2
he added history search with date filtering and personal records, including
the SQL-escaping fix found while writing injection tests. In Milestone 3 he
containerized the application, implemented production static serving and
TLS-aware database connections, authored the Render blueprint, and built
routine templates. He maintained the repository, branching model,
pull-request workflow and release tagging throughout.

**Nhan Trinh** owned the data layer and the project's quality and security
engineering. He built the database schema, migration runner, seed data and
the data-isolation tests that established the authorization guarantee the
rest of the application depends on. In Milestone 2 he implemented
authentication rate limiting with its before-and-after evidence, built the
integration and error-handling suites, and introduced the coverage thresholds
enforced in CI; he authored the threat model, OWASP review and QA plan. In
Milestone 3 he built the CI/CD pipeline, added linting across both packages,
configured Dependabot, and wrote the risk register and maintenance plan.

Both members reviewed every pull request the other opened. No change reached
`main` unreviewed.

---

## 10. AI assistance

Portions of this project were developed with AI assistance (Claude). Commits
produced with assistance carry a `Co-Authored-By: Claude` trailer, so the
record is verifiable from the repository rather than asserted here:

```bash
git log --grep="Co-Authored-By: Claude" --oneline
```

Seven of nineteen non-merge commits carry it, concentrated in Milestones 2
and 3. `docs/milestone-3/ai-development-record.md` covers what it was used
for, what it got wrong — including a bug its own test caught, a test that
hung the suite by leaking a connection pool, and documentation that described
a deployment before one existed — and what we would tell the next team.
