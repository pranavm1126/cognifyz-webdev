// Task 8 - custom middleware: request id + response time header.
const crypto = require('crypto');

function requestId(req, res, next) {
  req.id = req.get('X-Request-Id') || crypto.randomUUID().slice(0, 8);
  res.setHeader('X-Request-Id', req.id);
  next();
}

function responseTime(req, res, next) {
  const start = process.hrtime.bigint();
  const end = res.end;
  res.end = function patchedEnd(...args) {
    if (!res.headersSent) {
      res.setHeader('X-Response-Time', `${(Number(process.hrtime.bigint() - start) / 1e6).toFixed(1)}ms`);
    }
    return end.apply(this, args);
  };
  next();
}

module.exports = { requestId, responseTime };
