# Semester Retrospective

RepLog, built across four milestones by a two-person team. What worked, what
did not, and what we would do differently — written for the next team as much
as for the grader.

---

## What the semester produced

| | M0 | M1 | M2 | M3 |
|---|---|---|---|---|
| Tests | 0 | 39 | 92 | **127** |
| Statement coverage | — | 89.9% | 94.1% | **93.0%** |
| Features | — | 5 | 7 | **9** |
| Deployed | no | no | no | **yes** |

Commits: 19 non-merge across the semester, every one reaching `main` through
a reviewed pull request.

---

## What worked

**Enforcing data isolation in the data layer rather than the UI.** Every
repository function takes `userId` and filters on it. The decision was made
in Milestone 1 and paid off three times: each new feature — search, personal
records, routines — inherited the property instead of re-implementing it. The
function signature makes the mistake hard to make.

**Writing tests from an attacker's point of view.** "Can Bob read Alice's
workout?" found more than "does this return the right rows?" ever did. Every
real defect this semester was found by running something, never by reading
it.

**Branch protection from the first week.** Setting it up in Milestone 0 took
two minutes and meant Milestone 2's code-review evidence already existed
rather than having to be manufactured. The cheapest decision of the semester
by a wide margin.

**Writing down what we deferred.** Each milestone report named what was not
done and why. That turned scope cuts into decisions instead of omissions, and
Milestone 3 closed the biggest one — routine templates, promised in the
Milestone 2 report as first in line.

---

## What did not work

**We never ran our own setup instructions.** The README told the grader to
use Docker Compose. Neither of us had followed it on a clean machine. In
Milestone 2 we discovered Docker had never worked in Ansel's WSL environment
and the test database did not exist locally — the suite had only ever run in
CI. The documentation was plausible and untested, which is the same failure
mode as untested code. We now verify a clean clone each milestone.

**Contribution was uneven for most of the semester.** Commits ran roughly 11
to 3 in Ansel's favour through Milestone 2. The course grades individually,
and we should have had the conversation in September rather than the week of
the final milestone. Milestone 3 split the work two PRs each, which is what
the whole semester should have looked like.

**We left all the deployment work to the end.** Everything in Milestone 3 —
containerization, hosting, CI/CD, linting — was new work in the final week.
Had the application been deployed after Milestone 1, every later milestone
would have been verified against something real, and the deadline would not
have depended on provisioning accounts for the first time.

**The project had no linting until the final milestone.** Adding it found
three issues immediately, one a genuine bug: a failed migration discarded
the underlying Postgres error. That bug mattered more in Milestone 3 than it
would have in Milestone 1, because migrations now run during deploy — but it
had been there the whole time, and a tool we could have installed in week one
would have found it.

---

## What surprised us

**Tests found bugs in the tests.** Two of this semester's defects were in
test code: one hung the suite by leaking a connection pool, one passed or
failed depending on a developer's `.env`. Test code is code.

**Coverage went slightly down while quality went up.** 94.1% to 93.0% across
Milestone 3, because deployment and routine code added more lines than the
new tests covered proportionally. We left the threshold at 85% rather than
chase the number. A threshold set at current coverage fails the build on any
honest refactor, which teaches people to lower the threshold instead of
writing tests.

**The security control was the easiest thing to get subtly wrong.** Rate
limiting took an hour to implement. The design decision that mattered —
counting only *failed* logins, so an attacker cannot lock a victim out of
their own account — took longer to reason about than the code took to write.
Counting successes would have been a denial-of-service tool wearing a
security control's clothes.

---

## What we would do differently

1. **Deploy after Milestone 1.** Everything downstream gets verified against
   something real, and the last week stops being about provisioning.
2. **Lint from day one.** It costs ten minutes and finds real bugs.
3. **Have the contribution conversation in September.** Splitting work
   evenly is easier to arrange early than to correct late.
4. **Run our own setup instructions on a clean machine, every milestone.**
   Untested documentation fails exactly like untested code.
5. **Write the threat model in Milestone 1, not Milestone 2.** Most of it
   described decisions already made. Writing it earlier would have shaped
   them instead of describing them.

---

## Final contribution statements

**Ansel Stinnett** owned the application's user-facing surface and the
repository's engineering process across the semester. He designed the REST
API contract and the data model, implemented authentication and session
handling, and built the workout logging, history, and progress features that
made up the Milestone 1 MVP. In Milestone 2 he added history search with date
filtering and the personal-records feature, including the SQL-escaping fix
found while writing injection tests. In Milestone 3 he containerized the
application, implemented production static serving and TLS-aware database
connections, authored the Render deployment blueprint, and built the routine
templates feature. He set up and maintained the repository, branching model,
pull-request workflow, and release tagging throughout.

**Nhan Trinh** owned the project's data layer and its quality and security
engineering. He built the database schema and migration runner, the seed
data, and the data-isolation tests that established the per-user
authorization guarantee the rest of the application depends on. In Milestone
2 he implemented the authentication rate-limiting control with its
before-and-after evidence, built the end-to-end integration and
error-handling test suites, and introduced the coverage thresholds enforced
in CI; he also authored the threat model, OWASP Top 10 review, and
quality-assurance plan. In Milestone 3 he built the CI/CD pipeline, added
linting across both packages, configured automated dependency updates, and
wrote the risk register and maintenance plan.

Both members reviewed every pull request the other opened, and no change
reached `main` unreviewed.
