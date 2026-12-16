// Task 6 - authentication (JWT in an httpOnly cookie) and authorization (roles + ownership).
const jwt = require('jsonwebtoken');
const db = require('../db');
const AppError = require('../utils/AppError');

const isProd = process.env.NODE_ENV === 'production';
if (isProd && !process.env.JWT_SECRET) throw new Error('JWT_SECRET must be set in production.');
const SECRET = process.env.JWT_SECRET || 'dev-only-secret-change-me';
const MAX_AGE_MS = 2 * 60 * 60 * 1000;

function issueToken(res, user) {
  const token = jwt.sign({ sub: user.id, role: user.role }, SECRET, { expiresIn: Math.floor(MAX_AGE_MS / 1000) });
  res.cookie('token', token, { httpOnly: true, sameSite: 'lax', secure: isProd, maxAge: MAX_AGE_MS });
}

const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, github: Boolean(u.github_id), createdAt: u.created_at });

function readUser(req) {
  const header = req.get('Authorization') || '';
  const token = req.cookies.token || (header.startsWith('Bearer ') ? header.slice(7) : null);
  if (!token) return null;
  try {
    const { sub } = jwt.verify(token, SECRET);
    return db.prepare('SELECT * FROM users WHERE id = ?').get(sub) || null;
  } catch {
    return null;
  }
}

// Soft: attaches req.user when logged in (used by pages so the navbar can adapt).
function attachUser(req, res, next) {
  req.user = readUser(req);
  res.locals.user = req.user ? publicUser(req.user) : null;
  next();
}

function requireAuth(req, res, next) {
  req.user = req.user || readUser(req);
  if (!req.user) return next(new AppError(401, 'Please log in to continue.'));
  next();
}

function requireRole(role) {
  return (req, res, next) => {
    if (!req.user) return next(new AppError(401, 'Please log in to continue.'));
    if (req.user.role !== role) return next(new AppError(403, 'You do not have permission to do that.'));
    next();
  };
}

// For HTML pages: redirect instead of returning JSON.
function requirePageAuth(req, res, next) {
  if (!req.user) return res.redirect('/login?next=' + encodeURIComponent(req.originalUrl));
  next();
}

module.exports = { issueToken, publicUser, attachUser, requireAuth, requireRole, requirePageAuth };
