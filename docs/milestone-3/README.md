# Milestone 3 — Ship It

Everything submitted for Milestone 3, and where it lives.

| Deliverable | Location |
|---|---|
| Complete working application | `main` at tag `milestone-3`, release `v1.0` |
| Public deployment URL | Top of the root `README.md` |
| GitHub repository | <https://github.com/ansel-stinnett/replog> |
| Final report | [`final-report.md`](final-report.md) |
| Local setup instructions | Root [`README.md`](../../README.md) — tested from a clean clone |
| Deployment guide | [`deployment.md`](deployment.md) |
| CI/CD evidence | `.github/workflows/ci.yml`, `deploy.yml`; Actions tab |
| Code-quality evidence | ESLint configs; `evidence/lint-output.txt` |
| Coverage evidence | `evidence/coverage-summary.txt`; CI build artifact |
| AI-assisted development record | [`ai-development-record.md`](ai-development-record.md) |
| Risk register | [`risk-register.md`](risk-register.md) |
| Maintenance plan | [`maintenance-plan.md`](maintenance-plan.md) |
| Retrospective and contributions | [`retrospective.md`](retrospective.md) |
| Demonstration script | [`demo-script.md`](demo-script.md) |
| Feature evidence | `evidence/routines/` |

---

## What changed in Milestone 3

**The application is deployed.** One Render web service built from the
repository's Dockerfile, backed by Neon Postgres. Express serves both the API
and the built React client, so the deployment is a single origin and the
session cookie stays first-party. Details and the reasoning are in
[`deployment.md`](deployment.md).

**Routine templates shipped** (backlog stories #9 and #10) — the feature the
Milestone 2 report named as first in line for this milestone, and the gap in
the Priya persona from the original proposal. A routine is a plan; a workout
is a record. Editing or deleting a routine never changes a session already
logged.

**The project has linting for the first time.** ESLint across both packages,
with rules chosen to catch bugs rather than enforce style. It found three
issues on its first run, one a genuine defect: a failed migration discarded
the underlying Postgres error, which matters now that migrations run during
deploy.

**CI got a Docker job.** Every pull request builds the deployment image and
smoke-tests it — migrate, boot, health check, serve the client, survive a
deep link. A broken Dockerfile is now caught in review rather than at deploy
time.

**Two Milestone 2 security gaps closed.** `helmet` security headers with a
tailored CSP (OWASP A05), and Dependabot for automated dependency updates
(A06).

---

## Numbers

| | M1 | M2 | M3 |
|---|---|---|---|
| Tests | 39 | 92 | **127** |
| Test suites | 4 | 9 | **11** |
| Statements | 89.9% | 94.1% | **93.0%** |
| Lines | 94.6% | 97.4% | **96.9%** |
| Functions | 92.7% | 98.5% | **97.9%** |
| Branches | 73.1% | 78.2% | **78.4%** |

Statement coverage dipped slightly because deployment and routine code added
more lines than the new tests covered proportionally. We left the threshold
at 85% rather than chase the number; the reasoning is in the Milestone 2 QA
plan and still holds.

---

## Known limitations

Carried forward honestly rather than quietly dropped. Each appears in the
risk register with a severity and a fix.

- Rate-limit counters are in memory, so they reset when the instance restarts
  (R3). The top security item for any continuation.
- No structured security logging. OWASP A09 remains the weakest category
  (R7).
- No password reset flow; a user who forgets their password cannot recover.
- No automated client-side tests. React components are covered by a manual
  checklist.
- Free-tier cold starts make the first request after idle take 30–60 seconds
  (R4).
- Data isolation is enforced by convention plus tests, not by row-level
  security (R6).
