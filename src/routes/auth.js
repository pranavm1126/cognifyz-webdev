// Task 6 - user authentication API.
const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const AppError = require('../utils/AppError');
const { validateRegister } = require('../validators');
const { issueToken, publicUser, requireAuth } = require('../middleware/auth');
const queue = require('../services/queue');
const limits = require('../middleware/rateLimit');

const router = express.Router();

router.post('/register', limits.auth, async (req, res) => {
  const { values, errors, valid } = validateRegister(req.body);
  if (!valid) throw new AppError(422, 'Please fix the highlighted fields.', errors);

  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(values.email)) {
    throw new AppError(409, 'An account with this email already exists.', { email: 'Email already registered.' });
  }
  const hash = await bcrypt.hash(values.password, 10);
  const role = process.env.ADMIN_EMAIL && process.env.ADMIN_EMAIL.toLowerCase() === values.email ? 'admin' : 'user';
  const { lastInsertRowid } = db.prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)').run(values.name, values.email, hash, role);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(lastInsertRowid);

  issueToken(res, user);
  queue.enqueue('welcome-email', { name: user.name, email: user.email }, { userId: user.id }); // Task 8: runs in the background
  res.status(201).json({ user: publicUser(user) });
});

router.post('/login', limits.auth, async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const user = email ? db.prepare('SELECT * FROM users WHERE email = ?').get(email) : null;

  // Same message for "no such user" and "wrong password" so accounts cannot be enumerated.
  const ok = user && user.password_hash && (await bcrypt.compare(password, user.password_hash));
  if (!ok) throw new AppError(401, 'Incorrect email or password.');

  issueToken(res, user);
  res.json({ user: publicUser(user) });
});

router.post('/logout', (req, res) => {
  res.clearCookie('token');
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));

module.exports = router;
