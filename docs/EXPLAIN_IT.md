# Explain It — SplitEase Interview Study Guide

Everything you need to explain this project confidently. Read it once,
then practise the 2-minute demo script at the end.

## 1. The problem in one line

Roommates, hostel students and trip groups share expenses and end up with a
messy web of "who owes whom". SplitEase records group expenses, splits them
fairly (equal / exact / percentage), and computes the **fewest payments**
needed to settle everyone.

## 2. Request lifecycle (what happens when you add an expense)

1. **React** (`ExpenseForm.jsx`) collects title, amount in ₹, payer and split
   mode, shows a live preview, then converts ₹ → integer paise.
2. **Axios** (`client/src/services/api.js`) sends `POST /api/groups/:id/expenses`.
   A request interceptor automatically attaches `Authorization: Bearer <JWT>`.
   In dev, Vite proxies `/api` to Express on port 5000.
3. **Express route** (`routes/groupRoutes.js`) runs the `protect` auth
   middleware, then express-validator checks (title present, amount > 0, …).
4. **Controller** (`controllers/expenseController.js`) loads the group **only
   if it belongs to the logged-in user**, checks the payer and every split
   member belong to the group, and calls the service layer.
5. **Service** (`services/balanceService.js`) builds the final splits in
   integer paise — remainder paise distributed so splits sum exactly.
6. **Mongoose model** (`models/Expense.js`) validates and saves to MongoDB.
7. **Response** is always consistent JSON: `{ success: true, data: ... }`
   or `{ success: false, message: ... }` from the centralized error handler.
8. React refreshes expenses + balances and shows a toast.

## 3. Auth flow, step by step

- **Register:** password is hashed with **bcryptjs** (salt rounds 10) in a
  Mongoose pre-save hook. Plain text is never stored. The `password` field
  has `select: false`, so queries never return the hash by accident.
- **Login:** find user by email (explicitly `.select('+password')`), compare
  with `bcrypt.compare`. Wrong email and wrong password return the *same*
  401 message so attackers can't probe which emails exist.
- **JWT:** on success the server signs a token containing only the user id
  (`utils/generateToken.js`, 7-day expiry). The client stores it in
  localStorage and the Axios interceptor attaches it to every request.
- **Protected routes:** `middleware/auth.js` verifies the token signature and
  expiry, loads the user, sets `req.user`. No/invalid token → 401.
- **Ownership:** every group query is `{ _id, owner: req.user._id }`. Another
  user's group returns **404** (not 403), so ids can't be probed. This is
  covered by an automated isolation test.

**Why JWT instead of sessions?** Stateless — the server doesn't store session
data, it just verifies the signature. It fits a separate React frontend +
REST API and scales horizontally. Trade-off: tokens can't be revoked before
expiry without extra infrastructure (a known limitation here).

## 4. Why money is stored as integer paise

Floating point can't represent most decimals exactly (`0.1 + 0.2 !== 0.3`).
With money, splits must sum **exactly** to the total. So the UI works in
rupees but the API and database use integer paise (₹1 = 100 paise), like
real payment systems (Razorpay/Stripe use smallest currency units too).

- **Equal split:** ₹100 among 3 → 10000 paise → 3334 + 3333 + 3333.
  Base = floor(total / n); the remainder paise go one each to the first
  members (deterministic).
- **Percentage split:** largest-remainder method — floor every share, give
  leftover paise to the largest fractional parts. Percentages must sum to 100.
- **Exact split:** server rejects unless splits sum exactly to the total.

## 5. The settlement algorithm — worked example

**Net balance** per member: for each expense, payer is credited the full
amount and each split member is debited their share. A recorded settlement
(A pays B) increases A's balance and decreases B's. Balances always sum to 0.
Positive = should receive, negative = should pay.

**Example.** Four flatmates after a month (balances in ₹):
Asha **+500**, Bala **+200**, Chinmay **−400**, Divya **−300**. (Sum = 0 ✓)

Greedy simplification — repeatedly match largest debtor with largest creditor:

| Step | Largest debtor | Largest creditor | Payment | Remaining balances |
|------|---------------|------------------|---------|--------------------|
| 1 | Chinmay (owes 400) | Asha (gets 500) | Chinmay → Asha ₹400 | Asha +100, Bala +200, Divya −300 |
| 2 | Divya (owes 300) | Bala (gets 200) | Divya → Bala ₹200 | Asha +100, Divya −100 |
| 3 | Divya (owes 100) | Asha (gets 100) | Divya → Asha ₹100 | all zero ✓ |

Wait — the code sorts debtors and creditors once and walks two pointers, so
the actual order is: Chinmay → Asha ₹400, Divya → Asha ₹100, Divya → Bala
₹200. Same 3 payments. **Why at most n−1?** Every payment fully settles at
least one person, and the last payment settles two. With n members that's
≤ n−1 transactions instead of up to n(n−1)/2 IOUs. Complexity O(n log n)
for the sort. It's greedy, not provably the absolute minimum in every exotic
case (exact minimisation is NP-hard — subset-sum), but it's the standard
practical approach (Splitwise does similar).

## 6. Why each folder/file exists

