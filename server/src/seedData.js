const User = require('./models/User');
const Group = require('./models/Group');
const Expense = require('./models/Expense');
const Settlement = require('./models/Settlement');
const { buildSplits } = require('./services/balanceService');

const DEMO_EMAIL = 'demo@splitease.app';
const DEMO_PASSWORD = 'demo1234';
const rupees = (r) => Math.round(r * 100); // UI rupees -> integer paise
const daysAgo = (d) => { const date = new Date(); date.setDate(date.getDate() - d); return date; };
const monthsAgo = (m, day = 10) => { const date = new Date(); date.setMonth(date.getMonth() - m, day); return date; };

async function makeExpense(group, ownerId, { title, amount, category, date, paidBy, splitType = 'equal', memberIds, splits, note = '' }) {
  const amountPaise = rupees(amount);
  const finalSplits = buildSplits(splitType, amountPaise, {
    memberIds: memberIds || group.members.map((m) => m._id),
    splits: splits ? splits.map((s) => ({
      memberId: s.memberId,
      percentage: s.percentage,
      amountPaise: s.amount !== undefined ? rupees(s.amount) : undefined,
    })) : undefined,
  });
  return Expense.create({
    group: group._id, owner: ownerId, title, amountPaise, category, date,
    paidBy, splitType, splits: finalSplits, note,
  });
}

/**
 * Create (or reset) the demo account with two groups so the dashboard,
 * charts and balances look alive immediately. Safe to run repeatedly.
 */
async function seedDemoData() {
  let user = await User.findOne({ email: DEMO_EMAIL });
  if (!user) user = await User.create({ name: 'Shlok Kulkarni', email: DEMO_EMAIL, password: DEMO_PASSWORD });

  const oldGroups = await Group.find({ owner: user._id }).select('_id');
  await Expense.deleteMany({ owner: user._id });
  await Settlement.deleteMany({ owner: user._id });
  await Group.deleteMany({ _id: { $in: oldGroups.map((g) => g._id) } });

  // ---- Group 1: Flat 4B Roommates ----
  const flat = await Group.create({
    name: 'Flat 4B Roommates', type: 'flat', owner: user._id,
    description: 'Rent, groceries and bills for our 2BHK near college.',
    members: [
      { name: 'Shlok Kulkarni', email: DEMO_EMAIL, isOwner: true, userId: user._id },
      { name: 'Rahul Sharma' }, { name: 'Sneha Patil' }, { name: 'Amit Verma' },
    ],
  });
  const [vivek, rahul, sneha, amit] = flat.members;

  await makeExpense(flat, user._id, { title: 'December rent', amount: 24000, category: 'rent', date: monthsAgo(0, 2), paidBy: vivek._id });
  await makeExpense(flat, user._id, { title: 'Monthly groceries — BigBasket', amount: 4850, category: 'groceries', date: daysAgo(6), paidBy: sneha._id });
  await makeExpense(flat, user._id, { title: 'Electricity bill', amount: 1860, category: 'utilities', date: daysAgo(9), paidBy: rahul._id });
  await makeExpense(flat, user._id, { title: 'Wi-Fi recharge (JioFiber)', amount: 999, category: 'utilities', date: daysAgo(12), paidBy: vivek._id });
  await makeExpense(flat, user._id, {
    title: 'Pizza night — Domino\'s', amount: 1275, category: 'food', date: daysAgo(4), paidBy: amit._id,
    splitType: 'percentage',
    splits: [
      { memberId: vivek._id, percentage: 30 }, { memberId: rahul._id, percentage: 30 },
      { memberId: sneha._id, percentage: 20 }, { memberId: amit._id, percentage: 20 },
    ],
    note: 'Sneha & Amit had the veg pizza, split by what we ate.',
  });
  await makeExpense(flat, user._id, { title: 'Vegetables & milk (weekly)', amount: 860, category: 'groceries', date: daysAgo(2), paidBy: rahul._id });
  await makeExpense(flat, user._id, {
    title: 'Cab to railway station', amount: 640, category: 'travel', date: daysAgo(15), paidBy: vivek._id,
    memberIds: [vivek._id, rahul._id, amit._id], note: 'Sneha was not travelling.',
  });
  await makeExpense(flat, user._id, { title: 'November rent', amount: 24000, category: 'rent', date: monthsAgo(1, 2), paidBy: sneha._id });
  await makeExpense(flat, user._id, { title: 'House cleaning supplies', amount: 540, category: 'other', date: monthsAgo(1, 18), paidBy: amit._id });
  await makeExpense(flat, user._id, {
    title: 'Birthday cake for Sneha', amount: 750, category: 'food', date: monthsAgo(2, 14), paidBy: vivek._id,
    splitType: 'exact',
    splits: [
      { memberId: vivek._id, amount: 250 }, { memberId: rahul._id, amount: 250 }, { memberId: amit._id, amount: 250 },
    ],
    note: 'Birthday girl does not pay!',
  });

  await Settlement.create([
    { group: flat._id, owner: user._id, fromMember: rahul._id, toMember: vivek._id, amountPaise: rupees(3000), date: daysAgo(5), note: 'UPI — part of rent share' },
    { group: flat._id, owner: user._id, fromMember: amit._id, toMember: sneha._id, amountPaise: rupees(1200), date: daysAgo(3), note: 'Cash' },
  ]);

  // ---- Group 2: Goa Trip ----
  const goa = await Group.create({
    name: 'Goa Trip', type: 'trip', owner: user._id,
    description: 'Semester-break trip — stay, food and scooters.',
    members: [
      { name: 'Shlok Kulkarni', email: DEMO_EMAIL, isOwner: true, userId: user._id },
      { name: 'Rahul Sharma' }, { name: 'Sneha Patil' }, { name: 'Priya Nair' },
    ],
  });
  const [gShlok, gRahul, gSneha, gPriya] = goa.members;
  await makeExpense(goa, user._id, { title: 'Beach villa (2 nights)', amount: 16000, category: 'travel', date: monthsAgo(1, 20), paidBy: gShlok._id });
  await makeExpense(goa, user._id, { title: 'Scooter rentals', amount: 2800, category: 'travel', date: monthsAgo(1, 21), paidBy: gRahul._id });
  await makeExpense(goa, user._id, { title: 'Seafood dinner at Baga', amount: 3650, category: 'food', date: monthsAgo(1, 21), paidBy: gPriya._id });
  await makeExpense(goa, user._id, { title: 'Water sports package', amount: 6000, category: 'entertainment', date: monthsAgo(1, 22), paidBy: gSneha._id });
  await Settlement.create({
    group: goa._id, owner: user._id, fromMember: gRahul._id, toMember: gShlok._id,
    amountPaise: rupees(2000), date: monthsAgo(1, 25), note: 'UPI',
  });

  return user;
}

module.exports = { seedDemoData, DEMO_EMAIL, DEMO_PASSWORD };
