// Task 7 - OAuth 2.0 "Authorization Code" flow with GitHub.
// Enabled only when GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET are set (see .env.example).
const express = require('express');
const crypto = require('crypto');
const db = require('../db');
const AppError = require('../utils/AppError');
const { fetchJson } = require('../services/http');
const { issueToken } = require('../middleware/auth');
const queue = require('../services/queue');

const router = express.Router();
const enabled = () => Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET);
const baseUrl = () => process.env.BASE_URL || `http://localhost:${process.env.PORT || 3000}`;

router.get('/github', (req, res) => {
  if (!enabled()) throw new AppError(501, 'GitHub login is not configured on this server.');
  const state = crypto.randomBytes(16).toString('hex'); // CSRF protection for the OAuth round-trip
  res.cookie('oauth_state', state, { httpOnly: true, sameSite: 'lax', maxAge: 10 * 60_000, secure: process.env.NODE_ENV === 'production' });
  const params = new URLSearchParams({
    client_id: process.env.GITHUB_CLIENT_ID,
    redirect_uri: `${baseUrl()}/auth/github/callback`,
    scope: 'read:user user:email',
    state,
  });
  res.redirect(`https://github.com/login/oauth/authorize?${params}`);
});

router.get('/github/callback', async (req, res) => {
  if (!enabled()) throw new AppError(501, 'GitHub login is not configured on this server.');
  const { code, state, error } = req.query;
  if (error) return res.redirect('/login?error=' + encodeURIComponent('GitHub login was cancelled.'));
  if (!code || !state || state !== req.cookies.oauth_state) throw new AppError(400, 'OAuth state mismatch. Start the login again.');
  res.clearCookie('oauth_state');

  const token = await fetchJson('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: process.env.GITHUB_CLIENT_ID,
      client_secret: process.env.GITHUB_CLIENT_SECRET,
      code,
      redirect_uri: `${baseUrl()}/auth/github/callback`,
    }),
  });
  if (!token.access_token) throw new AppError(400, 'GitHub did not return an access token.');

  const auth = { Authorization: `Bearer ${token.access_token}` };
  const profile = await fetchJson('https://api.github.com/user', { headers: auth });
  let email = profile.email;
  if (!email) {
    const emails = await fetchJson('https://api.github.com/user/emails', { headers: auth });
    email = (emails.find((e) => e.primary && e.verified) || emails.find((e) => e.verified) || {}).email;
  }
  if (!email) throw new AppError(400, 'Your GitHub account has no verified email address.');
  email = email.toLowerCase();

  let user = db.prepare('SELECT * FROM users WHERE github_id = ?').get(String(profile.id)) || db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (user) {
    if (!user.github_id) db.prepare('UPDATE users SET github_id = ? WHERE id = ?').run(String(profile.id), user.id);
  } else {
    const { lastInsertRowid } = db.prepare('INSERT INTO users (name, email, github_id) VALUES (?, ?, ?)').run(profile.name || profile.login, email, String(profile.id));
    user = db.prepare('SELECT * FROM users WHERE id = ?').get(lastInsertRowid);
    queue.enqueue('welcome-email', { name: user.name, email: user.email }, { userId: user.id });
  }
  issueToken(res, user);
  res.redirect('/dashboard');
});

module.exports = router;
module.exports.enabled = enabled;
