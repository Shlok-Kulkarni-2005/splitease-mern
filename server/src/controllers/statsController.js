const Group = require('../models/Group');
const Expense = require('../models/Expense');
const Settlement = require('../models/Settlement');
const asyncHandler = require('../utils/asyncHandler');
const { computeNetBalances } = require('../services/balanceService');

/**
 * GET /api/stats/dashboard
 * Totals, what the user is owed / owes (from their owner-member entry in
 * each group), category breakdown + last-6-months spend via MongoDB
 * aggregation pipelines, and recent expenses.
 */
const dashboardStats = asyncHandler(async (req, res) => {
  const ownerId = req.user._id;
  const groups = await Group.find({ owner: ownerId }).lean();

  const [categoryBreakdown, monthlyRaw, recentExpenses, totalAgg] = await Promise.all([
    Expense.aggregate([
      { $match: { owner: ownerId } },
      { $group: { _id: '$category', totalPaise: { $sum: '$amountPaise' }, count: { $sum: 1 } } },
      { $sort: { totalPaise: -1 } },
    ]),
    Expense.aggregate([
      { $match: { owner: ownerId, date: { $gte: new Date(new Date().setMonth(new Date().getMonth() - 5, 1)) } } },
      { $group: { _id: { year: { $year: '$date' }, month: { $month: '$date' } }, totalPaise: { $sum: '$amountPaise' } } },
      { $sort: { '_id.year': 1, '_id.month': 1 } },
    ]),
    Expense.find({ owner: ownerId }).sort({ date: -1, createdAt: -1 }).limit(5).populate('group', 'name').lean(),
    Expense.aggregate([
      { $match: { owner: ownerId } },
      { $group: { _id: null, totalPaise: { $sum: '$amountPaise' }, count: { $sum: 1 } } },
    ]),
  ]);

  // Fill the last 6 calendar months so the chart has no gaps.
  const monthlySpend = [];
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - i);
    const found = monthlyRaw.find((m) => m._id.year === d.getFullYear() && m._id.month === d.getMonth() + 1);
    monthlySpend.push({
      label: d.toLocaleString('en-IN', { month: 'short' }),
      year: d.getFullYear(), month: d.getMonth() + 1,
      totalPaise: found ? found.totalPaise : 0,
    });
  }

  // User's own net position across all groups.
  let youAreOwedPaise = 0;
  let youOwePaise = 0;
  for (const group of groups) {
    const [expenses, settlements] = await Promise.all([
      Expense.find({ group: group._id }).lean(),
      Settlement.find({ group: group._id }).lean(),
    ]);
    const net = computeNetBalances(group.members, expenses, settlements);
    const me = group.members.find((m) => m.isOwner);
    const myBalance = me ? net[String(me._id)] || 0 : 0;
    if (myBalance > 0) youAreOwedPaise += myBalance;
    else youOwePaise += -myBalance;
  }

  res.json({
    success: true,
    data: {
      totalSpentPaise: totalAgg[0]?.totalPaise || 0,
      expenseCount: totalAgg[0]?.count || 0,
      groupCount: groups.length,
      youAreOwedPaise,
      youOwePaise,
      categoryBreakdown: categoryBreakdown.map((c) => ({ category: c._id, totalPaise: c.totalPaise, count: c.count })),
      monthlySpend,
      recentExpenses,
    },
  });
});

module.exports = { dashboardStats };
