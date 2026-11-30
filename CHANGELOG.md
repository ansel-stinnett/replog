# Changelog

All notable changes to RepLog are recorded here. Format based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/); this project uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [1.0.0] — 2026-12-01  ·  Milestone 3 (Ship It)

First released version. The application is deployed, the last deferred
feature shipped, and the project has linting and a deployment pipeline.

### Added

**Routine templates** (backlog stories #9, #10) — the feature the Milestone 2
report named as first in line for this milestone
- Save any logged workout as a reusable routine; targets are taken from the
  heaviest set of each exercise, which is the working weight rather than the
  warm-up
- Start a new workout prefilled from a routine
- Create and edit routines directly
- A routine is a plan and a workout is a record: editing or deleting a
  routine never changes a session already logged, because starting a workout
  copies values rather than linking to them

**Deployment**
- Multi-stage Dockerfile; the image runs as a non-root user under `dumb-init`
  so `SIGTERM` reaches Node and the graceful shutdown runs
- Express serves the built client in production, so the deployed app is a
  single origin and the session cookie stays first-party
- SPA fallback for deep links; hashed assets cached immutably, the shell not
- Postgres TLS selected from the connection string, so a managed provider
  connects with certificate verification while local and CI databases do not
- Pending migrations applied at startup before traffic is accepted
- `render.yaml` blueprint: the deployment defined as code, with the database
  URL prompted for and the session secret generated, so no credential is
  committed

**Code quality and CI/CD** (the project previously had no linter)
- ESLint across both packages, with rules chosen to catch bugs rather than
  enforce style
- A fast lint job in CI ahead of the test suites
- A Docker job that builds the deployment image and smoke-tests it: it must
  migrate, boot, answer its health check, serve the client and survive a deep
  link
- `deploy.yml`, a gated deploy that runs only after CI passes on the same
  commit and waits for Render to report the release live
- Dependabot for grouped weekly dependency updates

**Security**
- `helmet` security headers with a tailored CSP, HSTS in production
  (closes the Milestone 2 OWASP A05 gap)
- Dependabot closes the A06 gap

**Documentation**
- Final report, deployment guide, risk register, maintenance plan,
  AI-assisted development record, retrospective, demonstration script
- README setup now documents both Docker Compose and a locally installed
  PostgreSQL, with troubleshooting

### Fixed

- A failed migration discarded the underlying Postgres error, leaving a
  deploy failure undiagnosable from its log. The cause is now attached.
  Found by ESLint on its first run.

### Changed

- Test count 92 → 127; statement coverage 94.1% → 93.0%, still well above
  the 85% threshold. The dip is because deployment and routine code added
  more lines than the new tests covered proportionally; we report it rather
  than padding the suite.

---

## [0.2.0] — 2026-11-02  ·  Milestone 2 (Test It)

Expands the Milestone 1 MVP with two user-facing features, a security
control, and a substantially larger test suite.

### Added

**History search and filtering** (backlog story #11)
- `GET /api/workouts` accepts optional `search`, `from`, and `to` query
  parameters; with none supplied, behaviour is unchanged from Milestone 1
- Search matches a workout's note or any of its exercise names
- Date range filters are inclusive at both ends
- Filter controls on the history page, debounced so typing does not fire a
  request per keystroke, with out-of-order responses discarded
- Empty results distinguish "no workouts yet" from "nothing matched", and
  offer to clear the filters

**Personal records** (backlog story #12)
- The heaviest set ever recorded for each exercise, with reps and date
- Exposed on `GET /api/exercises` and on the progress endpoint
- Ties on weight break to the higher rep count, then to the earlier date, so
  the record credits the session that first achieved it
- The progress page marks a record set in the most recent session

**Security: authentication rate limiting** (OWASP A07)
- 5 failed login attempts per IP + email per 15 minutes
- 60 requests per IP per 15 minutes across all auth routes
- Only failed attempts count, so a correct password is never thrown away and
  an attacker cannot lock a victim out by deliberately failing
- `scripts/security-evidence.sh` reproduces the before/after demonstration

**Testing and quality**
- End-to-end integration tests covering complete user journeys
- Error-handling tests asserting that stack traces, SQL, and file paths never
  reach the client
- Coverage thresholds enforced in CI (85% statements, 90% lines, 90%
  functions, 70% branches)
- Test count grew from 39 to 92; statement coverage from 89.9% to 94.1%

**Documentation**
- Threat model (`docs/milestone-2/threat-model.md`)
- OWASP Top 10 review (`docs/milestone-2/owasp-review.md`)
- QA plan with Definition of Done and review checklist (`docs/milestone-2/qa-plan.md`)
- This changelog

### Fixed

- Search terms containing `%` or `_` were treated as SQL `LIKE` wildcards, so
  searching for `%` returned every workout. The term is now escaped and the
  pattern uses `ESCAPE '\'`. Not an injection vulnerability — bind parameters
  already prevented that — but the same class of mistake. Found by our own
  test before review.

### Security

- Closed the unlimited-password-guessing gap described above. Before this
  release, an attacker could try passwords against a known email as fast as
  the server would answer.

---

## [0.1.0] — 2026-09-28  ·  Milestone 1 (Build It)

First working end-to-end MVP.

### Added

- Account registration and login with bcrypt-hashed passwords (cost 12) and
  server-side sessions stored in PostgreSQL
- Generic error messages and a dummy hash comparison for unknown emails, so
  responses do not reveal which addresses are registered
- Session ID regeneration on login, closing session fixation
- Create, read, update, and delete workouts with exercises and sets
- Workout history, newest first
- Per-exercise progress chart of top set weight over time
- Profile page with display name and basic stats
- Per-user data isolation enforced in the data layer, with tests written from
  an attacker's point of view (story #6)
- Multi-screen responsive React client
- Docker Compose for local development, forward-only migration runner, and a
  seed script with demo accounts and eight weeks of sample history
- GitHub Actions CI running the server suite and a client build

---

## [0.0.1] — 2026-09-21  ·  Milestone 0 (Propose It)

- Project proposal, README, prioritized backlog, and initial architecture

[1.0.0]: https://github.com/ansel-stinnett/replog/releases/tag/v1.0
[0.2.0]: https://github.com/ansel-stinnett/replog/releases/tag/v0.2.0
[0.1.0]: https://github.com/ansel-stinnett/replog/releases/tag/v0.1.0
[0.0.1]: https://github.com/ansel-stinnett/replog/releases/tag/v0.0.1
