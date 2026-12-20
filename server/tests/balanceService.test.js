const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  computeEqualSplits, computePercentageSplits, validateExactSplits,
  computeNetBalances, simplifyDebts,
} = require('../src/services/balanceService');

test('equal split distributes remainder paise deterministically', () => {
  // ₹100 among 3 people cannot divide evenly in paise.
  const splits = computeEqualSplits(10000, ['a', 'b', 'c']);
  assert.deepEqual(splits.map((s) => s.amountPaise), [3334, 3333, 3333]);
  assert.equal(splits.reduce((sum, s) => sum + s.amountPaise, 0), 10000);
});

test('equal split of an even amount is exact', () => {
  const splits = computeEqualSplits(2400000, ['a', 'b', 'c', 'd']);
  assert.deepEqual(splits.map((s) => s.amountPaise), [600000, 600000, 600000, 600000]);
});

test('percentage split rounds with largest remainder and sums to total', () => {
  const splits = computePercentageSplits(9999, [
    { memberId: 'a', percentage: 33.33 },
    { memberId: 'b', percentage: 33.33 },
    { memberId: 'c', percentage: 33.34 },
  ]);
  assert.equal(splits.reduce((sum, s) => sum + s.amountPaise, 0), 9999);
});

test('percentage split rejects percentages not summing to 100', () => {
  assert.throws(
    () => computePercentageSplits(10000, [{ memberId: 'a', percentage: 60 }, { memberId: 'b', percentage: 30 }]),
    /add up to 100/
  );
});

test('exact split accepts splits summing to total', () => {
  const splits = validateExactSplits(75000, [
    { memberId: 'a', amountPaise: 25000 },
    { memberId: 'b', amountPaise: 25000 },
    { memberId: 'c', amountPaise: 25000 },
  ]);
  assert.equal(splits.length, 3);
});

test('exact split rejects splits not summing to total', () => {
  assert.throws(
    () => validateExactSplits(10000, [{ memberId: 'a', amountPaise: 4000 }, { memberId: 'b', amountPaise: 4000 }]),
    /must add up to the total/
  );
});

test('net balances: payer credited, split members debited, sum is zero', () => {
  const members = [{ _id: 'a' }, { _id: 'b' }, { _id: 'c' }];
  const expenses = [{
    paidBy: 'a', amountPaise: 30000,
    splits: [
      { memberId: 'a', amountPaise: 10000 },
      { memberId: 'b', amountPaise: 10000 },
      { memberId: 'c', amountPaise: 10000 },
    ],
  }];
  const net = computeNetBalances(members, expenses, []);
  assert.equal(net.a, 20000); // paid 300, owes own 100 -> should receive 200
  assert.equal(net.b, -10000);
  assert.equal(net.c, -10000);
  assert.equal(Object.values(net).reduce((s, v) => s + v, 0), 0);
});

test('settlement moves balances towards zero', () => {
  const members = [{ _id: 'a' }, { _id: 'b' }];
  const expenses = [{ paidBy: 'a', amountPaise: 10000, splits: [{ memberId: 'a', amountPaise: 5000 }, { memberId: 'b', amountPaise: 5000 }] }];
  const settlements = [{ fromMember: 'b', toMember: 'a', amountPaise: 5000 }];
  const net = computeNetBalances(members, expenses, settlements);
  assert.equal(net.a, 0);
  assert.equal(net.b, 0);
});

test('debt simplification produces minimal transactions (known example)', () => {
  // A should receive ₹500, B should receive ₹200, C owes ₹400, D owes ₹300.
  const result = simplifyDebts([
    { memberId: 'a', amountPaise: 50000 },
    { memberId: 'b', amountPaise: 20000 },
    { memberId: 'c', amountPaise: -40000 },
    { memberId: 'd', amountPaise: -30000 },
  ]);
  assert.equal(result.length, 3); // at most n-1
  assert.deepEqual(result[0], { from: 'c', to: 'a', amountPaise: 40000 });
  assert.deepEqual(result[1], { from: 'd', to: 'a', amountPaise: 10000 });
  assert.deepEqual(result[2], { from: 'd', to: 'b', amountPaise: 20000 });
  // Applying the suggestions zeroes everyone out.
  const net = { a: 50000, b: 20000, c: -40000, d: -30000 };
  result.forEach((t) => { net[t.from] += t.amountPaise; net[t.to] -= t.amountPaise; });
  assert.deepEqual(net, { a: 0, b: 0, c: 0, d: 0 });
});

test('debt simplification of settled balances is empty', () => {
  assert.deepEqual(simplifyDebts([{ memberId: 'a', amountPaise: 0 }, { memberId: 'b', amountPaise: 0 }]), []);
});

test('simplification invariant holds for random-ish balances', () => {
  const balances = [12345, -6789, 22222, -10000, -17778].map((amountPaise, i) => ({ memberId: `m${i}`, amountPaise }));
  assert.equal(balances.reduce((s, b) => s + b.amountPaise, 0), 0);
  const result = simplifyDebts(balances);
  assert.ok(result.length <= balances.length - 1);
  const net = Object.fromEntries(balances.map((b) => [b.memberId, b.amountPaise]));
  result.forEach((t) => { net[t.from] += t.amountPaise; net[t.to] -= t.amountPaise; });
  assert.ok(Object.values(net).every((v) => v === 0));
});
