# Decision log

Decisions made while building the plan in [PLAN.md](PLAN.md). Each entry lists the options that were on the table, the one picked, and why. Newest entries go at the bottom of each session.

Format: **D-number · topic** → options → ✅ choice → reason.

---

## Session: 17 Dec 2026 (autonomous build, 2:30 PM – 5:00 PM)

### Session summary

All work is on branch **`feature/phase-4-hybrid-pathway`**, one commit per part. `main` is untouched.

**What shipped**

| Area | What you can open | Plan phase |
|---|---|---|
| Hybrid Pathway | Status panel on `/specializations/:slug`, wizard `/specializations/:slug/plan`, pre-assessment `/specializations/:slug/assess/:courseKey`, credential form `/specializations/:slug/credential/:courseKey` | 4 |
| Admin | `/admin/credentials`, `/admin/recruiters`, `/admin/cities` | 4, 5, 8 |
| Jobs with affordability | `/jobs`, `/jobs/:id`; header, dock and footer now point here | 5 |
| Expense dashboard | `/cost-of-living`, `/cost-of-living/:city?compare=…` | 5 |
| Job Simulator | `/simulator`, `/simulator/:trackId`, `/verify/badge/:id` | 6 |
| Badge loop | Badge match on `/jobs`, badges on applications, profile and the recruiter pipeline on `/recruiter` | 6, 8 |
| Notifications | Bell in the header; credential reviews and 24 h / 2 h simulator reminders | 4, 6 |
| Learn section styling | Lavender hero bands, Courses / Specializations / My learning tabs, skeletons | 3 (V3) |
| Interview practice | Honest checklist feedback and saved history on `/job-simulator` | 6 |
| Specialization page | Full restyle around the pathway panel (D47) | 3 (V3), 4 |
| Lesson player | Focus layout: progress bar, outline drawer, sticky Previous / Next | 3 (V3) |
| My learning | "Your hybrid pathways" cards on `/learn` | 4 |
| Plus waitlist | One accessible dialog writing to `waitlist` (D49) | 7 |
| Fixes found along the way | Applicant self-hire hole in rules (D48), disabled Tailwind spacing (D50), notes page 600 px on phones, roles from the auth claim and a hung profile read (D52) | — |
| Navigation | Header and mobile dock keep the right section highlighted on inner pages; signed-in dock menu reaches My learning, Simulator and Notes | 1 |
| Demo | `npm run seed:demo` plus a walkthrough in the README | — |
| Docs and CI | README written; CI runs the two new end-to-end suites | 1, 9 |

**How it was verified** (all passing at the end of the session)

- `npm run lint`, `npm run typecheck`, `npm run build`
- `npm test`: 91 unit tests. The affordability engine has 100% statement, branch, function and line coverage.
- `npm run test:rules`: 47 allow/deny checks, covering every collection added this session
- `npm run test:pathway`: 24 emulator checks (test pass, test fail and cooldown, credential approve and reject, certificate gating, recruiter approval)
- `npm run test:simulator`: 16 emulator checks (locked, rework on a new variant, all tasks, badge, missed deadline)
- Every route checked at a true 390 px viewport for layout width and console errors.
- The signed-in app driven through its real UI against the emulators (D51): wizard, pre-assessment, credential upload → admin approval, job apply with the low-affordability warning, the full simulator run to the badge, and the recruiter dashboard.
- Screenshot reviews and UI runs caught real bugs the tests had missed: D31, D39, D48, D50, D52, the dashboard's 390 px fix and the notes page width.
- Accessibility spot-check on the 15 new or restyled routes (signed out): exactly one `h1` each, no images without `alt`, no unlabelled form controls.
- Final state at 4:25 PM: lint, typecheck, build, 93 unit tests, rules and both e2e suites all pass.

**Needs a human before launch**

1. **Review the AI-drafted content:** `functions/data/preAssessments.json` (120 questions) and the simulator tasks in `scripts/build-simulator.mjs`.
2. **Verify the 12 estimated Tier-2/3 cities** in `/admin/cities` against real listings, then tick "verified" (D23, D45).
3. **Deploy rules, indexes and functions** (`firebase deploy --only firestore:rules,firestore:indexes,storage,functions`). Functions need the Blaze plan (PLAN §10 risk 1).
4. **Pick the admins** (PLAN §10 risk 8) and run `scripts/admin.mjs bootstrap-admin` for them.

