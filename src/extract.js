'use strict';
/**
 * Label-photo text extraction.
 * - If GEMINI_API_KEY is set (server-side env only), call Gemini vision REST.
 * - Otherwise return an explicitly labeled DEMO/STUB: NO OCR is performed;
 *   the user picks a synthetic sample or types/pastes text manually.
 * The key is never sent to the browser.
 */
const { SAMPLES } = require('./samples');

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB decoded
const ALLOWED = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

function validateImage({ mimeType, imageBase64 } = {}) {
  if (!ALLOWED[mimeType]) return { error: 'Only JPG, PNG, or WebP label photos are accepted.' };
  if (typeof imageBase64 !== 'string' || !imageBase64) return { error: 'No image data received.' };
  const approxBytes = Math.floor(imageBase64.length * 3 / 4);
  if (approxBytes > MAX_IMAGE_BYTES) return { error: `Image too large (limit ${MAX_IMAGE_BYTES / 1024 / 1024} MB). Retake at a smaller size.` };
  let buf;
  try { buf = Buffer.from(imageBase64, 'base64'); } catch { return { error: 'Image data is not valid base64.' }; }
  if (buf.length > MAX_IMAGE_BYTES) return { error: 'Image too large.' };
  const magicOk =
    (mimeType === 'image/jpeg' && buf[0] === 0xff && buf[1] === 0xd8) ||
    (mimeType === 'image/png' && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) ||
    (mimeType === 'image/webp' && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP');
  if (!magicOk) return { error: 'File contents do not match the declared image type (JPG/PNG/WebP).' };
  return { ok: true, bytes: buf.length };
}

const PROMPT = [
  'Transcribe ALL text visible on this packaged-food label, exactly as printed,',
  'preserving line breaks and panel order (product name, net quantity, ingredients,',
  'Contains statement, Nutrition Facts, manufacturer/distributor name and address).',
  'Do not invent, correct, or complete any text. Mark unreadable parts as [illegible].',
  'Output only the transcription, no commentary.',
].join(' ');

async function extractWithGemini({ mimeType, imageBase64 }, env = process.env, fetchFn = fetch) {
  const model = env.GEMINI_MODEL || 'gemini-2.0-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  try {
    const res = await fetchFn(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: JSON.stringify({
        contents: [{ parts: [{ text: PROMPT }, { inline_data: { mime_type: mimeType, data: imageBase64 } }] }],
        generationConfig: { temperature: 0 },
      }),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`Gemini vision request failed (HTTP ${res.status}). Type the label text manually instead.`);
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim() || '';
    if (!text) throw new Error('Gemini returned no text. Retake the photo (flat, in focus, all panels) or type the text manually.');
    return { mode: 'gemini', model, text, notice: 'Extracted with Gemini vision (server-side). Correct the text below before checking — extraction can misread.' };
  } finally { clearTimeout(timer); }
}

async function extractLabelText(input, env = process.env, fetchFn = fetch) {
  const v = validateImage(input);
  if (v.error) { const e = new Error(v.error); e.status = 400; throw e; }
  if (env.GEMINI_API_KEY) return extractWithGemini(input, env, fetchFn);
  return {
    mode: 'demo-stub',
    text: '',
    notice: 'DEMO/STUB — no OCR was performed (no GEMINI_API_KEY on the server). ' +
      'Your photo was validated and previewed only. Pick a synthetic sample below or type/paste the label text manually, then correct it before checking.',
    samples: SAMPLES.map(({ id, title }) => ({ id, title })),
  };
}

module.exports = { extractLabelText, validateImage, MAX_IMAGE_BYTES, ALLOWED };
