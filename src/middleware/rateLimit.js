// Task 7 - rate limiting. Each limiter answers with the same JSON error shape as the rest of the API.
const { rateLimit } = require('express-rate-limit');

function limiter(windowMs, limit, message) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (req, res) => res.status(429).json({ error: { message } }),
  });
}

module.exports = {
  api: limiter(15 * 60_000, 300, 'Too many requests. Try again in a few minutes.'),
  auth: limiter(15 * 60_000, 20, 'Too many login attempts. Try again in 15 minutes.'),
  external: limiter(60_000, 15, 'Too many lookups. Wait a minute and try again.'),
};
