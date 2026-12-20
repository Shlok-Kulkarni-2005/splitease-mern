const express = require('express');
const { body, query } = require('express-validator');
const group = require('../controllers/groupController');
const expense = require('../controllers/expenseController');
const settlement = require('../controllers/settlementController');
const { protect } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { GROUP_TYPES } = require('../models/Group');
const { CATEGORIES, SPLIT_TYPES } = require('../models/Expense');

const router = express.Router();
router.use(protect); // every group route needs a logged-in user

const groupValidators = [
  body('name').trim().notEmpty().withMessage('Group name is required').isLength({ max: 80 }),
  body('type').optional().isIn(GROUP_TYPES).withMessage(`Type must be one of: ${GROUP_TYPES.join(', ')}`),
  body('description').optional({ values: 'falsy' }).trim().isLength({ max: 300 }),
];
const expenseValidators = [
  body('title').trim().notEmpty().withMessage('Title is required').isLength({ max: 120 }),
  body('amountPaise').isInt({ min: 1 }).withMessage('Amount must be greater than zero').toInt(),
  body('category').optional().isIn(CATEGORIES).withMessage(`Category must be one of: ${CATEGORIES.join(', ')}`),
  body('date').optional({ values: 'falsy' }).isISO8601().withMessage('Date must be valid'),
  body('paidBy').notEmpty().withMessage('Paid-by member is required'),
  body('splitType').optional().isIn(SPLIT_TYPES).withMessage(`Split type must be one of: ${SPLIT_TYPES.join(', ')}`),
];
const settlementValidators = [
  body('fromMember').notEmpty().withMessage('From member is required'),
  body('toMember').notEmpty().withMessage('To member is required'),
  body('amountPaise').isInt({ min: 1 }).withMessage('Amount must be greater than zero').toInt(),
  body('date').optional({ values: 'falsy' }).isISO8601().withMessage('Date must be valid'),
];

router.route('/').get(group.listGroups).post(groupValidators, validate, group.createGroup);
router.route('/:id')
  .get(group.getGroup)
  .put([body('name').optional().trim().notEmpty().withMessage('Group name cannot be empty'),
    body('type').optional().isIn(GROUP_TYPES)], validate, group.updateGroup)
  .delete(group.deleteGroup);

router.post('/:id/members', [body('name').trim().notEmpty().withMessage('Member name is required')], validate, group.addMember);
router.delete('/:id/members/:memberId', group.removeMember);
router.get('/:id/balances', group.getBalances);

router.route('/:id/expenses')
  .get([query('category').optional().isIn(CATEGORIES),
    query('sort').optional().isIn(['date', '-date', 'amount', '-amount'])], validate, expense.listExpenses)
  .post(expenseValidators, validate, expense.createExpense);
router.route('/:id/expenses/:expenseId')
  .put(expenseValidators, validate, expense.updateExpense)
  .delete(expense.deleteExpense);

router.route('/:id/settlements')
  .get(settlement.listSettlements)
  .post(settlementValidators, validate, settlement.createSettlement);
router.delete('/:id/settlements/:settlementId', settlement.deleteSettlement);

module.exports = router;
