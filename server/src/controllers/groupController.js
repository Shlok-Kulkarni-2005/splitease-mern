const Group = require('../models/Group');
const Expense = require('../models/Expense');
const Settlement = require('../models/Settlement');
const asyncHandler = require('../utils/asyncHandler');
const { getOwnedGroup } = require('./helpers');
const { computeNetBalances, simplifyDebts } = require('../services/balanceService');

// POST /api/groups — creator is added as the first (owner) member.
const createGroup = asyncHandler(async (req, res) => {
  const { name, description, type, members = [] } = req.body;
  const extraMembers = members
    .filter((m) => m && m.name && m.name.trim())
    .map((m) => ({ name: m.name.trim(), email: (m.email || '').trim(), isOwner: false }));
  const group = await Group.create({
    name, description: description || '', type: type || 'flat', owner: req.user._id,
    members: [{ name: req.user.name, email: req.user.email, isOwner: true, userId: req.user._id }, ...extraMembers],
  });
  res.status(201).json({ success: true, message: 'Group created', data: group });
});

// GET /api/groups — with per-group totals for the dashboard cards.
const listGroups = asyncHandler(async (req, res) => {
  const groups = await Group.find({ owner: req.user._id }).sort('-createdAt').lean();
  const totals = await Expense.aggregate([
    { $match: { owner: req.user._id } },
    { $group: { _id: '$group', totalPaise: { $sum: '$amountPaise' }, expenseCount: { $sum: 1 } } },
  ]);
  const byGroup = Object.fromEntries(totals.map((t) => [String(t._id), t]));
  const data = groups.map((g) => ({
    ...g,
    totalPaise: byGroup[String(g._id)]?.totalPaise || 0,
    expenseCount: byGroup[String(g._id)]?.expenseCount || 0,
  }));
  res.json({ success: true, data });
});

// GET /api/groups/:id
const getGroup = asyncHandler(async (req, res) => {
  const group = await getOwnedGroup(req, res);
  if (group) res.json({ success: true, data: group });
});

// PUT /api/groups/:id
const updateGroup = asyncHandler(async (req, res) => {
  const group = await getOwnedGroup(req, res);
  if (!group) return;
  ['name', 'description', 'type'].forEach((f) => { if (req.body[f] !== undefined) group[f] = req.body[f]; });
  await group.save();
  res.json({ success: true, message: 'Group updated', data: group });
});

// DELETE /api/groups/:id — also removes its expenses and settlements.
const deleteGroup = asyncHandler(async (req, res) => {
  const group = await getOwnedGroup(req, res);
  if (!group) return;
  await Expense.deleteMany({ group: group._id });
  await Settlement.deleteMany({ group: group._id });
  await group.deleteOne();
  res.json({ success: true, message: 'Group deleted', data: { id: group._id } });
});

// POST /api/groups/:id/members
const addMember = asyncHandler(async (req, res) => {
  const group = await getOwnedGroup(req, res);
  if (!group) return;
  group.members.push({ name: req.body.name.trim(), email: (req.body.email || '').trim(), isOwner: false });
  await group.save();
  res.status(201).json({ success: true, message: 'Member added', data: group });
});

// DELETE /api/groups/:id/members/:memberId
// Blocked if the member appears in any expense/settlement — removing them
// would corrupt balances. The owner member can never be removed.
const removeMember = asyncHandler(async (req, res) => {
  const group = await getOwnedGroup(req, res);
  if (!group) return;
  const member = group.members.id(req.params.memberId);
  if (!member) return res.status(404).json({ success: false, message: 'Member not found' });
  if (member.isOwner) return res.status(400).json({ success: false, message: 'The group owner cannot be removed' });

  const inExpense = await Expense.exists({
    group: group._id,
    $or: [{ paidBy: member._id }, { 'splits.memberId': member._id }],
  });
  const inSettlement = await Settlement.exists({
    group: group._id,
    $or: [{ fromMember: member._id }, { toMember: member._id }],
  });
  if (inExpense || inSettlement) {
    return res.status(400).json({
      success: false,
      message: `Cannot remove ${member.name}: they are part of existing expenses or settlements. Settle up and delete those records first.`,
    });
  }
  member.deleteOne();
  await group.save();
  return res.json({ success: true, message: 'Member removed', data: group });
});

// GET /api/groups/:id/balances
// Per-member net balance + simplified "who pays whom" suggestions.
const getBalances = asyncHandler(async (req, res) => {
  const group = await getOwnedGroup(req, res);
  if (!group) return;
  const [expenses, settlements] = await Promise.all([
    Expense.find({ group: group._id }).lean(),
    Settlement.find({ group: group._id }).lean(),
  ]);
  const net = computeNetBalances(group.members, expenses, settlements);
  const nameOf = (id) => group.members.find((m) => String(m._id) === String(id))?.name || 'Unknown';

  const balances = group.members.map((m) => ({
    memberId: m._id, name: m.name, isOwner: m.isOwner, balancePaise: net[String(m._id)] || 0,
  }));
  const suggestions = simplifyDebts(balances.map((b) => ({ memberId: b.memberId, amountPaise: b.balancePaise })))
    .map((t) => ({ ...t, fromName: nameOf(t.from), toName: nameOf(t.to) }));
  const totalSpentPaise = expenses.reduce((sum, e) => sum + e.amountPaise, 0);

  res.json({ success: true, data: { balances, suggestions, totalSpentPaise, expenseCount: expenses.length } });
});

module.exports = { createGroup, listGroups, getGroup, updateGroup, deleteGroup, addMember, removeMember, getBalances };
