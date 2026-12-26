'use strict';
/**
 * Zero-dependency Node 24 server (built-in http only) — $0 substitute for
 * Next.js for this MVP; see README for the Vercel-ready mapping (api/index.js).
 * Storage: IN-MEMORY by default (labeled in /api/health and the UI); history is
 * lost on restart. supabase/schema.sql is provided but NOT wired up by default.
 * API keys stay server-side (env only, never sent to the browser).
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { checkLabel } = require('./checker');
const { extractLabelText } = require('./extract');
const { reportMarkdown, reportHtml } = require('./report');
const { SAMPLES } = require('./samples');
const { createRateLimiter } = require('./rateLimit');

const PUBLIC = path.join(__dirname, '..', 'public');
const MAX_BODY = 8 * 1024 * 1024; // base64 image (5 MB decoded) + JSON overhead
const history = []; // in-memory demo store, capped
const limiters = {
  check: createRateLimiter({ limit: 30, windowMs: 60_000 }),
  extract: createRateLimiter({ limit: 10, windowMs: 60_000 }),
  report: createRateLimiter({ limit: 30, windowMs: 60_000 }),
};

function send(res, status, body, type = 'application/json; charset=utf-8', extra = {}) {
  const data = type.startsWith('application/json') ? JSON.stringify(body) : body;
  res.writeHead(status, {
    'content-type': type, 'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer', ...extra,
  });
  res.end(data);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > MAX_BODY) { reject(Object.assign(new Error('Request body too large.'), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}
async function readJson(req) {
  const raw = await readBody(req);
  try { return raw ? JSON.parse(raw) : {}; }
  catch { throw Object.assign(new Error('Request body must be valid JSON.'), { status: 400 }); }
}
const clientKey = (req) => req.socket.remoteAddress || 'unknown';

async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html'))
      return send(res, 200, fs.readFileSync(path.join(PUBLIC, 'index.html'), 'utf8'), 'text/html; charset=utf-8');
    if (req.method === 'GET' && url.pathname === '/app.js')
      return send(res, 200, fs.readFileSync(path.join(PUBLIC, 'app.js'), 'utf8'), 'text/javascript; charset=utf-8');
    if (req.method === 'GET' && url.pathname === '/styles.css')
      return send(res, 200, fs.readFileSync(path.join(PUBLIC, 'styles.css'), 'utf8'), 'text/css; charset=utf-8');

    if (req.method === 'GET' && url.pathname === '/api/health')
      return send(res, 200, {
        ok: true,
        extractionMode: process.env.GEMINI_API_KEY ? 'gemini (server-side key configured)' : 'DEMO/STUB (no GEMINI_API_KEY; manual entry + synthetic samples)',
        storage: 'in-memory default (history lost on restart; Supabase schema provided, not wired)',
        rateLimits: 'check/report 30/min/IP, extract 10/min/IP (in-memory, per process)',
      });

    if (req.method === 'GET' && url.pathname === '/api/samples')
      return send(res, 200, { samples: SAMPLES });

    if (req.method === 'GET' && url.pathname === '/api/history')
      return send(res, 200, { storage: 'in-memory (demo; lost on restart)', checks: history.slice(-20).reverse() });

    if (req.method === 'POST' && url.pathname === '/api/extract') {
      if (!limiters.extract(clientKey(req))) return send(res, 429, { error: 'Rate limit: too many extraction requests. Wait a minute and retry.' });
      const body = await readJson(req);
      const result = await extractLabelText({ mimeType: body.mimeType, imageBase64: body.imageBase64 });
      return send(res, 200, result);
    }

    if (req.method === 'POST' && url.pathname === '/api/check') {
      if (!limiters.check(clientKey(req))) return send(res, 429, { error: 'Rate limit: too many checks. Wait a minute and retry.' });
      const body = await readJson(req);
      const text = String(body.text || '');
      if (text.length > 20000) return send(res, 400, { error: 'Label text too long (20,000 character limit).' });
      const result = checkLabel(text, body.answers || {});
      const id = crypto.randomUUID();
      history.push({ id, checkedAt: result.checkedAt, summary: result.summary, answers: result.answers });
      if (history.length > 100) history.shift();
      return send(res, 200, { id, ...result });
    }

    if (req.method === 'POST' && url.pathname === '/api/report') {
      if (!limiters.report(clientKey(req))) return send(res, 429, { error: 'Rate limit: too many report requests. Wait a minute and retry.' });
      const body = await readJson(req);
      const text = String(body.text || '');
      if (text.length > 20000) return send(res, 400, { error: 'Label text too long (20,000 character limit).' });
      const result = checkLabel(text, body.answers || {});
      const html = body.format === 'html';
      return send(res, 200, html ? reportHtml(result, text) : reportMarkdown(result, text),
        html ? 'text/html; charset=utf-8' : 'text/markdown; charset=utf-8',
        { 'content-disposition': `attachment; filename="label-check-report.${html ? 'html' : 'md'}"` });
    }

    return send(res, 404, { error: 'Not found.' });
  } catch (err) {
    return send(res, err.status || 502, { error: err.message || 'Unexpected error.' });
  }
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  http.createServer(handler).listen(port, () =>
    console.log(`Food label compliance checker on http://localhost:${port} ` +
      `(extraction: ${process.env.GEMINI_API_KEY ? 'Gemini vision' : 'DEMO/STUB manual entry'}, storage: in-memory)`));
}
module.exports = { handler };
