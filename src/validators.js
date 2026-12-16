// Shared validation rules. The same rules are mirrored in the browser (inline JS) for fast feedback,
// but the server is always the source of truth (Task 2 + Task 4).

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^\+?[0-9\s-]{10,15}$/;
// \p{L} letters + \p{M} combining marks, so Devanagari names like "प्रणव मगदूम" are valid.
const NAME_RE = /^[\p{L}\p{M}\s.'-]+$/u;

const TOPICS = ['General question', 'Internship', 'Project collaboration', 'Feedback'];
const STATUSES = ['todo', 'doing', 'done'];
const PRIORITIES = ['low', 'medium', 'high'];

const PASSWORD_RULES = [
  { id: 'length', label: 'At least 8 characters', test: (p) => p.length >= 8 },
  { id: 'lower', label: 'One lowercase letter', test: (p) => /[a-z]/.test(p) },
  { id: 'upper', label: 'One uppercase letter', test: (p) => /[A-Z]/.test(p) },
  { id: 'digit', label: 'One number', test: (p) => /\d/.test(p) },
  { id: 'symbol', label: 'One symbol (e.g. ! @ # $)', test: (p) => /[^A-Za-z0-9]/.test(p) },
];

const clean = (v) => (typeof v === 'string' ? v.trim() : '');

function validateName(name, errors) {
  if (name.length < 2 || name.length > 50) errors.name = 'Name must be 2-50 characters.';
  else if (!NAME_RE.test(name)) errors.name = 'Name can only contain letters, spaces, . \' and -';
}

function validateEmail(email, errors) {
  if (!email) errors.email = 'Email is required.';
  else if (!EMAIL_RE.test(email) || email.length > 120) errors.email = 'Enter a valid email address.';
}

function validateContact(body = {}) {
  const values = {
    name: clean(body.name),
    email: clean(body.email).toLowerCase(),
    phone: clean(body.phone),
    topic: clean(body.topic),
    message: clean(body.message),
    newsletter: body.newsletter === 'on' || body.newsletter === true,
  };
  const errors = {};
  validateName(values.name, errors);
  validateEmail(values.email, errors);
  if (values.phone && !PHONE_RE.test(values.phone)) errors.phone = 'Phone must be 10-15 digits (spaces, - and + allowed).';
  if (!TOPICS.includes(values.topic)) errors.topic = 'Pick a topic from the list.';
  if (values.message.length < 10 || values.message.length > 500) errors.message = 'Message must be 10-500 characters.';
  return { values, errors, valid: Object.keys(errors).length === 0 };
}

function passwordIssues(password) {
  return PASSWORD_RULES.filter((r) => !r.test(password)).map((r) => r.label);
}

function validateRegister(body = {}) {
  const values = {
    name: clean(body.name),
    email: clean(body.email).toLowerCase(),
    password: typeof body.password === 'string' ? body.password : '',
  };
  const errors = {};
  validateName(values.name, errors);
  validateEmail(values.email, errors);
  const issues = passwordIssues(values.password);
  if (values.password.length > 72) errors.password = 'Password must be at most 72 characters.';
  else if (issues.length) errors.password = `Password needs: ${issues.join(', ').toLowerCase()}.`;
  return { values, errors, valid: Object.keys(errors).length === 0 };
}

function validateTask(body = {}, { partial = false } = {}) {
  const errors = {};
  const values = {};
  const has = (k) => body[k] !== undefined;

  if (!partial || has('title')) {
    values.title = clean(body.title);
    if (values.title.length < 1 || values.title.length > 100) errors.title = 'Title is required (max 100 characters).';
  }
  if (!partial || has('description')) {
    values.description = clean(body.description);
    if (values.description.length > 500) errors.description = 'Description can be at most 500 characters.';
  }
  if (!partial || has('status')) {
    values.status = body.status === undefined ? 'todo' : clean(body.status);
    if (!STATUSES.includes(values.status)) errors.status = `Status must be one of: ${STATUSES.join(', ')}.`;
  }
  if (!partial || has('priority')) {
    values.priority = body.priority === undefined ? 'medium' : clean(body.priority);
    if (!PRIORITIES.includes(values.priority)) errors.priority = `Priority must be one of: ${PRIORITIES.join(', ')}.`;
  }
  if (!partial || has('due_date')) {
    const d = body.due_date ? clean(body.due_date) : null;
    if (d && (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d)))) errors.due_date = 'Due date must look like YYYY-MM-DD.';
    values.due_date = d || null;
  }
  return { values, errors, valid: Object.keys(errors).length === 0 };
}

module.exports = { TOPICS, STATUSES, PRIORITIES, PASSWORD_RULES, validateContact, validateRegister, validateTask, passwordIssues, EMAIL_RE };
