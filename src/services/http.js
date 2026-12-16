// Task 7 - outbound HTTP helper with timeout, retry and error normalisation.
const AppError = require('../utils/AppError');

async function fetchJson(url, { method = 'GET', headers = {}, body, timeoutMs = 5000, retries = 1 } = {}) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        method,
        headers: { Accept: 'application/json', 'User-Agent': 'cognifyz-task-hub', ...headers },
        body,
        signal: controller.signal,
      });
      if (!res.ok) {
        // 4xx will not get better by retrying
        if (res.status >= 400 && res.status < 500) throw new AppError(502, `Upstream service rejected the request (${res.status}).`);
        throw new Error(`Upstream responded with ${res.status}`);
      }
      return await res.json();
    } catch (err) {
      lastErr = err;
      if (err instanceof AppError) throw err;
    } finally {
      clearTimeout(timer);
    }
  }
  const timedOut = lastErr && lastErr.name === 'AbortError';
  throw new AppError(timedOut ? 504 : 502, timedOut ? 'The external service took too long to respond.' : 'The external service is unavailable right now.');
}

module.exports = { fetchJson };
