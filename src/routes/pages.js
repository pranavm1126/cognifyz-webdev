// Tasks 1-3: server-side rendered pages (EJS), form submissions, server-side validation, temporary storage.
const express = require('express');
const { TOPICS, PASSWORD_RULES, validateContact } = require('../validators');
const { requirePageAuth } = require('../middleware/auth');
const queue = require('../services/queue');

const router = express.Router();

// Task 2 - "temporary server-side storage": lives in memory, cleared on restart.
const submissions = [];
const MAX_SUBMISSIONS = 100;

router.get('/', (req, res) => res.render('index', { title: 'Home' }));

router.get('/contact', (req, res) => {
  res.render('contact', { title: 'Contact', topics: TOPICS, values: { topic: TOPICS[0] }, errors: {} });
});

// Task 1 - form submission endpoint. Task 2 - validated on the server before it is stored.
router.post('/contact', (req, res) => {
  const { values, errors, valid } = validateContact(req.body);
  if (!valid) {
    return res.status(422).render('contact', { title: 'Contact', topics: TOPICS, values, errors });
  }
  submissions.unshift({ ...values, id: Date.now(), receivedAt: new Date().toISOString() });
  if (submissions.length > MAX_SUBMISSIONS) submissions.pop();
  queue.enqueue('contact-notification', { name: values.name, topic: values.topic });
  res.redirect('/submissions?sent=1');
});

router.get('/submissions', (req, res) => {
  res.render('submissions', { title: 'Submissions', submissions, sent: req.query.sent === '1' });
});

router.get('/register', (req, res) => {
  if (req.user) return res.redirect('/dashboard');
  res.render('register', { title: 'Create account', rules: PASSWORD_RULES.map(({ id, label }) => ({ id, label })) });
});

router.get('/login', (req, res) => {
  if (req.user) return res.redirect('/dashboard');
  const next = typeof req.query.next === 'string' && req.query.next.startsWith('/') && !req.query.next.startsWith('//') ? req.query.next : '/dashboard';
  res.render('login', { title: 'Log in', next, oauthError: req.query.error || null });
});

// Task 4 - client-side routed single page app, served only to logged-in users.
router.get('/dashboard', requirePageAuth, (req, res) => res.render('dashboard', { title: 'Dashboard' }));

module.exports = router;
