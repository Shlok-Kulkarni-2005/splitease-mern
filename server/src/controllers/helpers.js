const Group = require('../models/Group');

/**
 * Load a group ONLY if it belongs to the logged-in user.
 * Returning 404 (not 403) for other users' groups avoids leaking
 * whether a group id exists.
 */
async function getOwnedGroup(req, res) {
  const group = await Group.findOne({ _id: req.params.id, owner: req.user._id });
  if (!group) {
    res.status(404).json({ success: false, message: 'Group not found' });
    return null;
  }
  return group;
}

function memberExists(group, memberId) {
  return group.members.some((m) => String(m._id) === String(memberId));
}

module.exports = { getOwnedGroup, memberExists };
