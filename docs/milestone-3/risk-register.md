# Risk Register

Risks to RepLog as it now stands: deployed, in use, and maintained by two
students whose semester is ending. Each entry says what could go wrong, how
likely it is, what it would cost, what we have already done, and what remains.

Likelihood and impact are rated Low / Medium / High. Severity is the
combination, and the table is ordered by it.

---

## R1 — Free-tier database expires or is deleted · **Severity: High**

*Likelihood: Medium · Impact: High*

**The risk.** The application is worthless without its database. Neon's free
tier does not expire on a timer, but it does suspend projects after a long
period of inactivity, and a free account can be reclaimed under policies we
do not control.

**Mitigation in place.** We chose Neon over Render's bundled Postgres
specifically because Render's free database is deleted after 30 days — a
grader opening the link five weeks after submission would have found a dead
application. Neon's does not expire that way. The schema lives in version
control as migrations, so the structure is never only in the hosted database.

**Residual.** There are no automated backups of the data itself. If the
project were deleted, the schema could be recreated in minutes and the demo
data reseeded, but any real user data would be gone.

**If it happens.** Create a new Neon project, update `DATABASE_URL` in
Render, redeploy. Migrations run on boot and rebuild the schema; `npm run
seed` restores the demo accounts. Roughly 10 minutes.

---

## R2 — A secret is committed · **Severity: High**

*Likelihood: Low · Impact: High*

**The risk.** A `.env` file or a pasted connection string in a commit. Git
history is permanent, and the repository is public, so a leaked Neon URL
means an open database.

**Mitigation in place.** `.env` is gitignored and only `.env.example` is
committed, with no real values. `render.yaml` marks `DATABASE_URL` as
`sync: false`, so Render prompts for it rather than reading it from the
repository, and `SESSION_SECRET` uses `generateValue`, so no human ever
handles it. `.dockerignore` keeps `.env` out of image layers.

**Residual.** Nothing scans commits for secrets. A careless `git add -f`
would still get through.

**If it happens.** Rotate first, scrub second: generate a new Neon password
and update Render immediately, because the credential is already public and
rewriting history does not un-publish it.

---

## R3 — Rate-limit counters reset on restart · **Severity: Medium**

*Likelihood: High · Impact: Medium*

**The risk.** Login throttling counts attempts in memory. Render's free tier
stops an idle instance and starts a fresh one, which clears the counters. An
attacker who can trigger or wait for a restart gets another five attempts,
and a future multi-instance deployment would multiply the effective limit by
the instance count.

**Mitigation in place.** The limiter still blocks sustained automated
guessing within a window, which is the common case. Passwords are bcrypt
hashed at cost 12, so each guess stays expensive regardless.

**Remaining work.** Move the counters into Postgres or Redis. This is the
top security item for any continuation of the project; it is listed in the
maintenance plan.

---

## R4 — Cold starts read as the app being broken · **Severity: Medium**

*Likelihood: High · Impact: Low*

**The risk.** A free-tier instance that has been idle takes 30–60 seconds to
answer the first request. Someone opening the link — a grader, for instance —
may reasonably conclude the application is down.

**Mitigation in place.** Documented in the README, the deployment guide, and
the final report, each time with the cause rather than just the symptom.

**Remaining work.** A paid instance removes it. An uptime pinger would also
work but amounts to using someone else's free tier to defeat the terms of
this one, so we have not done it.

---

## R5 — Both maintainers graduate or move on · **Severity: Medium**

*Likelihood: High · Impact: Medium*

**The risk.** This is a course project by two students. Once the semester
ends, nobody is on call. Dependency vulnerabilities accumulate, and a Neon or
Render policy change goes unnoticed.

**Mitigation in place.** Everything needed to run or redeploy the project is
in the repository: migrations, seed data, Dockerfile, deployment blueprint,
and setup instructions tested from a clean clone. Dependabot raises grouped
update pull requests, so the work arrives as reviewable changes rather than
discovery after a breach.

**Remaining work.** The maintenance plan states plainly who does what and for
how long, rather than implying indefinite support.

---

## R6 — Authorization regresses in a future change · **Severity: Medium**

*Likelihood: Low · Impact: High*

**The risk.** Per-user data isolation is the application's most important
security property. It is enforced by every data-layer function requiring a
`userId` argument — a convention, not something the database enforces. One
query written without it would leak another user's training log.

**Mitigation in place.** Isolation tests written from an attacker's point of
view run on every pull request, and each new feature adds its own: the
history filter, personal records, and routines each have tests proving one
user cannot reach another's rows. Code review has a mandatory check for it.
Coverage thresholds fail the build if test coverage drops.

**Remaining work.** PostgreSQL row-level security would make this structural
instead of conventional. It is the right long-term fix.

---

## R7 — No visibility into what the deployed app is doing · **Severity: Medium**

*Likelihood: Medium · Impact: Medium*

**The risk.** There is no structured logging, no record of authentication
failures as security events, and no alerting. A successful attack, or a
quietly broken feature, would probably go unnoticed until someone complained.
The Milestone 2 OWASP review named A09 as our weakest category and it is
still the weakest.

**Mitigation in place.** Render retains request and container logs, so a
problem can be investigated after the fact. Health checks restart a dead
instance automatically.

**Remaining work.** Structured logging of authentication events, and an
error-tracking service.

---

## R8 — A dependency vulnerability goes unpatched · **Severity: Low**

*Likelihood: Medium · Impact: Medium*

**The risk.** A CVE in a transitive dependency.

**Mitigation in place.** Dependabot proposes grouped weekly updates and
monthly Action updates; CI runs the full suite on each, so an update that
breaks something is caught before merge. The lockfile is committed and CI
installs with `npm ci`, so builds are reproducible.

**Residual.** Dependabot proposes; a human still has to merge. With nobody
maintaining the project, pull requests will pile up unreviewed.

---

## R9 — Migration fails during deploy · **Severity: Low**

*Likelihood: Low · Impact: High*

**The risk.** Migrations run at startup. A failing one leaves the service
unable to boot.

**Mitigation in place.** Each migration runs in its own transaction and rolls
back on failure, so a partial schema change cannot be left behind. The runner
is forward-only and idempotent, so restarts are safe. A failure now attaches
the underlying Postgres error as the cause, which is what makes it
diagnosable from a log — a gap ESLint caught during this milestone. Render's
health check keeps the previous instance serving until the new one is
healthy.

**Remaining work.** Migrations are not tested against a copy of production
data before deploy. With one real table set and no production users, that is
a reasonable trade today and would not be with real users.

---

## Risks accepted without mitigation

Stated rather than quietly omitted:

| Risk | Why accepted |
|---|---|
| No CSRF tokens | `sameSite=lax` on a same-origin JSON API with no cross-site form posts |
| No 2FA or password reset | Out of scope for one semester; no password reset is the more serious of the two |
| No automated client-side tests | React components covered by manual checks; the API they call is well covered |
| No load testing | Expected usage is a handful of users with a few hundred workouts each |
| No DDoS protection beyond Render's | Nothing about this application makes it a target |
