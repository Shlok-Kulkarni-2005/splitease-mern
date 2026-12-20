const User = require('../models/User');
const asyncHandler = require('../utils/asyncHandler');
const generateToken = require('../utils/generateToken');

const publicUser = (u) => ({ id: u._id, name: u.name, email: u.email, createdAt: u.createdAt });

// POST /api/auth/register
const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;
  if (await User.findOne({ email: email.toLowerCase() })) {
    return res.status(409).json({ success: false, message: 'An account with this email already exists' });
  }
  const user = await User.create({ name, email, password });
  return res.status(201).json({ success: true, message: 'Account created successfully', data: { user: publicUser(user), token: generateToken(user._id) } });
});

// POST /api/auth/login
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
  // Same message either way so registered emails are not revealed.
  if (!user || !(await user.matchPassword(password))) {
    return res.status(401).json({ success: false, message: 'Invalid email or password' });
  }
  return res.json({ success: true, message: 'Logged in successfully', data: { user: publicUser(user), token: generateToken(user._id) } });
});

// GET /api/auth/me
const getMe = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { user: publicUser(req.user) } });
});

module.exports = { register, login, getMe };
