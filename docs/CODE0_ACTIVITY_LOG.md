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
- **My result/notes:** _(fill in after running it)_

## Activity 2 — Generate split-validation edge cases

- **Files:** `server/src/services/balanceService.js`, `server/src/controllers/expenseController.js`
- **Prompt to paste into Code0:**
  > Look at `computeEqualSplits`, `computePercentageSplits` and `validateExactSplits`. List edge cases that could break the rule "splits must sum exactly to the total" — for example ₹100 split among 3 people, percentages like 33.33/33.33/33.34, zero amounts, or a member appearing twice. For each case, tell me what the current code does.
- **What to independently verify:** Pick 3 cases and test them yourself — either add a quick `node -e` call to the functions or try them in the app's Add Expense form (exact/percentage modes show a live total). Check the server rejects bad splits with a 400.
- **Expected outcome:** A list of edge cases, most already handled by integer-paise maths + server validation; note any gap you found.
- **My result/notes:** _(fill in after running it)_

## Activity 3 — Refactor / review the ExpenseForm component

- **File:** `client/src/components/ExpenseForm.jsx`
- **Prompt to paste into Code0:**
  > Review this React component. It computes a live split preview that mirrors the server logic. Suggest one small refactor that improves readability without changing behaviour, and explain why the server must still recompute and validate the splits instead of trusting this preview.
- **What to independently verify:** Apply only a change you fully understand (or none, if the suggestion is worse). Then run `npm run build --prefix client` and manually add an expense in all three split modes to confirm nothing broke.
- **Expected outcome:** A cleaner component (or a justified decision to keep it), with the app still building and working.
- **My result/notes:** _(fill in after running it)_

## Activity 4 — Debug a rounding / CORS-style issue

- **Files:** `client/src/components/ExpenseForm.jsx`, `client/vite.config.js`, `server/src/app.js`
- **Prompt to paste into Code0:**
  > In SplitEase the client sends `amountPaise` as an integer and the Vite dev server proxies `/api` to Express on port 5000. Explain two bugs that could appear here: (1) floating-point rounding if amounts were sent in rupees as decimals, and (2) CORS errors if the proxy was removed. How does the current code prevent each one?
- **What to independently verify:** In the browser, add an expense of ₹100 split equally among 3 members and confirm the shares are ₹33.34 / ₹33.33 / ₹33.33 (sum ₹100). Check `vite.config.js` proxy + the `cors` setup in `server/src/app.js`.
- **Expected outcome:** You can explain integer-paise money handling and the dev-proxy vs CORS setup.
- **My result/notes:** _(fill in after running it)_

## Activity 5 — Generate additional API test cases

- **Files:** `server/tests/api.test.js`, `server/src/routes/groupRoutes.js`
- **Prompt to paste into Code0:**
  > Based on the existing tests in `server/tests/api.test.js` (node:test + supertest), suggest 3 additional API test cases for SplitEase that are not already covered — for example deleting a group also deleting its expenses, or settling with yourself being rejected. Write them in the same style.
- **What to independently verify:** Add at least one suggested test yourself, run `npm test`, and confirm it passes for the right reason (temporarily break the expected value to see it fail, then fix it back).
- **Expected outcome:** Extra passing tests that you understand line by line.
- **My result/notes:** _(fill in after running it)_

---

### Summary to fill in before submitting

| # | Activity | Code0 helped me… | I verified by… | Final outcome |
|---|----------|------------------|----------------|---------------|
| 1 | Explain `simplifyDebts` | | | |
| 2 | Split-validation edge cases | | | |
| 3 | Refactor `ExpenseForm` | | | |
| 4 | Debug rounding / CORS | | | |
| 5 | Generate API tests | | | |
