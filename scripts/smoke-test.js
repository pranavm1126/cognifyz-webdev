// End-to-end check of every task against a throwaway database. Run: npm run smoke
process.env.DB_FILE = ':memory:';
process.env.NODE_ENV = 'test';
process.env.ADMIN_EMAIL = 'admin@example.com';
const assert = require('assert');
const app = require('../server');

let passed = 0;
const ok = (name) => { passed++; console.log('  ✓', name); };

async function main() {
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const jar = {};
  const call = async (method, url, body, who = 'a') => {
    const res = await fetch(base + url, {
      method, redirect: 'manual',
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(jar[who] ? { Cookie: jar[who] } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get('set-cookie');
    if (set && set.startsWith('token=')) jar[who] = set.split(';')[0];
    const text = await res.text();
    let json; try { json = JSON.parse(text); } catch { json = null; }
    return { status: res.status, json, text, headers: res.headers };
  };
  const form = (url, fields) => fetch(base + url, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(fields) });

  console.log('Tasks 1-2: SSR pages and forms');
  assert.strictEqual((await call('GET', '/')).status, 200); ok('home page renders (EJS)');
  assert.ok((await call('GET', '/contact')).text.includes('<form')); ok('contact form renders');
  let r = await form('/contact', { name: 'A', email: 'bad', topic: 'x', message: 'short' });
  assert.strictEqual(r.status, 422); assert.ok((await r.text()).includes('Enter a valid email address.')); ok('server-side validation rejects bad input with messages');
  r = await form('/contact', { name: 'प्रणव मगदूम', email: 'p@example.com', topic: 'Internship', message: 'Hello from the smoke test.' });
  assert.strictEqual(r.status, 302); ok('valid submission redirects (Devanagari name accepted)');
  assert.ok((await call('GET', '/submissions?sent=1')).text.includes('प्रणव मगदूम')); ok('submission stored and listed');

  console.log('Task 6: auth + authorization');
  assert.strictEqual((await call('GET', '/api/tasks')).status, 401); ok('API blocked without login');
  assert.strictEqual((await call('POST', '/api/auth/register', { name: 'Pranav', email: 'p@x.com', password: 'weak' })).status, 422); ok('weak password rejected by server');
  r = await call('POST', '/api/auth/register', { name: 'Pranav', email: 'p@x.com', password: 'Str0ng!Pass' });
  assert.strictEqual(r.status, 201); assert.ok(jar.a); ok('register + cookie issued');
  assert.strictEqual((await call('POST', '/api/auth/register', { name: 'Pranav', email: 'p@x.com', password: 'Str0ng!Pass' })).status, 409); ok('duplicate email rejected');
  assert.strictEqual((await call('POST', '/api/auth/login', { email: 'p@x.com', password: 'nope' }, 'zz')).status, 401); ok('wrong password rejected');
  await call('POST', '/api/auth/register', { name: 'Other', email: 'o@x.com', password: 'Str0ng!Pass' }, 'b');
  assert.strictEqual((await call('GET', '/dashboard', null, 'anon')).status, 302); ok('dashboard redirects anonymous users');

  console.log('Task 5: CRUD');
  r = await call('POST', '/api/tasks', { title: 'Write report', priority: 'high' });
  assert.strictEqual(r.status, 201); const id = r.json.data.id; ok('POST creates (201)');
  assert.strictEqual((await call('POST', '/api/tasks', { title: '' })).status, 422); ok('POST validates');
  r = await call('GET', '/api/tasks'); assert.strictEqual(r.json.data.length, 1); assert.strictEqual(r.headers.get('x-cache'), 'MISS'); ok('GET lists');
  r = await call('GET', '/api/tasks'); assert.strictEqual(r.headers.get('x-cache'), 'HIT'); ok('Task 8: second GET served from cache');
  r = await call('PATCH', `/api/tasks/${id}`, { status: 'done' }); assert.strictEqual(r.json.data.status, 'done'); ok('PATCH updates');
  r = await call('GET', '/api/tasks'); assert.strictEqual(r.headers.get('x-cache'), 'MISS'); assert.strictEqual(r.json.meta.counts.done, 1); ok('cache invalidated by write');
  assert.strictEqual((await call('GET', `/api/tasks/${id}`, null, 'b')).status, 404); ok("another user cannot read my task");
  assert.strictEqual((await call('DELETE', `/api/tasks/${id}`, null, 'b')).status, 404); ok('another user cannot delete my task');
  assert.strictEqual((await call('GET', '/api/tasks/abc')).status, 400); ok('bad id gives 400');
  assert.strictEqual((await call('DELETE', `/api/tasks/${id}`)).status, 204); ok('DELETE (204)');
  assert.strictEqual((await call('GET', `/api/tasks/${id}`)).status, 404); ok('deleted task is gone');
  assert.strictEqual((await call('GET', '/api/admin/users')).status, 403); ok('non-admin blocked from admin route (403)');
  await call('POST', '/api/auth/register', { name: 'Admin', email: 'admin@example.com', password: 'Str0ng!Pass' }, 'adm');
  assert.strictEqual((await call('GET', '/api/admin/users', null, 'adm')).status, 200); ok('admin can list users');

  console.log('Tasks 7-8: errors, external API, middleware, jobs');
  r = await call('POST', '/api/tasks', null); assert.strictEqual(r.status, 422); ok('missing body handled');
  const bad = await fetch(base + '/api/tasks', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: jar.a }, body: '{oops' });
  assert.strictEqual(bad.status, 400); ok('malformed JSON gives clean 400');
  assert.strictEqual((await call('GET', '/api/nope')).status, 404); ok('unknown API route gives JSON 404');
  assert.strictEqual((await call('GET', '/api/external/weather?city=x')).status, 400); ok('weather input validated');
  assert.ok((await call('GET', '/')).headers.get('x-request-id')); ok('custom middleware adds X-Request-Id');
  assert.ok((await call('GET', '/')).headers.get('x-response-time')); ok('custom middleware adds X-Response-Time');
  await new Promise((r2) => setTimeout(r2, 900));
  r = await call('GET', '/api/jobs'); assert.ok(r.json.data.some((j) => j.type === 'welcome-email' && j.status === 'completed')); ok('background job completed');
  let limited = 0; for (let i = 0; i < 25; i++) if ((await call('POST', '/api/auth/login', { email: 'x@x.com', password: 'x' }, 'rl')).status === 429) limited++;
  assert.ok(limited > 0); ok('login rate limiter returns 429');

  server.close();
  console.log(`\nAll ${passed} checks passed.`);
  process.exit(0);
}
main().catch((e) => { console.error('\nFAILED:', e.message); process.exit(1); });
