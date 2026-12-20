const Expense = require('../models/Expense');
const asyncHandler = require('../utils/asyncHandler');
const { getOwnedGroup, memberExists } = require('./helpers');
const { buildSplits } = require('../services/balanceService');

function escapeRegExp(text) { return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

/**
 * Validate payer + split members belong to the group and build splits.
 * The client sends amount in paise (amountPaise) — the UI converts ₹.
 * Returns { splits } or sends an error response and returns null.
 */
function prepareExpense(group, body, res) {
  const { amountPaise, paidBy, splitType = 'equal', memberIds, splits } = body;
  if (!memberExists(group, paidBy)) {
    res.status(400).json({ success: false, message: 'Payer must be a member of this group' });
    return null;
  }
  const involved = splitType === 'equal' ? memberIds : (splits || []).map((s) => s.memberId);
  if (!involved || involved.length === 0) {
    res.status(400).json({ success: false, message: 'Select at least one member to split with' });
    return null;
  }
  if (involved.some((id) => !memberExists(group, id))) {
    res.status(400).json({ success: false, message: 'All split members must belong to this group' });
    return null;
  }
  if (new Set(involved.map(String)).size !== involved.length) {
    res.status(400).json({ success: false, message: 'A member cannot appear twice in the split' });
    return null;
  }
  try {
    return { splits: buildSplits(splitType, amountPaise, { memberIds, splits }) };
  } catch (err) {
    res.status(err.statusCode || 400).json({ success: false, message: err.message });
    return null;
  }
}

// POST /api/groups/:id/expenses
const createExpense = asyncHandler(async (req, res) => {
  const group = await getOwnedGroup(req, res);
  if (!group) return;
  const prepared = prepareExpense(group, req.body, res);
  if (!prepared) return;
  const { title, amountPaise, category, date, paidBy, splitType, note } = req.body;
  const expense = await Expense.create({
    group: group._id, owner: req.user._id, title, amountPaise,
    category: category || 'other', date: date || new Date(), paidBy,
    splitType: splitType || 'equal', splits: prepared.splits, note: note || '',
  });
  res.status(201).json({ success: true, message: 'Expense added', data: expense });
});

// GET /api/groups/:id/expenses?search=&category=&sort=date|-date|amount|-amount
const listExpenses = asyncHandler(async (req, res) => {
  const group = await getOwnedGroup(req, res);
  if (!group) return;
  const filter = { group: group._id };
  if (req.query.category) filter.category = req.query.category;
  if (req.query.search) filter.title = new RegExp(escapeRegExp(req.query.search.trim()), 'i');
  const sortMap = { date: { date: 1 }, '-date': { date: -1 }, amount: { amountPaise: 1 }, '-amount': { amountPaise: -1 } };
  const expenses = await Expense.find(filter).sort(sortMap[req.query.sort] || { date: -1, createdAt: -1 }).lean();
  res.json({ success: true, data: expenses });
});

// PUT /api/groups/:id/expenses/:expenseId
const updateExpense = asyncHandler(async (req, res) => {
  const group = await getOwnedGroup(req, res);
  if (!group) return;
  const expense = await Expense.findOne({ _id: req.params.expenseId, group: group._id });
  if (!expense) return res.status(404).json({ success: false, message: 'Expense not found' });
  const prepared = prepareExpense(group, req.body, res);
  if (!prepared) return undefined;
  const { title, amountPaise, category, date, paidBy, splitType, note } = req.body;
  Object.assign(expense, {
    title, amountPaise, category: category || expense.category,
    date: date || expense.date, paidBy, splitType: splitType || 'equal',
    splits: prepared.splits, note: note || '',
  });
  await expense.save();
  return res.json({ success: true, message: 'Expense updated', data: expense });
});

// DELETE /api/groups/:id/expenses/:expenseId
const deleteExpense = asyncHandler(async (req, res) => {
  const group = await getOwnedGroup(req, res);
  if (!group) return;
  const expense = await Expense.findOneAndDelete({ _id: req.params.expenseId, group: group._id });
  if (!expense) return res.status(404).json({ success: false, message: 'Expense not found' });
  return res.json({ success: true, message: 'Expense deleted', data: { id: expense._id } });
});

module.exports = { createExpense, listExpenses, updateExpense, deleteExpense };