**Known gaps, left on purpose**

- Simulator `code` and `report` tasks need Judge0 and Claude keys (D33). AI feedback for interview practice likewise (D44).
- First-route JS is 289 KB gzip against a 200 KB budget. The cause is measured and the Phase 9 fix is written down (D46).
- The specialization page itself is still the old inline-styled layout; only the pathway panel is new (D13).
- Recruiter résumé viewing needs a signed-URL function (D41).

**Incident during the session.** While comparing bundle sizes I built `main` in a temporary git worktree that linked to the project's `node_modules` with a directory junction. Removing that worktree with `git worktree remove --force` followed the junction and deleted part of the real `node_modules`. No source files, commits or lockfiles were affected. I restored it with a clean `npm ci --ignore-scripts` from the lockfile and reran every check above; all pass. Lesson: never remove a worktree that contains a junction without unlinking the junction first.

### D1 · What to build this session
- A. Finish the open V3 styling tasks from Phase 3 (lavender hero, tab bar, skeletons)
- B. **Phase 4: Hybrid Pathway** (special feature 1)
- C. Phase 5: financial job recommendation
- ✅ **B first, then C if time is left.** Phases 0–3 are ticked in §8. Phase 4 is the next unbuilt phase and one of the three features the project is graded on. The open V3 items are cosmetic and can follow.

### D2 · Where commits go
- A. Commit straight to `main`, as earlier sessions did
- B. **Work on a feature branch `feature/phase-4-hybrid-pathway`** and commit there after each part
- ✅ **B.** The work is unreviewed and written without supervision. A branch keeps `main` deployable and lets you review or squash before merging. Every part is still committed on its own.

### D3 · Language for the pathway logic
- A. TypeScript (`pathway.ts`), as PLAN §5.1 suggests for new code
- B. **Plain JS with JSDoc types**, matching `catalog.js` and `affordability.js`
- ✅ **B.** Every recent feature module is JS, the Cloud Functions package is plain Node ESM with no build step, and `checkJs` is off. One TS file would add a second style without buying type safety anywhere it's used. Can move to TS later together with `catalog.js`.

### D4 · How a course is identified inside a pathway
- A. Map each specialization course to a catalog course in `coursedata.json`
- B. **Use `slugify(course name)` as a `courseKey`**
- ✅ **B.** Specialization courses (e.g. "Computer Vision") don't exist in the catalog, so there's nothing to map to. A name slug is stable, readable in Firestore, and a course with the same name in two specializations is credited once for both, which is the behaviour a learner expects.

### D5 · Which status wins when several apply
- A. Last write wins
- B. **Fixed precedence: credited → completed → pending review → in progress → required**
- ✅ **B.** Credit is the strongest evidence and can't be undone by starting the course later. A rejected claim falls back to required and keeps its reason on screen; the newest claim wins so a learner can resubmit. All of this is unit-tested in `pathway.test.js`.

### D6 · Course locking
- A. Lock each course until the previous one is done (the `locked` status in PLAN §3.1)
- B. **No locking in the hybrid pathway**
- ✅ **B.** The point of the hybrid pathway is to skip what you know, often out of order (e.g. credit course 3, learn course 1). The specialization JSON has no prerequisite data, so locking would be invented. The status stays defined in the design system for when prerequisites exist.

### D7 · Which questions a pre-assessment may use
- A. Fall back to the generic `"pre:*"` pool (3 questions) when a course has no bank, as quiz and final tests do
- B. **Only a course-specific bank of at least 6 questions; otherwise the test is not offered and the learner uses the credential route**
- ✅ **B.** A pass credits a whole course. Three generic questions can't justify that, and anyone could memorise them. When a course has no bank, its page says so honestly and the credential route still works.

