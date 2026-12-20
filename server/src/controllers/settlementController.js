const Settlement = require('../models/Settlement');
const asyncHandler = require('../utils/asyncHandler');
const { getOwnedGroup, memberExists } = require('./helpers');

// GET /api/groups/:id/settlements
const listSettlements = asyncHandler(async (req, res) => {
  const group = await getOwnedGroup(req, res);
  if (!group) return;
  const settlements = await Settlement.find({ group: group._id }).sort({ date: -1, createdAt: -1 }).lean();
  res.json({ success: true, data: settlements });
});

// POST /api/groups/:id/settlements
const createSettlement = asyncHandler(async (req, res) => {
  const group = await getOwnedGroup(req, res);
  if (!group) return;
  const { fromMember, toMember, amountPaise, date, note } = req.body;
  if (!memberExists(group, fromMember) || !memberExists(group, toMember)) {
    return res.status(400).json({ success: false, message: 'Both members must belong to this group' });
  }
  if (String(fromMember) === String(toMember)) {
    return res.status(400).json({ success: false, message: 'A member cannot settle with themselves' });
  }
  const settlement = await Settlement.create({
    group: group._id, owner: req.user._id, fromMember, toMember,
    amountPaise, date: date || new Date(), note: note || '',
  });
  return res.status(201).json({ success: true, message: 'Settlement recorded', data: settlement });
});

// DELETE /api/groups/:id/settlements/:settlementId
const deleteSettlement = asyncHandler(async (req, res) => {
  const group = await getOwnedGroup(req, res);
  if (!group) return;
  const settlement = await Settlement.findOneAndDelete({ _id: req.params.settlementId, group: group._id });
  if (!settlement) return res.status(404).json({ success: false, message: 'Settlement not found' });
  return res.json({ success: true, message: 'Settlement deleted', data: { id: settlement._id } });
});

module.exports = { listSettlements, createSettlement, deleteSettlement };
