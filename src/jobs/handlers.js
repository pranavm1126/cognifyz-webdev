// Job handlers. These simulate slow work (sending email, etc.) so the HTTP request never waits for it.
const queue = require('../services/queue');
const cache = require('../services/cache');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

queue.register('welcome-email', async ({ name, email }) => {
  await sleep(400); // pretend to call an email provider
  console.log(`[job] welcome email sent to ${email}`);
  return `Welcome email to ${name} <${email}>`;
});

queue.register('contact-notification', async ({ name, topic }) => {
  await sleep(250);
  console.log(`[job] notified team about "${topic}" message from ${name}`);
  return `Team notified about ${topic}`;
});

queue.register('task-completed', async ({ title }) => {
  await sleep(150);
  return `Logged completion of "${title}"`;
});

queue.register('cache-sweep', async () => `Removed ${cache.sweep()} expired cache entries`);

// Recurring job: sweep expired cache entries every minute.
function startScheduler() {
  setInterval(() => queue.enqueue('cache-sweep'), 60_000).unref();
}

module.exports = { startScheduler };