### D8 · How much question content to write now
- A. A thin bank for all 64 specialization courses
- B. **Full banks for 2 specializations (Artificial Intelligence, Data Science): 8 courses × 8 questions, each tagged with module + skill**
- ✅ **B.** PLAN §10 risk 6 says "launch with 2–3 complete specializations rather than 16 shallow ones". AI is the specialization already used in earlier checks; Data Science is the most common student goal. Banks live in `functions/data/preAssessments.json`, separate from the generic bank, so content can grow without touching code. The plan asks for 15 per course; 8 is a first pass that still allows a random draw of 8 from a bigger pool later.

### D9 · Stopping learners from gaming the pre-assessment
- A. Rely on the answer key staying on the server
- B. **Server key + a random draw of questions + options shuffled per attempt (answer index remapped in the stored attempt) + 1 attempt per 7 days + no retest once credited**
- ✅ **B.** Writing the bank exposed a real weakness: the authored correct answer is always option 0, so without shuffling, "always pick A" would pass. Shuffling server-side fixes that and also stops answer-sharing by position. The cooldown is PLAN §3.1's rule.

### D10 · Who writes credits
- A. The learner's client writes `credited_*` into their pathway plan
- B. **Credits go in a separate `pathwayCredits` collection. Only `submitAssessment` (test) or an admin (credential) can write it; the plan only records what the learner claims**
- ✅ **B.** Keeps the "nothing trusted on the client" rule from PLAN §6. Rules tests prove a learner can't credit themselves, can't pre-approve a claim, and can't review their own claim.

### D11 · Admin credential review: Cloud Function or rules?
- A. A `reviewCredential` callable function
- B. **Admin writes directly from the review page, guarded by rules (`token.admin == true`)**
- ✅ **B.** Functions are still not deployed (Blaze plan is open in PLAN §10). Rule-guarded admin writes work today on the emulator and in production, and the rules allow only `pending → approved|rejected`, once. The approval batch writes the claim, the credit and a learner notification together.

### D12 · Which questions the pre-assessment status call answers
- A. Ship the list of courses with banks to the client as a static file
- B. **A `preAssessmentStatus` callable returns availability, days until retake and last score per course**
- ✅ **B.** One source of truth (the bank on the server); the client can't read attempts, so the cooldown has to come from the server anyway. The page degrades to "test unavailable right now" when functions are unreachable.

### D13 · Where the pathway shows up on the specialization page
- A. Rewrite `SpecializationDetail.jsx` (473 lines of inline styles) on the new design system now
- B. **Add a self-contained `PathwayPanel` under the page header and leave the rest of the page as it is**
- ✅ **B.** The rule in §8.1 is "redesign one page at a time" and "never break a route". The panel uses tokens and works the same through the old `/specialization/:id` URL. The full page restyle is the V3 pathway task and can land later without touching pathway logic.

### D14 · Wizard flow
- A. One long form with every course and a source dropdown
- B. **Four steps, one question each: prior knowledge → which courses → where learned → next steps**
- ✅ **B.** DESIGN_PRINCIPLES §8 asks for "one question per step, with a progress indicator". Answering "No" saves immediately and returns to the pathway, so the common case is one click. The plan is saved before the last step, so a learner who leaves mid-way keeps their answers.

### D15 · A course with no test bank but a "platform" source
- A. Hide the course from the wizard
- B. **Offer the credential route instead, with a line that says why**
- ✅ **B.** Nobody is blocked by missing content: if there is no test for "Ethical Hacking" yet, the learner can still upload their Udemy/Coursera certificate for review.

### D16 · Credential proof
- A. Credential ID only
- B. **ID + institution, plus at least one of: uploaded PDF/image (≤ 5 MB) or a verification link**
- ✅ **B.** An admin can't verify a bare ID. Requiring one piece of evidence keeps the queue reviewable. Storage rules limit type and size and let only the owner and admins read the file.

### D17 · Smoke testing without Playwright in the project
- A. Add `@playwright/test` as a dev dependency now
- B. **Drive the installed Chrome over the DevTools protocol from a scratch script for this session's checks**
- ✅ **B.** Playwright e2e is a Phase 9 task with its own setup (§9). Adding the dependency now would be half-done. The scratch script checked each new route for console errors and horizontal overflow at 390px.

