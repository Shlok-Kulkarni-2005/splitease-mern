const mongoose = require('mongoose');

const CATEGORIES = ['rent', 'groceries', 'food', 'travel', 'utilities', 'entertainment', 'other'];
const SPLIT_TYPES = ['equal', 'exact', 'percentage'];

const splitSchema = new mongoose.Schema(
  {
    memberId: { type: mongoose.Schema.Types.ObjectId, required: true },
    amountPaise: { type: Number, required: true, min: 0 }, // integer paise
    percentage: { type: Number, default: null }, // only for percentage splits
  },
  { _id: false }
);

const expenseSchema = new mongoose.Schema(
  {
    group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', required: true, index: true },
    // Denormalised owner so dashboard aggregation/isolation queries stay simple.
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: [true, 'Title is required'], trim: true, maxlength: 120 },
    amountPaise: { type: Number, required: true, min: [1, 'Amount must be greater than zero'] },
    category: { type: String, enum: CATEGORIES, default: 'other' },
    date: { type: Date, default: Date.now },
    paidBy: { type: mongoose.Schema.Types.ObjectId, required: true }, // member id inside the group
    splitType: { type: String, enum: SPLIT_TYPES, default: 'equal' },
    splits: { type: [splitSchema], required: true },
    note: { type: String, trim: true, maxlength: 300, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Expense', expenseSchema);
module.exports.CATEGORIES = CATEGORIES;
module.exports.SPLIT_TYPES = SPLIT_TYPES;
