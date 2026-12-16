// Task 5 - RESTful CRUD API.  Task 6 - every endpoint needs a login and only touches the caller's own rows.
// Task 8 - GET responses are cached per user and the cache is invalidated on every write.
const express = require('express');
const db = require('../db');
const AppError = require('../utils/AppError');
const cache = require('../services/cache');
const queue = require('../services/queue');
const { requireAuth } = require('../middleware/auth');
const { validateTask, STATUSES } = require('../validators');

const router = express.Router();
router.use(requireAuth);

const invalidate = (userId) => cache.delPrefix(`tasks:${userId}:`);

function findOwned(req) {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isInteger(id) || id < 1) throw new AppError(400, 'Task id must be a positive number.');
  // Filtering by user_id means other people's tasks look like they do not exist (404, not 403).
  const task = db.prepare('SELECT * FROM tasks WHERE id = ? AND user_id = ?').get(id, req.user.id);
  if (!task) throw new AppError(404, 'Task not found.');
  return task;
}

// GET /api/tasks?status=todo&q=report&page=1&limit=20
router.get('/', (req, res) => {
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
  const status = STATUSES.includes(req.query.status) ? req.query.status : null;
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 60) : '';

  const key = `tasks:${req.user.id}:${page}:${limit}:${status || ''}:${q}`;
  const cached = cache.get(key);
  res.set('X-Cache', cached ? 'HIT' : 'MISS');
  if (cached) return res.json(cached);

  const where = ['user_id = ?'];
  const params = [req.user.id];
  if (status) { where.push('status = ?'); params.push(status); }
  if (q) { where.push('(title LIKE ? OR description LIKE ?)'); params.push(`%${q}%`, `%${q}%`); }
  const clause = where.join(' AND ');

  const data = db.prepare(`SELECT * FROM tasks WHERE ${clause} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`).all(...params, limit, (page - 1) * limit);
  const total = db.prepare(`SELECT COUNT(*) AS n FROM tasks WHERE ${clause}`).get(...params).n;
  const counts = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  for (const row of db.prepare('SELECT status, COUNT(*) AS n FROM tasks WHERE user_id = ? GROUP BY status').all(req.user.id)) counts[row.status] = row.n;

  const body = { data, meta: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)), counts } };
  cache.set(key, body, 30_000);
  res.json(body);
});

router.get('/:id', (req, res) => res.json({ data: findOwned(req) }));

router.post('/', (req, res) => {
  const { values, errors, valid } = validateTask(req.body);
  if (!valid) throw new AppError(422, 'Please fix the highlighted fields.', errors);
  const { lastInsertRowid } = db
    .prepare('INSERT INTO tasks (user_id, title, description, status, priority, due_date) VALUES (?, ?, ?, ?, ?, ?)')
    .run(req.user.id, values.title, values.description, values.status, values.priority, values.due_date);
  invalidate(req.user.id);
  res.status(201).location(`/api/tasks/${lastInsertRowid}`).json({ data: db.prepare('SELECT * FROM tasks WHERE id = ?').get(lastInsertRowid) });
});

function update(req, res, partial) {
  const existing = findOwned(req);
  const { values, errors, valid } = validateTask(req.body, { partial });
  if (!valid) throw new AppError(422, 'Please fix the highlighted fields.', errors);
  const next = { ...existing, ...values };
  db.prepare("UPDATE tasks SET title=?, description=?, status=?, priority=?, due_date=?, updated_at=datetime('now') WHERE id=? AND user_id=?")
    .run(next.title, next.description, next.status, next.priority, next.due_date, existing.id, req.user.id);
  invalidate(req.user.id);
  if (existing.status !== 'done' && next.status === 'done') queue.enqueue('task-completed', { title: next.title }, { userId: req.user.id });
  res.json({ data: db.prepare('SELECT * FROM tasks WHERE id = ?').get(existing.id) });
}

router.put('/:id', (req, res) => update(req, res, false));   // replace: title required
router.patch('/:id', (req, res) => update(req, res, true));  // partial update

router.delete('/:id', (req, res) => {
  const task = findOwned(req);
  db.prepare('DELETE FROM tasks WHERE id = ? AND user_id = ?').run(task.id, req.user.id);
  invalidate(req.user.id);
  res.status(204).end();
});

module.exports = router;