### D18 · Which salary figure decides "recommended"
- A. The midpoint of the posted range
- B. **The minimum of the range**
- ✅ **B.** A fresher is usually offered the bottom of a band. Recommending a move on pay only the top of the range gets would be the kind of optimistic number DESIGN_PRINCIPLES §1.3 forbids.

### D19 · The gap between "covers expenses" and "covers expenses + savings"
- A. A third "tight" status
- B. **Two statuses, as in specialfeature3.png. Recommended means in-hand ≥ expenses + savings buffer; anything less is not recommended, and the "Why?" breakdown shows whether it's the buffer or the expenses that's missing**
- ✅ **B.** Keeps the chip vocabulary in DESIGN_PRINCIPLES §2.5 (two states with icon + text). The buffer is user-editable (0% turns it off), so the learner controls the line.

### D20 · How in-hand pay is estimated
- A. Gross pay, no deductions
- B. **Gross − employee EPF (12% of a basic assumed at 50% of gross) − state professional tax (₹200 in the 12 states that levy it) − income tax under the FY 2025-26 new regime (₹75,000 standard deduction, 87A rebate up to ₹12L taxable with marginal relief, 4% cess)**
- ✅ **B.** This is PLAN §3.4's formula with the current slabs filled in. Not modelled, and documented in code: surcharge above ₹50L, the EPF wage ceiling, and the old tax regime. Internship stipends are taken as-is. The worked cases are hand-checked in the tests.

### D21 · When a job lists several office cities
- A. Use the first city
- B. **Use the cheapest listed city we have data for, and say which one in the reason**
- ✅ **B.** The learner can usually pick the office. Showing the best realistic option, with the city named, is more useful and still honest.

### D22 · Measuring coverage
- A. Skip coverage
- B. **Add `@vitest/coverage-v8` (pinned to the installed vitest 5.1.0)**
- ✅ **B.** PLAN §5 requires 100% branch coverage on the affordability engine, which can't be claimed without measuring it. Result: engine at 100% lines and branches; `pathway.js` 100% lines.

### D23 · City cost data: where the numbers come from
- A. Invent numbers for ~25 cities and present them as fact
- B. Wait for researched data and ship with the 9 existing cities only
- C. **Keep the 9 sheet cities as the verified "medium" baseline, derive low/high with documented per-category multipliers, and add 12 Tier-2/3 cities (including Roorkee) as estimates flagged `verified: false`**
- ✅ **C.** PLAN §3.4 wants Tier-2/3 coverage, and DESIGN_PRINCIPLES §1.3 forbids presenting made-up numbers as fact. Each city carries its source and date, and unverified ones say "unverified estimate" in the "How we calculate" panel. `scripts/build-cities.mjs` regenerates `public/cities.json`, so updating a city is a one-line change. **Action for the team:** check the 12 estimates against listings before launch.

### D24 · Companies in the seed jobs
- A. Keep the old seed's real brands (Amazon, Google) with made-up postings
- B. **Fictional companies (Nimbus Retail, Paperkite Labs, …), as the simulator already does**
- ✅ **B.** Fake listings under real brand names could mislead users and recruiters. The new seed has 12 jobs and 4 internships across 15 Indian cities, all three work modes and proper `{min, max, period}` salaries, chosen so every branch of specialfeature3.png appears for a typical user.

### D25 · Old `/jobpage` vs new `/jobs`
- A. Replace `/jobpage` and redirect it now
- B. **Ship `/jobs` and `/jobs/:id`, point the header, dock and footer at `/jobs`, keep `/jobpage` reachable, and merge recruiter postings into `/jobs`**
- ✅ **B.** "Never remove a feature" (§8.1 rule 5). The old page still hosts the legacy apply flow, the city modal and the intern apply screen, which aren't ported yet. Recruiter postings appear on `/jobs` through the same `fetchRecruiterContent` call; with no city or pay period they honestly show "Can't check yet" or flag the assumed period. A redirect can follow once those flows are ported.

