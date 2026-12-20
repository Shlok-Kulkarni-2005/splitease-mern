const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.JWT_SECRET = 'test-secret';
const app = require('../src/app');

let mongo;
let tokenA;
let tokenB;
let groupId;
let members; // [owner, Rahul, Sneha]
let expenseId;

const userA = { name: 'Shlok Kulkarni', email: 'shlok@test.app', password: 'secret123' };
const userB = { name: 'Other', email: 'other@test.app', password: 'secret123' };
const auth = (token) => ({ Authorization: `Bearer ${token}` });

before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
});
after(async () => { await mongoose.disconnect(); await mongo.stop(); });

test('health check', async () => {
  const res = await request(app).get('/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
});

test('register returns token and hides password', async () => {
  const res = await request(app).post('/api/auth/register').send(userA);
  assert.equal(res.status, 201);
  assert.ok(res.body.data.token);
  assert.equal(res.body.data.user.password, undefined);
  tokenA = res.body.data.token;
});

test('login works, wrong password fails with 401', async () => {
  const ok = await request(app).post('/api/auth/login').send({ email: userA.email, password: userA.password });
  assert.equal(ok.status, 200);
  const bad = await request(app).post('/api/auth/login').send({ email: userA.email, password: 'wrong-pass' });
  assert.equal(bad.status, 401);
});

test('protected routes reject missing/invalid token with 401', async () => {
  assert.equal((await request(app).get('/api/groups')).status, 401);
  assert.equal((await request(app).get('/api/groups').set(auth('garbage'))).status, 401);
});

test('GET /me returns the logged-in user', async () => {
  const res = await request(app).get('/api/auth/me').set(auth(tokenA));
  assert.equal(res.status, 200);
  assert.equal(res.body.data.user.email, userA.email);
});

test('create group with members; creator is owner member', async () => {
  const res = await request(app).post('/api/groups').set(auth(tokenA)).send({
    name: 'Flat 4B', type: 'flat', members: [{ name: 'Rahul' }, { name: 'Sneha' }],
  });
  assert.equal(res.status, 201);
  assert.equal(res.body.data.members.length, 3);
  assert.equal(res.body.data.members[0].isOwner, true);
  groupId = res.body.data._id;
  members = res.body.data.members;
});

test('add equal-split expense; remainder paise handled', async () => {
  const res = await request(app).post(`/api/groups/${groupId}/expenses`).set(auth(tokenA)).send({
    title: 'Groceries', amountPaise: 10000, category: 'groceries',
    paidBy: members[0]._id, splitType: 'equal', memberIds: members.map((m) => m._id),
  });
  assert.equal(res.status, 201);
  assert.deepEqual(res.body.data.splits.map((s) => s.amountPaise), [3334, 3333, 3333]);
  expenseId = res.body.data._id;
});

test('add percentage-split expense', async () => {
  const res = await request(app).post(`/api/groups/${groupId}/expenses`).set(auth(tokenA)).send({
    title: 'Pizza', amountPaise: 100000, category: 'food', paidBy: members[1]._id, splitType: 'percentage',
    splits: [
      { memberId: members[0]._id, percentage: 50 },
      { memberId: members[1]._id, percentage: 30 },
      { memberId: members[2]._id, percentage: 20 },
    ],
  });
  assert.equal(res.status, 201);
  assert.deepEqual(res.body.data.splits.map((s) => s.amountPaise), [50000, 30000, 20000]);
});

test('add exact-split expense', async () => {
  const res = await request(app).post(`/api/groups/${groupId}/expenses`).set(auth(tokenA)).send({
    title: 'Cake', amountPaise: 75000, category: 'food', paidBy: members[0]._id, splitType: 'exact',
    splits: [
      { memberId: members[0]._id, amountPaise: 25000 },
      { memberId: members[1]._id, amountPaise: 50000 },
    ],
  });
  assert.equal(res.status, 201);
});

test('reject exact splits that do not sum to total', async () => {
  const res = await request(app).post(`/api/groups/${groupId}/expenses`).set(auth(tokenA)).send({
    title: 'Bad', amountPaise: 10000, paidBy: members[0]._id, splitType: 'exact',
    splits: [{ memberId: members[0]._id, amountPaise: 4000 }],
  });
  assert.equal(res.status, 400);
  assert.match(res.body.message, /add up to the total/);
});

test('reject percentages not summing to 100', async () => {
  const res = await request(app).post(`/api/groups/${groupId}/expenses`).set(auth(tokenA)).send({
    title: 'Bad %', amountPaise: 10000, paidBy: members[0]._id, splitType: 'percentage',
    splits: [{ memberId: members[0]._id, percentage: 60 }],
  });
  assert.equal(res.status, 400);
});

test('reject non-member payer and non-positive amount', async () => {
  const fakeId = new mongoose.Types.ObjectId().toString();
  const res = await request(app).post(`/api/groups/${groupId}/expenses`).set(auth(tokenA)).send({
    title: 'Bad payer', amountPaise: 10000, paidBy: fakeId, splitType: 'equal', memberIds: [members[0]._id],
  });
  assert.equal(res.status, 400);
  const zero = await request(app).post(`/api/groups/${groupId}/expenses`).set(auth(tokenA)).send({
    title: 'Zero', amountPaise: 0, paidBy: members[0]._id, splitType: 'equal', memberIds: [members[0]._id],
  });
  assert.equal(zero.status, 400);
});

test('balances endpoint: nets sum to zero and suggestions settle everyone', async () => {
  const res = await request(app).get(`/api/groups/${groupId}/balances`).set(auth(tokenA));
  assert.equal(res.status, 200);
  const { balances, suggestions, totalSpentPaise } = res.body.data;
  assert.equal(totalSpentPaise, 10000 + 100000 + 75000);
  assert.equal(balances.reduce((s, b) => s + b.balancePaise, 0), 0);
  const net = Object.fromEntries(balances.map((b) => [String(b.memberId), b.balancePaise]));
  suggestions.forEach((t) => { net[String(t.from)] += t.amountPaise; net[String(t.to)] -= t.amountPaise; });
  assert.ok(Object.values(net).every((v) => v === 0));
});

test('recording a settlement changes balances', async () => {
  const beforeRes = await request(app).get(`/api/groups/${groupId}/balances`).set(auth(tokenA));
  const suggestion = beforeRes.body.data.suggestions[0];
  assert.ok(suggestion, 'expected at least one settlement suggestion');

  const create = await request(app).post(`/api/groups/${groupId}/settlements`).set(auth(tokenA)).send({
    fromMember: suggestion.from, toMember: suggestion.to, amountPaise: suggestion.amountPaise, note: 'UPI',
  });
  assert.equal(create.status, 201);

  const afterRes = await request(app).get(`/api/groups/${groupId}/balances`).set(auth(tokenA));
  const beforeFrom = beforeRes.body.data.balances.find((b) => String(b.memberId) === String(suggestion.from));
  const afterFrom = afterRes.body.data.balances.find((b) => String(b.memberId) === String(suggestion.from));
  // Paying the suggested amount moves the payer's balance up by exactly that amount.
  assert.equal(afterFrom.balancePaise, beforeFrom.balancePaise + suggestion.amountPaise);
});

test('remove member with expenses is blocked', async () => {
  const res = await request(app).delete(`/api/groups/${groupId}/members/${members[1]._id}`).set(auth(tokenA));
  assert.equal(res.status, 400);
  assert.match(res.body.message, /Cannot remove/);
});

test('add then remove a fresh member works; owner cannot be removed', async () => {
  const add = await request(app).post(`/api/groups/${groupId}/members`).set(auth(tokenA)).send({ name: 'Temp' });
  assert.equal(add.status, 201);
  const temp = add.body.data.members.find((m) => m.name === 'Temp');
  const remove = await request(app).delete(`/api/groups/${groupId}/members/${temp._id}`).set(auth(tokenA));
  assert.equal(remove.status, 200);
  const removeOwner = await request(app).delete(`/api/groups/${groupId}/members/${members[0]._id}`).set(auth(tokenA));
  assert.equal(removeOwner.status, 400);
});

test('expense search and category filter', async () => {
  const search = await request(app).get(`/api/groups/${groupId}/expenses?search=pizza`).set(auth(tokenA));
  assert.equal(search.body.data.length, 1);
  const food = await request(app).get(`/api/groups/${groupId}/expenses?category=food`).set(auth(tokenA));
  assert.equal(food.body.data.length, 2);
});

test('update and delete expense', async () => {
  const update = await request(app).put(`/api/groups/${groupId}/expenses/${expenseId}`).set(auth(tokenA)).send({
    title: 'Groceries (updated)', amountPaise: 12000, category: 'groceries',
    paidBy: members[0]._id, splitType: 'equal', memberIds: members.map((m) => m._id),
  });
  assert.equal(update.status, 200);
  assert.equal(update.body.data.amountPaise, 12000);
  const del = await request(app).delete(`/api/groups/${groupId}/expenses/${expenseId}`).set(auth(tokenA));
  assert.equal(del.status, 200);
});

test('second user cannot access first user\'s group (404 isolation)', async () => {
  const reg = await request(app).post('/api/auth/register').send(userB);
  tokenB = reg.body.data.token;
  assert.equal((await request(app).get(`/api/groups/${groupId}`).set(auth(tokenB))).status, 404);
  assert.equal((await request(app).get(`/api/groups/${groupId}/balances`).set(auth(tokenB))).status, 404);
  assert.equal((await request(app).get(`/api/groups/${groupId}/expenses`).set(auth(tokenB))).status, 404);
  const list = await request(app).get('/api/groups').set(auth(tokenB));
  assert.equal(list.body.data.length, 0);
});

test('dashboard stats endpoint shape', async () => {
  const res = await request(app).get('/api/stats/dashboard').set(auth(tokenA));
  assert.equal(res.status, 200);
  const d = res.body.data;
  assert.ok(d.totalSpentPaise > 0);
  assert.equal(d.groupCount, 1);
  assert.ok(Array.isArray(d.categoryBreakdown) && d.categoryBreakdown.length > 0);
  assert.equal(d.monthlySpend.length, 6);
  assert.ok(Array.isArray(d.recentExpenses));
  assert.ok(typeof d.youAreOwedPaise === 'number' && typeof d.youOwePaise === 'number');
});

test('unknown route returns 404 JSON', async () => {
  const res = await request(app).get('/api/nope');
  assert.equal(res.status, 404);
  assert.equal(res.body.success, false);
});

// --- Added after Code0 Activity 5: suggested cases, adapted to this API ---
// (Code0's percentage-sum case already existed above, so it was not duplicated.)

test('settling with yourself is rejected', async () => {
  const res = await request(app).post(`/api/groups/${groupId}/settlements`).set(auth(tokenA)).send({
    fromMember: members[0]._id, toMember: members[0]._id, amountPaise: 5000,
  });
  assert.equal(res.status, 400);
  assert.match(res.body.message, /cannot settle with themselves/);
});

test('deleting a group also deletes its expenses and settlements', async () => {
  const Expense = require('../src/models/Expense');
  const Settlement = require('../src/models/Settlement');

  const created = await request(app).post('/api/groups').set(auth(tokenA)).send({
    name: 'Temporary trip', type: 'trip', members: [{ name: 'Guest' }],
  });
  assert.equal(created.status, 201);
  const tempGroupId = created.body.data._id;
  const tempMembers = created.body.data.members;

  const expense = await request(app).post(`/api/groups/${tempGroupId}/expenses`).set(auth(tokenA)).send({
    title: 'Taxi', amountPaise: 60000, category: 'travel',
    paidBy: tempMembers[0]._id, splitType: 'equal', memberIds: tempMembers.map((m) => m._id),
  });
  assert.equal(expense.status, 201);

  const settlement = await request(app).post(`/api/groups/${tempGroupId}/settlements`).set(auth(tokenA)).send({
    fromMember: tempMembers[1]._id, toMember: tempMembers[0]._id, amountPaise: 30000,
  });
  assert.equal(settlement.status, 201);

  const del = await request(app).delete(`/api/groups/${tempGroupId}`).set(auth(tokenA));
  assert.equal(del.status, 200);
  assert.equal((await request(app).get(`/api/groups/${tempGroupId}`).set(auth(tokenA))).status, 404);
  assert.equal(await Expense.countDocuments({ group: tempGroupId }), 0);
  assert.equal(await Settlement.countDocuments({ group: tempGroupId }), 0);
});
