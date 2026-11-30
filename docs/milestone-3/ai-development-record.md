# AI-Assisted Development Record

What AI assistance was used on RepLog, where, and what we did with what it
produced. Written to be auditable rather than flattering: the interesting
entries are the ones where the output was wrong, or right for the wrong
reason, and what that changed about how we used it.

**Tool:** Claude (Anthropic), used conversationally through a chat interface
with access to the repository.

---

## 1. Where it is recorded

AI assistance is recorded in git rather than asserted here. Every commit
produced with assistance carries a `Co-Authored-By: Claude` trailer, so the
record is verifiable from the repository itself:

```bash
git log --grep="Co-Authored-By: Claude" --oneline
```

Seven of nineteen non-merge commits carry the trailer. They are concentrated
in Milestones 2 and 3; Milestone 1 was written by hand.

| Milestone | Assistance |
|---|---|
| 0 — Propose It | Proposal structure and review; personas drafted by AI, edited by us |
| 1 — Build It | None recorded. Schema, API, and client written by hand |
| 2 — Test It | Search/filter, personal records, rate limiting, test suites, security docs |
| 3 — Ship It | Containerization, deployment config, routines, lint and CD setup, docs |

---

## 2. What it was used for

**Generating code against patterns we had already set.** By Milestone 2 the
codebase had firm conventions — every repository function takes `userId`,
validation returns `{ value }` or `{ errors }`, a not-authorized response is
404 rather than 403. AI was effective at writing new code that followed those
conventions, because the conventions were already visible in the files it
could read. This was the highest-value use.

**Writing adversarial tests.** Asking for tests from an attacker's point of
view — SQL injection payloads, one user requesting another's records, a
routine outliving its source workout — produced cases we would not have
thought to write. One of them found a real bug (section 3).

**Documentation.** The threat model, OWASP review, QA plan, and this
document were drafted with assistance and then edited. The drafting is
genuinely faster; the editing is where the accuracy comes from, because the
first draft tends to describe an idealized project rather than ours.

**Explaining its own output.** When something was unclear — why `EXISTS`
instead of a join, why the rate limiter skips successful logins — asking for
the reasoning was how we decided whether to keep it.

---

## 3. What it got wrong

The useful part of this record.

**A real bug, caught by its own test.** While writing SQL-injection tests for
the history search, one assertion failed: searching for `%` returned every
workout. Bind parameters had correctly prevented injection, but `%` and `_`
inside a `LIKE` value are still wildcards. The fix was to escape the term and
add `ESCAPE '\'`.

Worth being precise about what happened: the same assistant wrote both the
bug and the test that caught it. The test was valuable because it checked
behaviour from outside, not because the author was infallible — and that is
the general lesson. Output is worth what you can verify about it.

**A test that hung the suite.** A first attempt at testing production cookie
behaviour used `jest.resetModules()` and re-required the app, which created
a second connection pool that was never closed. The suite hung until it was
killed. The fix was to add an explicit `secureCookies` option to `createApp`
instead — a cleaner seam, and the kind of design improvement that only
appears once something fails.

**A test that depended on the developer's machine.** A TLS-selection test
passed locally and would have failed for anyone whose `.env` set
`DATABASE_SSL`. Caught by running it, not by reading it.

**Export order silently broken.** A suggested edit placed
`module.exports.sslOption = sslOption` *before* `module.exports = pool`,
which overwrites it. It would have thrown at import time. Caught on review
of the generated file.

**Confident wrong details about library APIs.** Assertions were written for
separate `RateLimit-Limit` and `RateLimit-Remaining` headers; the library's
`draft-7` mode sends one combined header. The test failed, the real behaviour
was checked, the assertion was corrected. This is the characteristic AI
failure: plausible, specific, and wrong, and it looks exactly like correct
output until it is run.

**Documentation describing work that had not happened.** A draft of this
milestone's report described deployment as complete before anything was
deployed. Reading generated documents against reality — rather than for
tone — is a necessary step.

---

## 4. What we did not use it for

- **Deciding what to build.** Scope came from the backlog we wrote.
- **Merging anything unreviewed.** Every change arrived by pull request and
  was read by the other team member.
- **Credentials or deployment accounts.** Done by hand, deliberately.
- **Claiming understanding we did not have.** Where a generated explanation
  did not make sense, we asked until it did or rejected the code. A
  contribution statement is a claim about authorship; an unread merge would
  make it false.

---

## 5. What we would tell the next team

**Set conventions first.** AI output was markedly better in Milestone 2 than
it would have been in Milestone 1, because by then the codebase had patterns
to imitate. Generating code into an empty repository produces generic code;
generating into an opinionated one produces code that fits.

**Ask for tests before asking for confidence.** Every real defect in this
project was found by running something, never by reading it — including the
defects in AI-written code, and including the one its own test caught.

**Review generated code the way you would review a stranger's.** It is
fluent, which makes it read as correct. The export-order bug and the hanging
test would both have been caught by an ordinary careful read; neither was
subtle, but both were easy to skim past.

**Verify documentation against the system.** Generated prose drifts toward
describing the project as it should be. Ours claimed a deployment that did
not exist yet.

**Keep the record as you go.** The `Co-Authored-By` trailer costs nothing at
commit time and makes this document a summary of fact rather than a
reconstruction from memory. Writing it retrospectively would have been
guesswork.