### D26 · Where applications from `/jobs` are stored
- A. The legacy `Users/{uid}/AppliedJobs` path
- B. **The PLAN §6 `applications/{uid_jobId}` collection, with rules: the applicant creates (status `submitted` only), the posting recruiter reads and moves the status, admins read**
- ✅ **B.** One application per job per learner by construction (the doc id), and it's the shape the Phase 8 recruiter pipeline needs. The verdict at apply time (`fitAtApply`) is stored so the report metric "share of applications to Recommended jobs" (§9) can be computed. Rules tests cover all of this.

### D27 · Low-affordability alert
- A. Block applying to not-recommended jobs
- B. **Warn in a dialog (shortfall, biggest costs, up to 3 roles with overlapping skills that do fit) with "Go back" and "Apply anyway"**
- ✅ **B.** PLAN §3.4 asks for a warning, not a block. It's the learner's decision; our job is to make the money visible first.

### D28 · Chart colours vs. colour-blind safety
- A. Change the category colours to a fully validated palette
- B. **Keep the DESIGN_PRINCIPLES §2.6 colours (they're the product's fixed vocabulary) but reorder the stack, and add secondary encoding**
- ✅ **B.** The dataviz validator failed the default order: Misc (pink) next to Utilities (green) is ΔE 4.9 for deuteranopia, below the 6.0 floor. Reordering to rent → food → misc → transport → utilities → other raises the worst neighbour pair to ΔE 7.2, which is allowed with secondary encoding. Every chart has 2px surface gaps between segments, a legend, ₹ values on tiles, a hover readout, a text summary and a "Show table" view. Grey "Other" is under the chroma floor on purpose (it is the "other" bucket). Order lives in `cost-of-living/chartOrder.js` and the jobs breakdown uses it too.

### D29 · Charting library for the dashboard
- A. recharts (already a dependency, used by the old `/base`)
- B. **Hand-built SVG donut + CSS flex stacked bars**
- ✅ **B.** Two simple charts don't justify loading recharts (~100 KB gzip) on a route aimed at ₹10k phones (DESIGN_PRINCIPLES §1.5, the 200 KB budget in §9). Hand-built marks also make the 2px gaps and 4px rounded ends exact. The whole route chunk is a few KB.

### D30 · The "monthly variations" trend chart
- A. Keep drawing the old fabricated trend
- B. **Show no trend until real quarterly snapshots exist, and say why**
- ✅ **B.** PLAN §3.4: "fake numbers are not acceptable on a money feature". The section stays on the page as a placeholder explaining that it will fill once a quarterly update is recorded.

### D31 · Dates on city data
- A. Stamp every city "updated today"
- B. **`updatedAt` only when we actually know it; the 2025 sheet cities show "as of 2025"**
- ✅ **B.** The first build stamped the 2025 sheet with today's date, which I spotted in the screenshot review. That would be a false freshness claim, so it's fixed in the generator.

### D32 · Dashboard state
- A. Component state only
- B. **City, comparison cities, lifestyle and living arrangement in the URL (`/cost-of-living/indore?compare=pune,mumbai&life=low`)**
- ✅ **B.** PLAN §7: everything addressable by URL. A comparison can be shared on WhatsApp and survives refresh. An unknown city shows a clear notice instead of quietly switching city.

### D33 · Simulator task types in the first slice
- A. All four types (code via Judge0, report via Claude grading, scenario, data)
- B. **`data` and `scenario` tasks only, graded by deterministic rules**
- ✅ **B.** Code and report grading need external services with API keys and a paid plan (PLAN §10 risks 1, 2, 4), and nothing could be verified end to end today. Data + scenario tasks run the full state machine, deadlines, feedback with lesson links and badge issuance. The grader is a function per type, so `code` and `report` slot in later without changing the state machine.

### D34 · Which tracks
- A. The three in PLAN §8 Phase 6 (Frontend, Data Analyst, Digital Marketing)
- B. **Data Analyst @ Nimbus Retail and ML Engineer @ Tarang Health**
- ✅ **B.** These line up with the two specializations that have pre-assessment banks (D8), so one learner can go through the whole merge.png journey: hybrid pathway → certificate → simulator → badge → jobs. Frontend needs `code` tasks (D33). Each track has 3 tasks with 2 variants for every data task.

