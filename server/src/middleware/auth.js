const jwt = require('jsonwebtoken');
const User = require('../models/User');

/** Protects a route: requires "Authorization: Bearer <JWT>". Sets req.user. */
async function protect(req, res, next) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, message: 'Not authorized, no token provided' });
  }
  try {
    const decoded = jwt.verify(header.split(' ')[1], process.env.JWT_SECRET || 'splitease-dev-secret-change-me');
    const user = await User.findById(decoded.id).select('-password');
    if (!user) return res.status(401).json({ success: false, message: 'Not authorized, user no longer exists' });
    req.user = user;
    return next();
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Not authorized, token is invalid or expired' });
  }
}
module.exports = { protect };
