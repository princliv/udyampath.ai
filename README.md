# UdyamPath (aspiro)

A student-first career platform for Indian students, especially in Tier-2 and Tier-3 cities. It combines three features in one journey:

1. **Hybrid Pathway**: skip courses you already know by passing a short test or sending a college credential.
2. **Course-end Job Simulator**: real tasks with deadlines after the specialization certificate, ending in a Job-Ready Badge.
3. **Cost-of-living-aware job recommendations**: jobs are marked *recommended* only if the estimated in-hand pay covers living costs in that city for your lifestyle.

The full plan is in [plans/PLAN.md](plans/PLAN.md), the visual system in [plans/DESIGN_PRINCIPLES.md](plans/DESIGN_PRINCIPLES.md), and the reasoning behind implementation choices in [plans/DECISIONS.md](plans/DECISIONS.md).

## Stack

- React 19 + Vite, React Router 6, TanStack Query, Tailwind v4 with CSS-variable tokens, Framer Motion, lucide icons
- Firebase: Auth, Firestore, Storage, Cloud Functions (Node 22, in `functions/`)
- Vitest for unit tests, `@firebase/rules-unit-testing` and emulator scripts for rules and end-to-end checks

## Getting started

```bash
npm install
npm install --prefix functions
cp .env.example .env.local      # fill in the VITE_FIREBASE_* values
npm run dev                      # http://localhost:5173
```

### Working against the emulators

Set `VITE_USE_EMULATORS=true` in `.env.local`, then start the emulators with the **same project ID** as `VITE_FIREBASE_PROJECT_ID`:

```bash
npx firebase emulators:start --only auth,firestore,database,functions,storage --project <your VITE_FIREBASE_PROJECT_ID>
```

If the IDs differ, callable functions fail with `internal`, because the app calls `/<your-project>/us-central1/...` on the Functions emulator.

Useful helpers:

- `npm run seed`: loads courses, specializations, cities and jobs into the emulator
- `node scripts/admin.mjs bootstrap-admin --uid=<uid>`: gives an emulator account the `admin` claim (needed for `/admin/credentials`)

### Demo walkthrough (for reviews and presentations)

With the emulators and `npm run dev` running (and `VITE_USE_EMULATORS=true`):

```bash
npm run seed:demo
```

All accounts use the password `demo1234`.

1. **learner@demo.dev** (Asha, lives in Indore)
   - `/learn`: her Data Science hybrid pathway with weeks saved
   - `/specializations/data-science`: one course credited by test, one credential waiting for review; "Skip what you know" opens the wizard
   - `/specializations/artificial-intelligence/assess/computer-vision`: a real server-graded pre-assessment
   - `/jobs`: affordability chips for Indore, medium lifestyle, shared flat. Open a "Not recommended" job and press Apply to see the warning.
   - `/cost-of-living/indore?compare=pune,mumbai`: the expense dashboard
   - `/simulator/data-analyst`: unlocked by her Data Science certificate. Finish all three tasks to earn the Job-Ready Badge, then watch it boost matching jobs on `/jobs`.
2. **admin@demo.dev**
   - `/admin/credentials`: approve Asha's Data Visualization credential (she gets a notification in the header bell)
   - `/admin/recruiters`: approve Ravi
   - `/admin/cities`: correct and verify a city's costs
3. **recruiter@demo.dev**: after approval and signing in again, `/recruiter` shows the applicant pipeline with badges.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server |
| `npm run build` | Production build into `dist/` |
| `npm run lint` / `npm run typecheck` | ESLint 9 flat config / `tsc --noEmit` |
| `npm test` | All unit tests (Vitest), including `functions/*.test.js` |
| `npm run test:rules` | Firestore security rules tests on the emulator |
| `npm run test:pathway` | End-to-end Hybrid Pathway check: test pass, test fail and cooldown, credential approve and reject |
| `npm run seed:demo` | Demo accounts and data on the emulators (see the walkthrough above) |
| `npm run test:simulator` | End-to-end Job Simulator check: locked, rework, pass every task, badge, missed deadline |

CI (`.github/workflows/ci.yml`) runs all of the above on every pull request.

## Where things live

| Feature | Routes | Code |
|---|---|---|
| Catalog, courses, lesson player, assessments, certificates | `/explore`, `/courses/:slug`, `/learn`, `/verify/certificate/:id` | `src/features/learn/` |
| Hybrid Pathway | `/specializations/:slug` (panel), `/specializations/:slug/plan`, `.../assess/:courseKey`, `.../credential/:courseKey` | `src/features/pathway/` |
| Credential review (admin) | `/admin/credentials` | `src/features/admin/` |
| Jobs with affordability | `/jobs`, `/jobs/:id` | `src/features/jobs/` |
| Expense dashboard | `/cost-of-living`, `/cost-of-living/:city` | `src/features/cost-of-living/` |
| Job Simulator + badges | `/simulator`, `/simulator/:trackId`, `/verify/badge/:id` | `src/features/simulator/` |
| Recruiter applicant pipeline | `/recruiter` | `src/features/recruiter/` |
| Cloud Functions (grading, credits, certificates, simulator) | — | `functions/index.js`, `grade.js`, `simulator.js`, `certificate.js` |

Older screens (`/coursepage`, `/jobpage`, `/base`, `/job-simulator`, …) are still reachable while they are ported (PLAN §7).

## Content that is generated

Edit the generator, not the output:

| Output | Generator | Notes |
|---|---|---|
| `public/cities.json` | `node scripts/build-cities.mjs` | 21 cities. 12 Tier-2/3 cities are **unverified estimates** (`verified: false`) and need checking against listings before launch. |
| `public/simulatorTracks.json` + `functions/data/simulatorKeys.json` | `node scripts/build-simulator.mjs` | Answers are computed from each dataset. The public file never contains answers or hints. |

Hand-written content: `functions/data/preAssessments.json` (15 questions per course for the AI and Data Science specializations, AI-drafted, **needs human review**) and `public/jobs.json` (fictional companies).

## Money numbers are estimates

In-hand pay = gross − EPF (12% of a basic assumed at 50% of gross) − state professional tax − income tax under the FY 2025-26 new regime. The UI always labels these figures as estimated and shows how they were calculated. See `src/features/cost-of-living/lib/affordability.js` and DECISIONS D20.