### D35 · Keeping answers off the client
- A. Hand-write answers in the content file and strip them at runtime
- B. **One generator script computes every answer from its dataset and writes two files: a public one (briefs, data, questions, check labels and lesson links) and a server-only key file (answers, hints, task order and deadlines)**
- ✅ **B.** No hand-worked arithmetic that could be wrong, a test asserts the public file has no answers or hints, and Functions never read `public/` at runtime. Scenario options are authored best-first, then shuffled into a fixed order with the key following. The first build put every drift answer in the same position, so the seeds were changed until positions were mixed.

### D36 · What happens after a correct answer
- A. Go back to training before the next task
- B. **Assign the next task straight away, as the PLAN §3.3 diagram shows (`submitted → task_assigned: correct, next task`)**
- ✅ **B.** Follows the spec. An incorrect answer goes to `needs_rework` with feedback; retrying assigns a *different* variant so the learner can't just correct the numbers the feedback hinted at. A missed deadline goes back to `training` and the next attempt is also a new variant.

### D37 · Recording missed deadlines
- A. Only the hourly `expireOverdueTasks` job
- B. **Both: the hourly job and lazy expiry whenever the run is read or submitted**
- ✅ **B.** Lazy expiry makes the rule exact to the second and works on the emulator, which has no scheduler. The hourly job keeps stored state correct for learners who never come back (and for reminders later). A composite index on `(state, dueAt)` is added for that query.

### D38 · Who can open a locked track
- A. Nobody without the certificate
- B. **Learners with the field's specialization certificate, plus admins (to review content)**
- ✅ **B.** PLAN §3.2 makes the certificate the unlock. Admins need to see tasks to maintain them; the response says when access came from the admin claim.

### D39 · Tolerance when grading numbers
- A. ±1 for every whole number, as first written
- B. **Whole numbers (counts, rupee totals) exact (±0.5 so "6.0" counts); one-decimal figures ±0.15 for rounding**
- ✅ **B.** Found during the UI screenshot pass: a row count of 7 against the correct 6 was marked right. A count is either right or wrong. A unit test now pins this.

### D40 · How the signed-in UI was checked
- A. Only the scripted emulator tests
- B. **Also run the real app against the emulators, sign in a seeded learner, and screenshot the workspace (assigned task at 1280px, feedback state at 390px)**
- ✅ **B.** The scripted tests prove the logic; screenshots prove the layout and found the grading bug in D39. Note for local dev: start the emulators with the **same project ID as `.env.local`** (`firebase emulators:start --project <VITE_FIREBASE_PROJECT_ID>`), otherwise callables return "internal" because the app calls `/<your-project>/...` on the Functions emulator.

### D41 · Showing badges to recruiters now vs. in Phase 8
- A. Leave it for the Phase 8 RecruiterShell rebuild
- B. **Add an applicant pipeline under the existing recruiter dashboard now: applications to their `/jobs` postings, badge chips (linked to the public verify page), pay fit at apply time, a "badge holders only" filter and the status pipeline (submitted → viewed → shortlisted → rejected/hired)**
- ✅ **B.** Phase 6's exit criterion is "a pass → badge visible to a recruiter", and without this the badge loop stops at the learner. It's a self-contained component, so the Phase 8 dark-shell redesign can move it as-is. Résumé viewing still needs a signed-URL function (PLAN §6 storage note), so the table says "Resume attached" for now.

### D42 · Learn tab bar: `?tab=` or routes
- A. One page with `?tab=courses|specializations|learning`
- B. **A shared `CatalogTabs` nav linking the three existing routes (`/explore`, `/specializations`, `/learn`)**
- ✅ **B.** The three pages already exist, have their own data loading and are linked from elsewhere. Routes give the same deep-link and refresh behaviour PLAN §7 wants, without merging three pages into one component. The specialization header also became a proper `h1` (one per page, §10).

