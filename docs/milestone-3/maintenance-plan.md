# Maintenance Plan

What happens to RepLog after the semester ends. Written to be accurate rather
than reassuring: this is a course project maintained by two students who are
about to stop working on it.

---

## 1. Support commitment

**Through the end of the grading period:** both team members respond to
anything that stops the application working — the site being down, a failed
deploy, a database problem. Expected response within a day.

**After that:** the project is in maintenance mode. No new features, no
guaranteed response. The repository stays public and deployable so anyone can
run it, and the deployment stays up as long as the free tiers allow.

Saying so plainly matters more than promising support that will not arrive.
A reader can decide what to rely on.

---

## 2. Routine maintenance

| Task | Frequency | Owner | How |
|---|---|---|---|
| Review Dependabot pull requests | Weekly while active | Alternating | CI must be green; merge grouped updates |
| Check the deployment answers | Weekly while active | Ansel | Open the public URL; `/api/health` returns `{"ok":true}` |
| Review Render logs for errors | Monthly while active | Nhan | Render dashboard → Logs |
| Confirm the Neon project is live | Monthly while active | Nhan | Neon dashboard; a suspended project is the top risk (R1) |
| Verify a clean clone still runs | Each semester | Either | Follow the README on a fresh machine |

The last one catches the failure mode that bit us during Milestone 2: the
setup instructions said to use Docker Compose, and neither of us had actually
followed them on a clean machine, so a broken path went unnoticed.

---

## 3. Known issues, in the order they should be fixed

These come from the risk register and the Milestone 2 OWASP review. Ordered
by value, not by effort.

1. **Move rate-limit counters out of memory** (R3). Security-relevant and the
   one real weakness in a control we shipped. A Postgres table is enough.
2. **Structured logging of authentication events** (R7). The weakest OWASP
   category. Without it, a successful attack is invisible.
3. **Password reset** (R-accepted). A user who forgets their password has no
   recovery path. The most user-visible gap in the product.
4. **PostgreSQL row-level security** (R6). Makes data isolation structural
   rather than conventional.
5. **Automated client-side tests.** React components are covered only by a
   manual checklist today.
6. **Secret scanning in CI** (R2). Cheap; closes the one gap in an otherwise
   solid credential story.

---

## 4. How to pick this project up

Someone arriving cold should read, in order:

1. `README.md` — what it is, how to run it
2. `docs/milestone-3/final-report.md` — architecture and current state
3. `docs/milestone-2/threat-model.md` — the security properties and why
4. `docs/milestone-3/risk-register.md` — what is known to be fragile
5. This file

Then run the test suite. 127 tests against a real database will tell you more
about the system's actual behaviour in two minutes than reading the source
for an hour.

**Conventions worth keeping:**

- Every data-layer function takes `userId` and filters on it. This is not
  style; it is the mechanism preventing one user from reading another's data.
- Another user's record returns 404, never 403. A 403 confirms the record
  exists.
- All user input goes through bind parameters.
- A new data-layer query gets an isolation test written from an attacker's
  point of view.
- `main` is protected; everything arrives by reviewed pull request.

---

## 5. Operational runbook

**Site returns 502 or will not load.** First check whether it is a cold start
(free tier, 30–60 seconds after idle) — wait a minute and retry. If it
persists, check Render logs for a crash loop, which is most often a failed
migration or a missing environment variable.

**A deploy fails.** The build log names the step. If migrations failed, the
previous instance keeps serving; fix the migration and push. If the build
failed, CI will have failed on the same commit first.

**A deploy succeeded but the app is broken.** Roll back from Render's Deploys
tab — redeploy the last good build. Then revert the commit so the repository
and the deployment agree.

**Login succeeds but immediately logs out.** The session cookie is not
sticking. Check `trust proxy` is on and `NODE_ENV=production`; without it
Express treats proxied requests as insecure and withholds the `Secure`
cookie. There is a test for this exact failure in
`server/test/deployment.test.js`.

**Database connection errors.** Check the Neon project is not suspended, then
that `DATABASE_URL` is still correct. Neon rotates credentials if the project
is recreated.

**Needing to reset the demo data.** Run `node src/db/seed.js` from Render's
shell. The script deletes and recreates only the two demo accounts, so it is
safe to run repeatedly and leaves other data alone.

---

## 6. Cost

Everything is on a free tier today: Render web service, Neon Postgres, GitHub
Actions (public repository), Dependabot. Total cost is zero and there is no
payment method on either account, so nothing can silently start billing.

If the project needed to be reliable rather than merely available, the first
dollars should go to a paid Render instance — that alone removes cold starts
and permits more than one instance, which in turn makes the rate-limit fix
(R3) necessary rather than merely advisable.
