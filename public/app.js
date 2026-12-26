'use strict';
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let photoData = null; // {mimeType, imageBase64}

function answers() {
  return {
    productType: document.querySelector('input[name=productType]:checked').value,
    smallBusinessLowVolume: document.querySelector('input[name=exemption]:checked').value,
  };
}
function showError(msg) { $('error').textContent = msg || ''; }

fetch('/api/health').then((r) => r.json()).then((h) => {
  $('mode').textContent = `Extraction: ${h.extractionMode}. Storage: ${h.storage}.`;
}).catch(() => { $('mode').textContent = 'Could not reach server health endpoint.'; });

fetch('/api/samples').then((r) => r.json()).then(({ samples }) => {
  for (const s of samples) {
    const o = document.createElement('option');
    o.value = s.id; o.textContent = s.title; o.dataset.text = s.text;
    $('sample').appendChild(o);
  }
}).catch(() => {});
$('sample').addEventListener('change', (e) => {
  const opt = e.target.selectedOptions[0];
  if (opt && opt.dataset.text) {
    $('labelText').value = opt.dataset.text;
    $('extractNotice').textContent = 'DEMO sample loaded (synthetic label). Edit it freely, then check.';
  }
});

$('photo').addEventListener('change', (e) => {
  showError(''); photoData = null; $('extract').disabled = true;
  const file = e.target.files[0];
  if (!file) return;
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    showError('Only JPG, PNG, or WebP photos are accepted.'); return;
  }
  if (file.size > 5 * 1024 * 1024) {
    showError('Photo is over 5 MB. Retake or resize it smaller.'); return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    $('preview').src = reader.result; $('preview').hidden = false;
    photoData = { mimeType: file.type, imageBase64: String(reader.result).split(',')[1] };
    $('extract').disabled = false;
  };
  reader.readAsDataURL(file);
});

$('extract').addEventListener('click', async () => {
  if (!photoData) return;
  showError(''); $('extractNotice').textContent = 'Extracting…';
  try {
    const r = await fetch('/api/extract', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(photoData),
    });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || 'Extraction failed.');
    $('extractNotice').textContent = data.notice;
    if (data.text) $('labelText').value = data.text;
  } catch (err) { showError(err.message); $('extractNotice').textContent = ''; }
});

$('check').addEventListener('click', async () => {
  showError('');
  try {
    const r = await fetch('/api/check', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: $('labelText').value, answers: answers() }),
    });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || 'Check failed.');
    $('results').hidden = false;
    $('summary').textContent =
      `${data.summary.found} found · ${data.summary.missing} missing · ${data.summary.unsure} unsure (human review)`;
    $('warnings').innerHTML = data.warnings.map((w) => `<p class="warning">${esc(w)}</p>`).join('');
    $('findings').innerHTML = data.findings.map((f) => `
      <article class="finding ${esc(f.status)}">
        <h3>${esc(f.label)} <span class="badge ${esc(f.status)}">${esc(f.status)}</span></h3>
        ${f.evidence ? `<p><b>Evidence:</b> “${esc(f.evidence)}”</p>` : ''}
        <p>${esc(f.explanation)}</p>
        <p><b>Action:</b> ${esc(f.action)}</p>
        <p><b>Rule:</b> <a href="${esc(f.citation.url)}" target="_blank" rel="noopener">${esc(f.citation.section)} — ${esc(f.citation.title)}</a>
        ${f.citation.also ? `; see also <a href="${esc(f.citation.also.url)}" target="_blank" rel="noopener">${esc(f.citation.also.section)}</a>` : ''}</p>
      </article>`).join('');
    $('results').scrollIntoView({ behavior: 'smooth' });
  } catch (err) { showError(err.message); }
});

async function download(format) {
  showError('');
  try {
    const r = await fetch('/api/report', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: $('labelText').value, answers: answers(), format }),
    });
    if (!r.ok) throw new Error((await r.json()).error || 'Report failed.');
    const blob = await r.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `label-check-report.${format === 'html' ? 'html' : 'md'}`;
    a.click(); URL.revokeObjectURL(a.href);
  } catch (err) { showError(err.message); }
}
$('downloadMd').addEventListener('click', () => download('md'));
$('downloadHtml').addEventListener('click', () => download('html'));
