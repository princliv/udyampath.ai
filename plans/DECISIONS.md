# Decision log

Decisions made while building the plan in [PLAN.md](PLAN.md). Each entry lists the options that were on the table, the one picked, and why. Newest entries go at the bottom of each session.

Format: **D-number · topic** → options → ✅ choice → reason.

---

## Session: 17 Dec 2026 (autonomous build, 2:30 PM – 5:00 PM)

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
