const mongoose = require('mongoose');

// A recorded real-world payment from one member to another, e.g.
// "Rahul paid Vivek ₹500 via UPI". Recording it updates net balances.
const settlementSchema = new mongoose.Schema(
  {
    group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', required: true, index: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    fromMember: { type: mongoose.Schema.Types.ObjectId, required: true },
    toMember: { type: mongoose.Schema.Types.ObjectId, required: true },
    amountPaise: { type: Number, required: true, min: [1, 'Amount must be greater than zero'] },
    date: { type: Date, default: Date.now },
    note: { type: String, trim: true, maxlength: 200, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Settlement', settlementSchema);
