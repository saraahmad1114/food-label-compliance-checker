'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { extractLabelText, validateImage } = require('../src/extract');
const { checkLabel } = require('../src/checker');
const { reportMarkdown, reportHtml } = require('../src/report');
const { createRateLimiter } = require('../src/rateLimit');
const { SAMPLES } = require('../src/samples');

const PNG_1PX = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=';

test('image validation: type, magic bytes, size limit', () => {
  assert.ok(validateImage({ mimeType: 'image/png', imageBase64: PNG_1PX }).ok);
  assert.match(validateImage({ mimeType: 'image/gif', imageBase64: PNG_1PX }).error, /JPG, PNG, or WebP/);
  assert.match(validateImage({ mimeType: 'image/jpeg', imageBase64: PNG_1PX }).error, /do not match/);
  const big = Buffer.alloc(6 * 1024 * 1024, 0x89).toString('base64');
  assert.match(validateImage({ mimeType: 'image/png', imageBase64: big }).error, /too large/);
});

test('no GEMINI_API_KEY: clearly labeled DEMO/STUB, no fake OCR text', async () => {
  const r = await extractLabelText({ mimeType: 'image/png', imageBase64: PNG_1PX }, {});
  assert.equal(r.mode, 'demo-stub');
  assert.equal(r.text, '');
  assert.match(r.notice, /DEMO\/STUB/);
  assert.match(r.notice, /no OCR was performed/i);
  assert.ok(r.samples.length >= 3);
});

test('with key: Gemini REST called server-side, key in header only', async () => {
  let seen;
  const fakeFetch = async (url, opts) => {
    seen = { url, opts };
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: 'Honey Oat Granola\nNet Wt 12 oz (340 g)' }] } }] }) };
  };
  const r = await extractLabelText({ mimeType: 'image/png', imageBase64: PNG_1PX },
    { GEMINI_API_KEY: 'test-key-not-real' }, fakeFetch);
  assert.equal(r.mode, 'gemini');
  assert.match(r.text, /Granola/);
  assert.equal(seen.opts.headers['x-goog-api-key'], 'test-key-not-real');
  assert.ok(!seen.url.includes('test-key-not-real'), 'key must not be in URL');
  assert.ok(!JSON.stringify(r).includes('test-key-not-real'), 'key must not reach client');
});

test('report downloads: markdown + html carry findings, citations, not-legal-advice', () => {
  const result = checkLabel(SAMPLES[1].text, { productType: 'packaged-food', smallBusinessLowVolume: 'no' });
  const md = reportMarkdown(result, SAMPLES[1].text);
  assert.match(md, /Not legal advice/);
  assert.match(md, /21 CFR 101\.9/);
  assert.match(md, /ecfr\.gov/);
  assert.match(md, /MISSING/);
  const html = reportHtml(result, '<script>alert(1)</script>');
  assert.match(html, /Not legal advice/);
  assert.ok(!html.includes('<script>alert(1)</script>'), 'label text must be escaped');
});

test('rate limiter allows up to limit then blocks within window', () => {
  const allow = createRateLimiter({ limit: 3, windowMs: 60000 });
  assert.ok(allow('ip', 0) && allow('ip', 1) && allow('ip', 2));
  assert.equal(allow('ip', 3), false);
  assert.ok(allow('other-ip', 3));
  assert.ok(allow('ip', 60001)); // new window
});
