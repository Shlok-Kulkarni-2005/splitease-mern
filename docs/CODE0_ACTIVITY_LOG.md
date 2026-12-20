# Code0 Activity Log — SplitEase

> **How to use this file:** Open this project in VS Code with the
> [Code0 extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0)
> installed. For each activity below, open the mentioned file, paste the
> prompt into Code0, then do the "independently verify" step yourself
> (run the tests / check the maths by hand) and fill in **My result/notes**.
> Be honest — evaluators value verification over copy-pasting AI output.

---

## Activity 1 — Understand the debt-simplification algorithm

- **File:** `server/src/services/balanceService.js` (function `simplifyDebts`)
- **Prompt to paste into Code0:**
  > Explain the `simplifyDebts` function in this file step by step. Why does matching the largest debtor with the largest creditor produce at most n−1 transactions for n members? Trace it with these balances in paise: A +50000, B +20000, C −40000, D −30000.
- **What to independently verify:** Trace the same example on paper and compare with the unit test "debt simplification produces minimal transactions (known example)" in `server/tests/balanceService.test.js`. Run `npm test` and confirm it passes.
- **Expected outcome:** You can explain the greedy algorithm and the n−1 bound in your own words.
- **My result/notes:** Code0 (via OpenRouter) explained the greedy matching and traced A +50000, B +20000, C -40000, D -30000 paise as: C pays A 40000, D pays A 10000, D pays B 20000 — 3 transactions for 4 members. I verified this against `simplifyDebts` in `balanceService.js` (sorted debtor/creditor lists with two pointers, each step settling min(|debt|, credit)) and against the unit test "debt simplification produces minimal transactions (known example)", which asserts exactly these three payments; `npm test` passes. One nuance I noted: the final transaction settles both remaining members at once, which is why the bound is at most n-1.

## Activity 2 — Generate split-validation edge cases

- **Files:** `server/src/services/balanceService.js`, `server/src/controllers/expenseController.js`
- **Prompt to paste into Code0:**
  > Look at `computeEqualSplits`, `computePercentageSplits` and `validateExactSplits`. List edge cases that could break the rule "splits must sum exactly to the total" — for example ₹100 split among 3 people, percentages like 33.33/33.33/33.34, zero amounts, or a member appearing twice. For each case, tell me what the current code does.
- **What to independently verify:** Pick 3 cases and test them yourself — either add a quick `node -e` call to the functions or try them in the app's Add Expense form (exact/percentage modes show a live total). Check the server rejects bad splits with a 400.
- **Expected outcome:** A list of edge cases, most already handled by integer-paise maths + server validation; note any gap you found.
- **My result/notes:** Code0 listed the right edge cases (Rs 100 among 3, percentages not summing to 100, duplicate member, negative and empty splits, floating-point precision), but because it could not index the repository it guessed at the implementation. I verified each case by running the functions directly: equal split of 10000 paise among 3 gives 3334/3333/3333 (remainder paise to the first members, not floating-point rounding); 33.33/33.33/33.34 percent gives 3333/3333/3334 via the largest-remainder method; percentages summing to 90 are rejected with a 400 (not scaled, as Code0 guessed); negative exact splits and empty member lists are rejected; and a duplicate member is rejected in `expenseController.prepareExpense` before the service is called. Amounts are integer paise, so exact-split validation uses exact equality, not an epsilon comparison.

## Activity 3 — Refactor / review the ExpenseForm component

- **File:** `client/src/components/ExpenseForm.jsx`
- **Prompt to paste into Code0:**
  > Review this React component. It computes a live split preview that mirrors the server logic. Suggest one small refactor that improves readability without changing behaviour, and explain why the server must still recompute and validate the splits instead of trusting this preview.
- **What to independently verify:** Apply only a change you fully understand (or none, if the suggestion is worse). Then run `npm run build --prefix client` and manually add an expense in all three split modes to confirm nothing broke.
- **Expected outcome:** A cleaner component (or a justified decision to keep it), with the app still building and working.
- **My result/notes:** Code0 could not index the repository, so it gave a generic suggestion: extract the preview computation into a pure function instead of burying logic in render/useEffect. I checked the actual component first — it already used `useMemo` with no state mutation in render — but the preview maths was still inline in the component, so the extraction was worth doing. `computeSplitPreview(splitType, members, splitState, totalPaise)` now sits above the component as a pure function and the `useMemo` just calls it; behaviour is unchanged. Verified with a successful client production build and `npm test` (32/32). Code0's explanation of server-side revalidation (untrusted client, single source of truth) matches why `expenseController` recomputes splits via `buildSplits` instead of trusting the preview.

