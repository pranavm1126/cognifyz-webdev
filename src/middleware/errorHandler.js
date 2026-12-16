// Task 7/8 - centralised error handling. Throw AppError anywhere; this formats it for API or HTML clients.
const AppError = require('../utils/AppError');

const wantsJson = (req) => req.originalUrl.startsWith('/api') || req.accepts(['html', 'json']) === 'json';

function notFound(req, res, next) {
  next(new AppError(404, `Nothing found at ${req.method} ${req.originalUrl}`));
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  let status = err.status || 500;
  let message = err.expose ? err.message : 'Something went wrong on our side.';
  if (err.type === 'entity.parse.failed') { status = 400; message = 'Request body is not valid JSON.'; }
  if (err.type === 'entity.too.large') { status = 413; message = 'Request body is too large.'; }

  if (!err.expose) console.error(`[error] ${req.id} ${req.method} ${req.originalUrl}`, err);

  if (wantsJson(req)) {
    return res.status(status).json({ error: { message, ...(err.details ? { details: err.details } : {}), requestId: req.id } });
  }
  res.status(status).render('error', { title: `Error ${status}`, status, message });
}

module.exports = { notFound, errorHandler };
