'use strict';
/** In-memory fixed-window rate limiter (per process; resets on restart — labeled as such). */
function createRateLimiter({ limit, windowMs }) {
  const hits = new Map();
  return function allow(key, now = Date.now()) {
    const rec = hits.get(key);
    if (!rec || now - rec.start >= windowMs) { hits.set(key, { start: now, count: 1 }); return true; }
    if (rec.count >= limit) return false;
    rec.count++; return true;
  };
}
module.exports = { createRateLimiter };