### D43 · Deadline reminders and where notifications appear
- A. Email reminders
- B. **In-app notifications: the hourly sweep writes a 24 h and a 2 h reminder (once each per assignment) to `notifications/{uid}/items`, and a header bell shows them**
- ✅ **B.** PLAN §3.3 says "in-app notifications; email optional". Email needs a provider and a sender domain. The bell also makes the credential approve/reject notifications from Phase 4 visible; before this they were written but never shown. It polls once a minute instead of holding a realtime listener open on low-end phones. Reminder timing is a pure function (`dueReminder`) with unit tests.

### D44 · Interview quick-practice feedback
- A. Keep the canned feedback ("Great job on your code solution!") after a fake 1.5 s delay
- B. Call Claude for feedback now
- C. **An automatic checklist per round (STAR parts for behavioural; components, scaling, failure and numbers for system design; code shape, edge cases and complexity for technical), clearly labelled "Automatic checklist, not a human review", and saved to `interviewPractice` with a recent-history list**
- ✅ **C.** The old text praised any answer, including an empty one, which breaks DESIGN_PRINCIPLES §1.3. AI feedback needs a key and server-side calls (PLAN §5.1); the checklist is honest today and can sit under AI feedback later. Also removed: the fake 800 ms spinner and the hard-coded "completed courses". The static mock workspace at the top now links to the real `/simulator`.

### D45 · Where admin city edits live
- A. Edit `public/cities.json` and redeploy
- B. **Admins edit cities at `/admin/cities`, which writes Firestore `cities/{id}`. The app merges those records over the generated JSON city by city, and falls back to the file if Firestore is empty or unreachable**
- ✅ **B.** PLAN §3.4: "Admins can edit city data", and D23 left the team a verification job. Now an admin can correct an estimate, record the source and tick "verified" without a code change, and learners see it straight away. Validation (`validateCosts`) rejects blanks, negatives, absurd amounts and low > medium > high mistakes; the first test run caught a blank cell saving as ₹0. `npm run seed` now writes cities in the same shape the app reads.

### D46 · First-route bundle over budget (measured, not fixed today)
- A. Refactor Firebase initialisation now
- B. **Measure, record and leave the refactor to Phase 9**
- ✅ **B.** Measured with gzip on `vite build` output: the first route ships **273 KB on `main` and 289 KB on this branch**, against the 200 KB budget (PLAN §9). The cause is structural: `src/firebase/firebase.js` initialises Auth, Firestore, Realtime Database, Storage and Functions at startup and `App.jsx` reads Firestore during boot, so the Firestore module sits in the entry chunk and collects every Firestore function used by any lazy page. That's why new features that only use Firestore inside lazy routes still grew the entry by about 16 KB. Lazy-loading the notification bell was tried and made no difference, so it was reverted. **Phase 9 fix:** initialise Storage, Functions and the Realtime Database on first use, and move the boot-time onboarding check behind a dynamic import.

### D47 · Specialization page restyle (follow-up to D13)
- A. Leave the old layout around the new panel
- B. **Rewrite the page on the design system once the pathway work was done, keeping every section**
- ✅ **B.** There was time left, and the old page (Arial, hard-coded blues, clickable divs) clashed with the panel inside it. Every section stays (courses, learning-pathway phases, careers, employers, certificate button). Phase rows are now real links (keyboard and screen-reader friendly), the debug `console.log`s are gone, and two new connections were added: "Skip what you know" opens the wizard, and the certificate card names the simulator it unlocks. Both URLs (`/specializations/:slug`, `/specialization/:id`) still work.

### D48 · Security fix found in self-review: applicants naming themselves as recruiter
- Found while re-reading every rule this session added: the applicant writes `recruiterId` on their application, and whoever is the `recruiterId` may change the status. A learner could set it to their own uid and mark themselves "hired".
- ✅ **Fix:** the create rule now requires `recruiterId != request.auth.uid`, with a rules test for the exploit. Fuller fix for Phase 8: have a Cloud Function look up the job's real recruiter when the application is created, instead of trusting the client. Until then a stranger could be named as "recruiter" and see that one application, which is limited to what the applicant chose to send.

