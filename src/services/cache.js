// Task 8 - server-side caching: tiny TTL cache (swap for Redis in a multi-server setup).
const store = new Map();
const stats = { hits: 0, misses: 0 };

function get(key) {
  const entry = store.get(key);
  if (!entry) { stats.misses++; return undefined; }
  if (entry.expires < Date.now()) { store.delete(key); stats.misses++; return undefined; }
  stats.hits++;
  return entry.value;
}
function set(key, value, ttlMs = 60_000) {
  store.set(key, { value, expires: Date.now() + ttlMs });
  return value;
}
const del = (key) => store.delete(key);
function delPrefix(prefix) {
  for (const key of store.keys()) if (key.startsWith(prefix)) store.delete(key);
}
function sweep() {
  const now = Date.now();
  let removed = 0;
  for (const [key, entry] of store) if (entry.expires < now) { store.delete(key); removed++; }
  return removed;
}
const info = () => ({ size: store.size, ...stats });

module.exports = { get, set, del, delPrefix, sweep, info };
