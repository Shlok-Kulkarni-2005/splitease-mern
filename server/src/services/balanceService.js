/**
 * balanceService.js — the core money logic of SplitEase.
 *
 * Everything here is a pure function (no database, no Express), which makes
 * it easy to unit-test. All amounts are INTEGER PAISE (₹1 = 100 paise).
 * Using integers avoids floating-point errors like 0.1 + 0.2 !== 0.3,
 * which matter when splits must add up to the exact total.
 */

function badRequest(message) {
  const err = new Error(message);
  err.statusCode = 400;
  return err;
}

/**
 * Split a total equally among members.
 * Example: 10000 paise (₹100) among 3 members -> 3334, 3333, 3333.
 * The remainder paise go one each to the first members in the list
 * (deterministic), so the splits always sum EXACTLY to the total.
 */
function computeEqualSplits(totalPaise, memberIds) {
  if (!memberIds || memberIds.length === 0) throw badRequest('At least one member is required to split an expense');
  const base = Math.floor(totalPaise / memberIds.length);
  const remainder = totalPaise - base * memberIds.length;
  return memberIds.map((memberId, index) => ({
    memberId: String(memberId),
    amountPaise: base + (index < remainder ? 1 : 0),
  }));
}

/**
 * Split by percentage using the "largest remainder" method:
 * floor every share, then hand the leftover paise to the members whose
 * exact share had the largest fractional part. Splits sum to the total.
 * Percentages must add up to 100.
 */
function computePercentageSplits(totalPaise, percentageSplits) {
  if (!percentageSplits || percentageSplits.length === 0) throw badRequest('Percentage splits are required');
  const totalPercent = percentageSplits.reduce((sum, s) => sum + Number(s.percentage || 0), 0);
  if (Math.abs(totalPercent - 100) > 0.01) {
    throw badRequest(`Percentages must add up to 100 (currently ${totalPercent})`);
  }
  const shares = percentageSplits.map((s) => {
    const exact = (totalPaise * Number(s.percentage)) / 100;
    return { memberId: String(s.memberId), percentage: Number(s.percentage), amountPaise: Math.floor(exact), fraction: exact - Math.floor(exact) };
  });
  let leftover = totalPaise - shares.reduce((sum, s) => sum + s.amountPaise, 0);
  const byFraction = [...shares].sort((a, b) => b.fraction - a.fraction);
  for (let i = 0; leftover > 0; i = (i + 1) % byFraction.length) {
    byFraction[i].amountPaise += 1;
    leftover -= 1;
  }
  return shares.map(({ memberId, percentage, amountPaise }) => ({ memberId, percentage, amountPaise }));
}

/**
 * Validate exact-amount splits: every amount must be >= 0 and the splits
 * must sum EXACTLY to the expense total (in paise).
 */
function validateExactSplits(totalPaise, exactSplits) {
  if (!exactSplits || exactSplits.length === 0) throw badRequest('Exact splits are required');
  const splits = exactSplits.map((s) => ({ memberId: String(s.memberId), amountPaise: Math.round(Number(s.amountPaise)) }));
  if (splits.some((s) => !Number.isFinite(s.amountPaise) || s.amountPaise < 0)) {
    throw badRequest('Split amounts cannot be negative');
  }
  const sum = splits.reduce((total, s) => total + s.amountPaise, 0);
  if (sum !== totalPaise) {
    throw badRequest(`Exact splits must add up to the total amount (splits: ${sum} paise, total: ${totalPaise} paise)`);
  }
  return splits;
}

/**
 * Build the final splits[] for an expense from the client's input,
 * depending on the chosen split type. Throws a 400 error on bad input.
 */
function buildSplits(splitType, totalPaise, input = {}) {
  if (splitType === 'equal') return computeEqualSplits(totalPaise, input.memberIds);
  if (splitType === 'percentage') return computePercentageSplits(totalPaise, input.splits);
  if (splitType === 'exact') return validateExactSplits(totalPaise, input.splits);
  throw badRequest(`Invalid split type: ${splitType}`);
}

/**
 * Net balance per member.
 *   balance > 0  -> the group owes this member (they should RECEIVE money)
 *   balance < 0  -> this member owes the group (they should PAY)
 *
 * For each expense: the payer is credited the full amount, and every
 * member in the splits is debited their share.
 * For each settlement (A pays B): A's balance increases (debt cleared)
 * and B's balance decreases (they received what they were owed).
 * Invariant: all balances always sum to exactly 0.
 */
function computeNetBalances(members, expenses, settlements) {
  const balances = {};
  members.forEach((m) => { balances[String(m._id || m.id || m)] = 0; });

  const add = (memberId, amount) => {
    const key = String(memberId);
    if (balances[key] === undefined) balances[key] = 0;
    balances[key] += amount;
  };

  expenses.forEach((expense) => {
    add(expense.paidBy, expense.amountPaise);
    expense.splits.forEach((split) => add(split.memberId, -split.amountPaise));
  });
  settlements.forEach((settlement) => {
    add(settlement.fromMember, settlement.amountPaise);
    add(settlement.toMember, -settlement.amountPaise);
  });

  return balances;
}

/**
 * Debt simplification (greedy algorithm).
 *
 * Instead of everyone paying everyone, repeatedly match the largest
 * debtor with the largest creditor and settle min(|debt|, credit).
 * Each step fully settles at least one person, so with n members we get
 * at most n-1 transactions — usually far fewer than the naive web of IOUs.
 *
 * Input:  [{ memberId, amountPaise }] net balances (sum must be 0)
 * Output: [{ from, to, amountPaise }] suggested payments
 */
function simplifyDebts(balanceList) {
  const debtors = balanceList
    .filter((b) => b.amountPaise < 0)
    .map((b) => ({ memberId: String(b.memberId), amount: -b.amountPaise }))
    .sort((a, b) => b.amount - a.amount);
  const creditors = balanceList
    .filter((b) => b.amountPaise > 0)
    .map((b) => ({ memberId: String(b.memberId), amount: b.amountPaise }))
    .sort((a, b) => b.amount - a.amount);

  const transactions = [];
  let i = 0; // debtor pointer
  let j = 0; // creditor pointer
  while (i < debtors.length && j < creditors.length) {
    const payment = Math.min(debtors[i].amount, creditors[j].amount);
    if (payment > 0) {
      transactions.push({ from: debtors[i].memberId, to: creditors[j].memberId, amountPaise: payment });
    }
    debtors[i].amount -= payment;
    creditors[j].amount -= payment;
    if (debtors[i].amount === 0) i += 1;
    if (creditors[j].amount === 0) j += 1;
  }
  return transactions;
}

module.exports = {
  computeEqualSplits,
  computePercentageSplits,
  validateExactSplits,
  buildSplits,
  computeNetBalances,
  simplifyDebts,
};
