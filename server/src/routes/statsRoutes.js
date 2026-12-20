const express = require('express');
const { dashboardStats } = require('../controllers/statsController');
const { protect } = require('../middleware/auth');
const router = express.Router();
router.get('/dashboard', protect, dashboardStats);
module.exports = router;