## Activity 4 — Debug a rounding / CORS-style issue

- **Files:** `client/src/components/ExpenseForm.jsx`, `client/vite.config.js`, `server/src/app.js`
- **Prompt to paste into Code0:**
  > In SplitEase the client sends `amountPaise` as an integer and the Vite dev server proxies `/api` to Express on port 5000. Explain two bugs that could appear here: (1) floating-point rounding if amounts were sent in rupees as decimals, and (2) CORS errors if the proxy was removed. How does the current code prevent each one?
- **What to independently verify:** In the browser, add an expense of ₹100 split equally among 3 members and confirm the shares are ₹33.34 / ₹33.33 / ₹33.33 (sum ₹100). Check `vite.config.js` proxy + the `cors` setup in `server/src/app.js`.
- **Expected outcome:** You can explain integer-paise money handling and the dev-proxy vs CORS setup.
- **My result/notes:** Code0 explained both bugs correctly in general terms. I verified against the actual code: `client/vite.config.js` proxies `/api` to `http://localhost:5000`, so in development the browser only talks to the Vite origin (5173) and no CORS check is triggered; `server/src/app.js` also has CORS middleware restricted to `CLIENT_URL` (default `http://localhost:5173`) as a safety net for direct API calls — not the open `*` Code0 guessed. For money, the client converts rupees to integer paise once at the input boundary (`Math.round(amount * 100)` in `ExpenseForm`) and the API, database and balance maths only ever handle integer paise, so splits sum exactly with no floating-point drift.

## Activity 5 — Generate additional API test cases

- **Files:** `server/tests/api.test.js`, `server/src/routes/groupRoutes.js`
- **Prompt to paste into Code0:**
  > Based on the existing tests in `server/tests/api.test.js` (node:test + supertest), suggest 3 additional API test cases for SplitEase that are not already covered — for example deleting a group also deleting its expenses, or settling with yourself being rejected. Write them in the same style.
- **What to independently verify:** Add at least one suggested test yourself, run `npm test`, and confirm it passes for the right reason (temporarily break the expected value to see it fail, then fix it back).
- **Expected outcome:** Extra passing tests that you understand line by line.
- **My result/notes:** Code0 suggested three cases: deleting a group cascade-deletes its expenses, settling with yourself is rejected, and percentages not summing to 100 are rejected. The third already existed in the suite, so I adapted the first two to the real API (Code0's draft used invented routes, field names and TypeScript syntax that do not exist in this codebase) and added them to `server/tests/api.test.js`: self-settlement returns 400, and deleting a group removes its expenses and settlements (verified with direct model counts). Full suite: **34/34 tests pass**.

---

### Summary

| # | Activity | Code0 helped me… | I verified by… | Final outcome |
|---|----------|------------------|----------------|---------------|
| 1 | Explain `simplifyDebts` | Explained greedy largest-debtor/largest-creditor matching and traced a 4-member example | Compared the trace with the code and the known-example unit test; ran `npm test` | Trace matched exactly (3 payments); I can explain the n-1 bound |
| 2 | Split-validation edge cases | Listed edge cases for equal/percentage/exact splits | Ran each case against the real functions and checked the controller validation | Most guesses were wrong in detail (integer paise, reject-not-scale, duplicate check in controller); actual behaviour confirmed and documented |
| 3 | Refactor `ExpenseForm` | Suggested extracting preview maths into a pure function; explained server revalidation | Checked component already used `useMemo`; applied extraction, ran client build + tests | Cleaner component, behaviour unchanged, build and tests pass |
| 4 | Debug rounding / CORS | Explained float rounding and CORS/proxy behaviour | Checked `vite.config.js` proxy, CORS origin in `app.js`, and paise conversion in `ExpenseForm` | Explanation confirmed, with CORS restricted to the client origin rather than open `*` |
| 5 | Generate API tests | Suggested cascade-delete, self-settlement and percentage-sum cases | Adapted the two new cases to the real API (third already existed); ran `npm test` | Two new tests added; suite now 34/34 passing |
