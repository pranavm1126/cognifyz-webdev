// Task 8 - background job processing: in-process task queue with concurrency,
// retries (exponential backoff) and a status history that the dashboard can display.
// To scale out, replace this file with BullMQ + Redis and keep the same enqueue()/register() API.
const handlers = new Map();
const pending = [];
const history = []; // newest first, capped
let running = 0;
let seq = 0;
const CONCURRENCY = 2;
const HISTORY_LIMIT = 200;

function register(type, fn) {
  handlers.set(type, fn);
}

function enqueue(type, payload = {}, { userId = null, maxAttempts = 3 } = {}) {
  if (!handlers.has(type)) throw new Error(`No handler registered for job type "${type}"`);
  const job = {
    id: ++seq, type, payload, userId, maxAttempts,
    status: 'queued', attempts: 0, error: null, result: null,
    createdAt: new Date().toISOString(), finishedAt: null,
  };
  pending.push(job);
  history.unshift(job);
  if (history.length > HISTORY_LIMIT) history.pop();
  setImmediate(pump);
  return job;
}

function pump() {
  while (running < CONCURRENCY && pending.length) {
    const job = pending.shift();
    running++;
    run(job).finally(() => { running--; pump(); });
  }
}

async function run(job) {
  job.status = 'active';
  job.attempts++;
  try {
    job.result = (await handlers.get(job.type)(job.payload, job)) ?? null;
    job.status = 'completed';
    job.finishedAt = new Date().toISOString();
  } catch (err) {
    if (job.attempts < job.maxAttempts) {
      job.status = 'retrying';
      job.error = err.message;
      setTimeout(() => { job.status = 'queued'; pending.push(job); pump(); }, 500 * 2 ** (job.attempts - 1)).unref();
    } else {
      job.status = 'failed';
      job.error = err.message;
      job.finishedAt = new Date().toISOString();
      console.error(`[queue] job #${job.id} (${job.type}) failed:`, err.message);
    }
  }
}

function list({ userId = null, limit = 25 } = {}) {
  const rows = userId == null ? history : history.filter((j) => j.userId === userId);
  return rows.slice(0, limit).map(({ payload, ...job }) => job);
}

module.exports = { register, enqueue, list };
