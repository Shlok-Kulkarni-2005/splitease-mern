# SplitEase — Group Expense Splitter with Smart Settlements

A full-stack **MERN** application that solves a problem every hostel student,
flatmate and trip group knows: shared expenses turn into a messy web of
"who owes whom". SplitEase tracks group expenses, splits them fairly, and
computes the **fewest payments needed to settle everyone**.

![Dashboard](docs/screenshots/dashboard.png)

## The problem

Four roommates share rent, groceries, bills and food. Everyone pays for
different things at different times. At month-end nobody can answer "who
should pay whom, and how much?" without a spreadsheet and an argument.
SplitEase answers it in one screen — with a debt-simplification algorithm
that turns a web of IOUs into at most *n − 1* payments for *n* members.

## Features

- **Auth** — register/login with bcrypt-hashed passwords and JWT-protected
  routes; users only ever access their own groups (ownership checked on
  every operation).
- **Groups** — flat / hostel / trip / other; members added by name (they
  don't need accounts); add/remove members with a safety rule: a member who
  appears in expenses or settlements cannot be removed.
- **Expenses** — CRUD with categories, dates, payer, notes, search, category
  filter and sorting.
- **Three split modes** — **equal** (choose who's included), **exact
  amounts**, and **percentages**, with a live per-member preview in the form.
- **Exact money maths** — amounts are stored as **integer paise**, so splits
  always sum exactly to the total (₹100 among 3 people = ₹33.34 + ₹33.33 +
  ₹33.33, never ₹99.99).
- **Smart settlements** — per-member net balances plus greedy
  debt-simplification suggestions; one-click **Settle** pre-fills the
  settlement form, and recording a payment updates balances instantly.
- **Dashboard** — total spend, you-are-owed vs you-owe, category breakdown
  and last-6-months chart (MongoDB aggregation pipelines), groups grid and
  recent expenses.
- **Demo mode** — one-click demo account with realistic seeded data
  (a flat + a Goa trip), and zero-config startup (see below).
- Responsive UI in plain CSS, ₹ formatting in Indian number format, toast
  feedback, loading/error/empty states.

## Screenshots

| Login (with one-click demo) | Group detail — balances & smart settlements |
|---|---|
| ![Login](docs/screenshots/login.png) | ![Group detail](docs/screenshots/group-detail.png) |

| Add expense — live split preview |
|---|
| ![Add expense](docs/screenshots/add-expense.png) |

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18 (Vite), React Router, Axios, plain CSS |
| Backend | Node.js, Express.js (layered: routes → controllers → services → models) |
| Database | MongoDB with Mongoose (aggregation pipelines for stats) |
| Auth | JWT (`jsonwebtoken`) + `bcryptjs` password hashing |
| Validation | `express-validator` + Mongoose schema rules + business-rule checks |
| Testing | Node's built-in test runner (`node:test`) + Supertest + `mongodb-memory-server` |
| Dev tooling | `concurrently`, `nodemon`, ESLint config, Vite dev proxy |

## Architecture

```mermaid
flowchart LR
    subgraph Client["React client (Vite)"]
        UI[Pages & components] --> CTX[Auth / Toast context]
        UI --> API[Axios service<br/>JWT interceptor]
    end
    subgraph Server["Express API"]
        R[Routes + validators] --> MW[Auth middleware<br/>JWT verify]
        MW --> C[Controllers<br/>ownership checks]
        C --> S[balanceService<br/>splits · balances · simplify]
        C --> M[Mongoose models]
    end
    API -->|REST /api · Bearer JWT| R
    M --> DB[(MongoDB)]
```

```
splitease-mern/
├── client/                  React app (Vite)
│   └── src/
│       ├── pages/           Login, Register, Dashboard, GroupDetail
│       ├── components/      Navbar, Modal, ExpenseForm, SettlementForm, GroupForm…
│       ├── context/         AuthContext, ToastContext
│       ├── services/api.js  Axios instance + JWT interceptor
│       └── styles/          plain CSS (responsive)
├── server/                  Express API
│   └── src/
│       ├── config/db.js     MongoDB connection (+ in-memory demo fallback)
│       ├── models/          User, Group, Expense, Settlement
│       ├── routes/          URL → middleware → controller, with validators
│       ├── controllers/     auth, group, expense, settlement, stats
│       ├── services/        balanceService.js — pure, unit-tested money logic
│       ├── middleware/      auth, validate, centralized error handler
│       └── seedData.js      demo account + sample data
├── docs/
│   ├── screenshots/
│   ├── CODE0_ACTIVITY_LOG.md
│   └── EXPLAIN_IT.md        interview study guide
└── package.json             root scripts (install-all, dev, test, seed…)
```

### Data model

- **User** — name, unique email, bcrypt-hashed password (`select: false`).
- **Group** — name, type, owner (User ref), **members as subdocuments**
  `{ name, email?, isOwner, userId? }`. Members don't need accounts; the
  creator is the owner member, which is how "you are owed / you owe" works.
- **Expense** — group, owner, title, `amountPaise` (integer), category, date,
  `paidBy` (member id), `splitType`, `splits[] { memberId, amountPaise,
  percentage? }`, note.
- **Settlement** — group, owner, `fromMember`, `toMember`, `amountPaise`,
  date, note. Recording one moves both members' balances toward zero.

### The settlement algorithm (worked example)

Net balance per member = (amounts they paid for the group) − (their split
shares) ± (settlements). Positive = should receive, negative = should pay.
Balances always sum to zero.

Example balances: Asha **+₹500**, Bala **+₹200**, Chinmay **−₹400**,
Divya **−₹300**. The greedy algorithm repeatedly matches the **largest
debtor with the largest creditor**:

1. Chinmay → Asha **₹400** (Chinmay settled; Asha now +₹100)
2. Divya → Asha **₹100** (Asha settled; Divya now −₹200)
3. Divya → Bala **₹200** (everyone settled ✓)

Each payment fully settles at least one person, so *n* members need at most
*n − 1* payments — instead of up to *n(n−1)/2* pairwise IOUs. The logic
lives in `server/src/services/balanceService.js` as pure functions and is
unit-tested, including the sum-to-zero invariant.

## Setup & running

**Prerequisites:** Node.js 18+ and npm. MongoDB is optional for a first run
(see demo mode below).

```bash
git clone <this-repo-url>
cd splitease-mern
npm run install-all   # installs root + server + client dependencies
npm run dev           # starts API on :5000 and React on :5173 together
```

Then open **http://localhost:5173** and click **"Try the demo account"**
(`demo@splitease.app` / `demo1234`), or register your own account.

### Demo mode vs real MongoDB

- **Zero-config demo:** if `MONGO_URI` is not set, the server automatically
  uses an **in-memory MongoDB** (`mongodb-memory-server`) and seeds the demo
  account. Perfect for evaluation — but data resets on restart.
- **Persistent:** copy `server/.env.example` to `server/.env` and set a real
  `MONGO_URI` (local MongoDB or MongoDB Atlas), then optionally
  `npm run seed` to create the demo data in that database.

### Environment variables (`server/.env`)

| Variable | Purpose | Default |
|---|---|---|
| `PORT` | API port | `5000` |
| `MONGO_URI` | MongoDB connection string | *(unset = in-memory demo)* |
| `JWT_SECRET` | Secret for signing JWTs — **change in production** | dev fallback |
| `JWT_EXPIRES_IN` | Token lifetime | `7d` |
| `CLIENT_URL` | Allowed CORS origin | `http://localhost:5173` |
| `SEED_DEMO` | Seed demo data on boot | auto in demo mode |

The client optionally takes `VITE_API_URL` (see `client/.env.example`) when
the API is deployed on a different origin; in development the Vite proxy
forwards `/api` to the Express server.

### Other scripts

```bash
npm test        # server unit + API tests
npm run seed    # create/reset demo data in the configured database
npm run build   # production build of the React client (client/dist)
npm start       # run the API only (production)
```

## API reference

All responses use a consistent shape: `{ success, data }` on success and
`{ success: false, message }` on error. Protected routes require
`Authorization: Bearer <JWT>`.

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Health check |
| POST | `/api/auth/register` | Create account → user + JWT |
| POST | `/api/auth/login` | Log in → user + JWT |
| GET | `/api/auth/me` | Current user (protected) |
| GET / POST | `/api/groups` | List my groups (with totals) / create group |
| GET / PUT / DELETE | `/api/groups/:id` | Get / update / delete a group (cascades) |
| POST | `/api/groups/:id/members` | Add a member |
| DELETE | `/api/groups/:id/members/:memberId` | Remove member (blocked if they have expenses/settlements) |
| GET | `/api/groups/:id/balances` | Net balances + simplified settlement suggestions |
| GET / POST | `/api/groups/:id/expenses` | List (search/category/sort) / add expense |
| PUT / DELETE | `/api/groups/:id/expenses/:expenseId` | Update / delete expense |
| GET / POST | `/api/groups/:id/settlements` | List / record a settlement |
| DELETE | `/api/groups/:id/settlements/:settlementId` | Delete a settlement |
| GET | `/api/stats/dashboard` | Totals, owed/owe, category + monthly aggregation, recent expenses |

Expense creation example (amounts in **paise**):

```json
POST /api/groups/<groupId>/expenses
{
  "title": "Monthly groceries",
  "amountPaise": 485000,
  "category": "groceries",
  "paidBy": "<memberId>",
  "splitType": "equal",
  "memberIds": ["<memberId1>", "<memberId2>", "<memberId3>", "<memberId4>"]
}
```

For `exact`/`percentage` splits, send `splits: [{ memberId, amountPaise }]`
or `splits: [{ memberId, percentage }]` instead of `memberIds`. The server
recomputes and validates every split — exact splits must sum to the total
and percentages must sum to 100, otherwise it returns `400`.

## Testing

```bash
npm test
```

**34 automated tests, all passing** (`node:test` + Supertest +
in-memory MongoDB, so no local database is needed):

- **Unit tests** (`server/tests/balanceService.test.js`, 11 tests) — equal
  split remainder, percentage largest-remainder rounding, exact-split
  validation, net-balance calculation, settlement effect, debt
  simplification (known example → expected minimal transactions,
  already-settled → empty, sum-to-zero invariant).
- **API tests** (`server/tests/api.test.js`, 23 tests) — register/login,
  wrong-password 401, missing/invalid token 401, group + member creation,
  all three split modes, rejecting bad exact/percentage splits and
  non-member payers, balances correctness, settlement changing balances,
  member-removal blocking, search/filter, update/delete, **second-user
  isolation** (another user gets 404 for your group), dashboard stats shape, self-settlement rejection, and group deletion cascade-deleting its expenses and settlements.

The client production build (`npm run build`) also succeeds, and the app was
manually verified end-to-end with the seeded demo data (login → dashboard →
group balances → settlement → add expense).

## Known limitations

- Members are not linked user accounts yet — one user manages the group.
  Future scope: invite links, member accounts, notifications.
- In-memory demo database resets on restart (by design, for zero-config
  evaluation); use `MONGO_URI` for persistence.
- JWT is stored in localStorage and cannot be revoked before expiry.
- Single currency (INR). No receipt uploads, recurring expenses, or UPI
  payment links yet.
- Greedy debt simplification is near-minimal (≤ n−1 payments); finding the
  provably minimum set in all cases is NP-hard, so greedy is the standard
  practical choice.

## Future scope

Invite-based multi-user groups · UPI deep links for settlements · recurring
expenses (rent, Wi-Fi) · receipt photo uploads · multi-currency for trips ·
email/push reminders for pending settlements.

## AI Development Experience — Code0

This project was developed with the help of the
[Code0 VS Code extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0)
for code understanding, edge-case generation, refactoring, debugging
explanations and test generation. The full activity log with exact prompts
and verification steps is in
[`docs/CODE0_ACTIVITY_LOG.md`](docs/CODE0_ACTIVITY_LOG.md), and screenshots
of each Code0 session are in `docs/screenshots/code0-activity-1.png` …
`code0-activity-5.png`. Summary of the five activities:

### 1. Understanding the debt-simplification algorithm
- **Task:** Asked Code0 to explain `simplifyDebts` in
  `server/src/services/balanceService.js` and trace it with balances
  A +50000, B +20000, C −40000, D −30000 paise.
- **Independently verified:** Compared its trace with the code and the
  known-example unit test.
- **Result:** Code0's trace (C→A 40000, D→A 10000, D→B 20000) matched
  exactly. Each transaction settles at least one member, so n members need
  at most n−1 payments.

![Code0 activity 1](docs/screenshots/code0-activity-1.png)

### 2. Generating split-validation edge cases
- **Task:** Asked Code0 for edge cases that could break "splits sum exactly
  to the total" (₹100 among 3, 33.33% splits, duplicate members…).
- **Independently verified:** Ran each case against the real split
  functions and checked the controller validation.
- **Result:** Code0 named the right cases but guessed several
  implementations wrong — ₹100 among 3 is 3334/3333/3333 integer paise (not
  float rounding), percentages not summing to 100 are rejected (not
  scaled), and duplicate members are rejected in the controller. Verifying
  instead of copying mattered here.

![Code0 activity 2](docs/screenshots/code0-activity-2.png)

### 3. Refactoring the ExpenseForm component
- **Task:** Asked Code0 to review `client/src/components/ExpenseForm.jsx`
  (live split preview) and suggest a readability refactor.
- **Independently verified:** Checked the component first (it already used
  `useMemo` correctly), applied the extraction, rebuilt the client and ran
  the test suite.
- **Result:** The preview maths now lives in a pure
  `computeSplitPreview(...)` function above the component; behaviour
  unchanged, build and tests pass.

![Code0 activity 3](docs/screenshots/code0-activity-3.png)

### 4. Debugging rounding and CORS/proxy behaviour
- **Task:** Asked Code0 to explain floating-point rounding risks with rupee
  decimals and why the Vite `/api` proxy avoids CORS errors in development.
- **Independently verified:** Inspected `client/vite.config.js` (proxy
  `/api` → `http://localhost:5000`), the CORS setup in
  `server/src/app.js` (restricted to the client origin, not open `*`), and
  the single rupees→paise conversion in `ExpenseForm`.
- **Result:** Explanation confirmed against the actual code; integer paise
  end-to-end means no floating-point drift in balances.

![Code0 activity 4](docs/screenshots/code0-activity-4.png)

### 5. Generating additional API test cases
- **Task:** Asked Code0 to suggest API tests not already covered in
  `server/tests/api.test.js`, in the same node:test + Supertest style.
- **Independently verified:** Adapted its suggestions to the real routes
  and field names (its draft invented some), skipped the percentage case
  that already existed, and ran the full suite.
- **Result:** Two new tests added — self-settlement is rejected, and
  deleting a group cascade-deletes its expenses and settlements. Suite is
  now **34/34 passing**.

![Code0 activity 5](docs/screenshots/code0-activity-5.png)

> Note: AI assistance was used during development, but every part of this
> codebase has been reviewed, tested and can be explained by the author.
> See [`docs/EXPLAIN_IT.md`](docs/EXPLAIN_IT.md) for the design decisions,
> algorithm walkthrough and demo script.