```
server/src/
  server.js          boot: connect DB, optional demo seed, listen
  app.js             Express app: CORS, JSON, routes, error handlers
  config/db.js       MongoDB connection (+ in-memory demo fallback)
  models/            Mongoose schemas: User, Group (member subdocs), Expense, Settlement
  routes/            URL → middleware → controller mapping + validators
  controllers/       request/response logic, ownership checks
  services/          pure business logic (balanceService) — unit-tested
  middleware/        auth (JWT), validate, centralized error handler
  utils/             asyncHandler, generateToken
  seedData.js        demo account + realistic sample data
client/src/
  pages/             Login, Register, Dashboard, GroupDetail
  components/        Navbar, Modal, ExpenseForm, SettlementForm, GroupForm…
  context/           AuthContext (session), ToastContext (feedback)
  services/api.js    Axios instance + JWT interceptor
  utils/format.js    ₹ formatting (en-IN), category icons
  styles/index.css   plain CSS, responsive
```

Key modelling decision: **members are subdocuments inside Group**, not
separate user accounts — so you can add roommates by name without them
signing up. The creator is a member with `isOwner: true` linked to their
account, which is how "you are owed / you owe" is computed.

## 7. Dashboard stats & aggregation

`GET /api/stats/dashboard` uses MongoDB **aggregation pipelines**
(`$match` → `$group` → `$sort`) for category breakdown and last-6-months
spend, instead of loading everything into Node. Recent expenses use a
sorted, limited query with `populate` for the group name.

## 8. Known limitations & future scope

- Members aren't linked accounts yet — one user manages the group. Future:
  invite links, member accounts, notifications.
- In-memory demo DB (when `MONGO_URI` is unset) resets on restart — it's a
  zero-config demo convenience, documented in the README. Production uses a
  real MongoDB/Atlas URI.
- JWT in localStorage (XSS-sensitive) and no token revocation/refresh flow.
- Single currency (INR); no receipt uploads, recurring expenses or UPI links.
- Greedy simplification is near-minimal, not guaranteed globally minimal.

## 9. Likely evaluator questions (short model answers)

1. **Why MERN / why MongoDB?** One language end-to-end; expenses/groups are
   document-shaped (nested members, splits arrays) so MongoDB fits naturally.
2. **How do splits always sum to the total?** Integer paise + remainder
   distribution (equal) / largest-remainder (percentage) / strict validation
   (exact), all recomputed on the server.
3. **Explain your settlement algorithm.** Greedy largest-debtor ↔
   largest-creditor; each payment settles ≥1 person ⇒ ≤ n−1 payments; O(n log n).
4. **How is auth secured?** bcrypt hashing, JWT with expiry, protected
   middleware, ownership-scoped queries, generic login error.
5. **How do you stop user A seeing user B's group?** Every query includes
   `owner: req.user._id`; otherwise 404. Tested automatically.
6. **Why a services layer?** Pure functions with no DB/Express dependency →
   the money logic is unit-testable in isolation.
7. **How are errors handled?** asyncHandler forwards to one error handler;
   Mongoose validation → 400, CastError → 404, duplicate key → 409; consistent
   `{success, message}` shape.
8. **What validation exists?** express-validator on routes + Mongoose schema
   rules + business rules in controllers (member checks, split sums).
9. **How does the frontend talk to the backend?** Axios instance, JWT
   interceptor, Vite dev proxy for `/api`; `VITE_API_URL` in production.
10. **What happens when a member with expenses is removed?** Blocked with a
    clear 400 — removing them would corrupt balances. Owner can't be removed.
11. **How are stats computed?** Aggregation pipelines for category/monthly;
    net balances via balanceService for owed/owes.
12. **How did you test?** node:test + supertest + in-memory MongoDB: unit
    tests for the algorithm, API tests for auth/CRUD/isolation/validation.
13. **Why subdocuments for members?** Roommates don't need accounts; members
    only exist inside a group. Trade-off: no cross-group member identity.
14. **CORS?** Express `cors` allows the client origin; in dev the Vite proxy
    means same-origin anyway.
15. **What if two people edit simultaneously?** Last write wins currently;
    future scope: versioning/optimistic locking.
16. **How would you deploy?** Client build on Vercel/Netlify, API on
    Render/Railway, MongoDB Atlas; set `MONGO_URI`, `JWT_SECRET`, `CLIENT_URL`.
17. **Why not TypeScript?** Kept plain JS for clarity in this scope; types
    would be the first upgrade for a larger team codebase.
18. **Biggest bug you fixed?** _(Pick a real one you hit while running it —
    e.g. `/stats` route ordering, remainder paise, or the proxy. Be specific.)_

## 10. Two-minute demo script

1. **Login page** → click **"Try the demo account"** (no typing needed).
2. **Dashboard:** point at stat cards (owed vs owe), category bars, 6-month
   chart, two seeded groups.
3. Open **Flat 4B Roommates**: show balances (green gets back / red owes) and
   **Smart settlements** — "instead of everyone paying everyone, just these
   few payments."
4. Click **Settle** on a suggestion → form is pre-filled → record it → watch
   balances update live.
5. **+ Add expense**: ₹100, equal split among 3 members → show the preview
   ₹33.34/₹33.33/₹33.33 and explain integer paise. Switch to percentage mode
   briefly.
6. Search/filter expenses, then mention tests: `npm test` — algorithm unit
   tests + API tests including second-user isolation.
