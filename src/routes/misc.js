// Task 7 (external API) + Task 6 (role-based authorization) + Task 8 (job + cache visibility).
const express = require('express');
const db = require('../db');
const AppError = require('../utils/AppError');
const { requireAuth, requireRole } = require('../middleware/auth');
const { getWeather } = require('../services/weather');
const queue = require('../services/queue');
const cache = require('../services/cache');
const limits = require('../middleware/rateLimit');

const router = express.Router();
router.use(requireAuth);

router.get('/external/weather', limits.external, async (req, res) => {
  const city = typeof req.query.city === 'string' ? req.query.city.trim() : '';
  if (city.length < 2 || city.length > 60) throw new AppError(400, 'Enter a city name (2-60 characters).');
  res.json({ data: await getWeather(city) });
});

router.get('/jobs', (req, res) => {
  res.json({ data: queue.list({ userId: req.user.id }), cache: cache.info() });
});

// Admin only: proves authorization is enforced by role, not just by being logged in.
router.get('/admin/users', requireRole('admin'), (req, res) => {
  const rows = db
    .prepare('SELECT u.id, u.name, u.email, u.role, u.created_at, COUNT(t.id) AS tasks FROM users u LEFT JOIN tasks t ON t.user_id = u.id GROUP BY u.id ORDER BY u.id')
    .all();
  res.json({ data: rows });
});

module.exports = router;
