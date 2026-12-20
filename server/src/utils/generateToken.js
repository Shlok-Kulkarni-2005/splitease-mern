const jwt = require('jsonwebtoken');
/** Signed JWT carrying only the user id. */
function generateToken(userId) {
  return jwt.sign({ id: userId }, process.env.JWT_SECRET || 'splitease-dev-secret-change-me', {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}
module.exports = generateToken;