### D49 · "Upgrade to Plus" → one waitlist dialog
- A. Keep the two copies with `alert("Redirecting to purchase page...")`
- B. **One shared `PlusWaitlistDialog` (Radix: focus trap, Escape, bottom sheet on mobile) that saves `{email, uid?, feature}` to `waitlist`**
- ✅ **B.** PLAN §4.6 asks for exactly this. The alert promised a purchase page that doesn't exist. Rules let anyone add a well-formed entry and nobody read the list from the client (tests included). The home page's "Start Now" became a real `<button>`; it was a clickable `<div>`, unreachable by keyboard.

### D50 · The global reset was disabling every Tailwind spacing utility
- Found while checking D49's dialog: `src/index.css` had an **unlayered** `* { margin: 0; padding: 0 }`. Unlayered CSS beats Tailwind's layered utilities, so `p-6`, `px-4`, `mt-4` … did nothing. Every `components/ui` part (Button, Card, Chip, Dialog, Toast, Progress, Tabs, EmptyState) has been rendering without its designed spacing since Phase 1.
- ✅ **Fix:** the reset moved into `@layer base`. It still resets every element, and legacy pages' class rules still win, but utilities now apply. Verified: only files using Tailwind spacing classes change (the eight `components/ui` files and the new dialog); core pages smoke-tested with no new errors.
- Also noted, **not caused by this session**: `/notespage` lays out at 597 px on a 390 px phone (the marquee spans force the width). Same result with the old reset. **Fixed later the same day** with a scoped media query that stacks the columns below 1024 px (`src/pages/notespage-layout.css`); desktop is pixel-identical. A first attempt that changed the inline flex values also moved the desktop layout, so it was reverted. The full restyle is still the Phase 7 notes port.

### D51 · Proof that the option shuffle works (follow-up to D9)
- Drove a pre-assessment through the real UI with a script that always picks the **first** option, which in the authored bank is always the correct one. Score: **13%** (1 of 8). Without the per-attempt shuffle that script would have scored 100%.
- The same run confirmed the learner-facing result: "Not passed yet · 13%", the path-forward wording ("This course stays in your pathway. Here's what to focus on: Regularisation, Neural networks, TensorFlow") and per-module bars. The 7-day cooldown then applies.
- The full wizard was also driven through the UI: four steps, the plan saved, and the last step offers "Take the test" for a Coursera course and "Submit credential" for a college course. (The first status check after starting the emulators took a few seconds because of the Functions cold start; warm, it answers in about half a second.)
- The credential branch was then driven through the UI as well, including the **Storage upload** that no script covered: learner submits institution + ID + a PDF → pathway shows "Credit pending" → admin sees the proof file (`cv-certificate.pdf`) in `/admin/credentials` and approves → learner sees "Credited via credential", "You saved about 5 weeks" and one unread notification in the header bell.
- And the jobs apply flow: on a not-recommended role the chip reads "Not recommended · −₹5,455/mo", Apply opens the warning dialog with three better-fitting roles with overlapping skills, "Apply anyway" → résumé PDF upload → "Application sent". The stored record has `status: submitted`, `fitAtApply: {kind: not_recommended, surplus: −5455}` and the résumé under the learner's own Storage folder.

### D52 · Role resolution at sign-in
- Found while checking the README's demo promise that an approved recruiter reaches `/recruiter`. Two problems in `App.jsx`:
  1. The role came **only** from the legacy Realtime Database profile (`userType`). The custom claim set by `approveRecruiter`, which PLAN §5.1 makes the source of truth, was ignored.
  2. A Realtime Database `get()` waits indefinitely while offline, so `isAuthLoading` never cleared and role-guarded routes (`/recruiter`, `/profile`) stayed blank. This happens on the emulators without the Database emulator, and potentially on a flaky phone connection.
- ✅ **Fix:** read the claim first (`role === "recruiter"` wins), keep the RTDB profile as the fallback for older accounts, and give up on the RTDB read after 5 s. Checked in the browser: the demo recruiter now reaches `/recruiter` and sees the applicant pipeline. The README's emulator command now includes `database`.
- And the simulator through its own page: "I'm ready" → three tasks answered in the real form (a wrong answer goes to rework, a right one assigns the next task with a fresh deadline) → the badge celebration overlay ("You're job-ready in Data Science") → the public `/verify/badge/:id` page, signed out, with the learner's name, field, level and per-task evidence.
