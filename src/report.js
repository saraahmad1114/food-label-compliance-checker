'use strict';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function citationMd(c) {
  let s = `[${c.section} — ${c.title}](${c.url})`;
  if (c.also) s += `; see also [${c.also.section}](${c.also.url})`;
  return s;
}

function reportMarkdown(result, labelText) {
  const L = [];
  L.push('# Food label compliance check — report', '');
  L.push(`Checked: ${result.checkedAt}`);
  L.push(`Answers: product type = ${result.answers.productType}; small-business/low-volume exemption = ${result.answers.smallBusinessLowVolume}`);
  L.push(`Summary: ${result.summary.found} found, ${result.summary.missing} missing, ${result.summary.unsure} unsure (human review)`, '');
  if (result.warnings.length) { L.push('## Warnings'); for (const w of result.warnings) L.push(`- ${w}`); L.push(''); }
  L.push('## Findings');
  for (const f of result.findings) {
    L.push('', `### ${f.label} — ${f.status.toUpperCase()}`);
    if (f.evidence) L.push(`- Evidence: "${f.evidence}"`);
    L.push(`- ${f.explanation}`);
    L.push(`- Action: ${f.action}`);
    L.push(`- Rule: ${citationMd(f.citation)}`);
  }
  L.push('', '## Label text checked', '', '```', String(labelText || ''), '```', '');
  L.push('---', '', `**${result.disclaimer}**`, '');
  return L.join('\n');
}

function reportHtml(result, labelText) {
  const rows = result.findings.map((f) => `
    <section class="f ${f.status}"><h3>${esc(f.label)} — ${esc(f.status.toUpperCase())}</h3>
    ${f.evidence ? `<p><b>Evidence:</b> “${esc(f.evidence)}”</p>` : ''}
    <p>${esc(f.explanation)}</p><p><b>Action:</b> ${esc(f.action)}</p>
    <p><b>Rule:</b> <a href="${esc(f.citation.url)}">${esc(f.citation.section)} — ${esc(f.citation.title)}</a>
    ${f.citation.also ? `; see also <a href="${esc(f.citation.also.url)}">${esc(f.citation.also.section)}</a>` : ''}</p></section>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Food label compliance check — report</title>
<style>body{font-family:system-ui,sans-serif;max-width:760px;margin:24px auto;padding:0 16px;line-height:1.5}
.f{border:1px solid #ccc;border-left:6px solid #999;border-radius:8px;padding:12px 16px;margin:12px 0}
.f.found{border-left-color:#1a7f37}.f.missing{border-left-color:#c0392b}.f.unsure{border-left-color:#d4a017}
pre{white-space:pre-wrap;background:#f4f4f4;padding:12px;border-radius:8px}.warn{background:#fff4d6;padding:10px;border-radius:8px}</style></head>
<body><h1>Food label compliance check — report</h1>
<p>Checked: ${esc(result.checkedAt)}<br>Product type: ${esc(result.answers.productType)} ·
Small-business/low-volume exemption: ${esc(result.answers.smallBusinessLowVolume)}<br>
Summary: ${result.summary.found} found, ${result.summary.missing} missing, ${result.summary.unsure} unsure (human review)</p>
${result.warnings.length ? `<div class="warn"><b>Warnings</b><ul>${result.warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>` : ''}
<h2>Findings</h2>${rows}
<h2>Label text checked</h2><pre>${esc(labelText)}</pre>
<hr><p><b>${esc(result.disclaimer)}</b></p></body></html>`;
}

module.exports = { reportMarkdown, reportHtml };
