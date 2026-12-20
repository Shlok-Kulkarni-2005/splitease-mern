const mongoose = require('mongoose');

const GROUP_TYPES = ['hostel', 'trip', 'flat', 'other'];

// Members are subdocuments: roommates can be added by name without needing
// their own account. The group creator is added automatically with
// isOwner=true and linked to their user account via userId.
const memberSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 60 },
  email: { type: String, trim: true, lowercase: true, default: '' },
  isOwner: { type: Boolean, default: false },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
});

const groupSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Group name is required'], trim: true, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 300, default: '' },
    type: { type: String, enum: GROUP_TYPES, default: 'flat' },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    members: { type: [memberSchema], default: [] },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Group', groupSchema);
module.exports.GROUP_TYPES = GROUP_TYPES;
