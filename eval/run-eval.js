'use strict';
/**
 * Eval over fixtures/labels.json (20 synthetic labels, elements deliberately removed).
 * Detection = removed element reported "missing".
 * Also: false "missing" on elements NOT removed, citation coverage, latency.
 * Writes EVAL.md with the measured numbers. Run: npm run eval
 */
const fs = require('node:fs');
const path = require('node:path');
const { checkLabel } = require('../src/checker');

const { fixtures } = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'labels.json'), 'utf8'));
let removedTotal = 0, removedDetected = 0, falseMissing = 0, notRemovedTotal = 0;
let findingsTotal = 0, citedTotal = 0;
const perElement = {}, rows = [], latencies = [];

for (const f of fixtures) checkLabel(f.text, f.answers); // warmup (JIT) before timing
for (const f of fixtures) {
  const t0 = process.hrtime.bigint();
  const result = checkLabel(f.text, f.answers);
  latencies.push(Number(process.hrtime.bigint() - t0) / 1e6);
  const byElement = Object.fromEntries(result.findings.map((x) => [x.element, x]));
  for (const finding of result.findings) {
    findingsTotal++;
    if (finding.citation?.section && /^https:\/\//.test(finding.citation.url || '')) citedTotal++;
  }
  for (const el of Object.keys(byElement)) {
    perElement[el] ||= { removed: 0, detected: 0 };
    if (f.removed.includes(el)) {
      removedTotal++; perElement[el].removed++;
      if (byElement[el].status === 'missing') { removedDetected++; perElement[el].detected++; }
    } else {
      notRemovedTotal++;
      if (byElement[el].status === 'missing') falseMissing++;
    }
  }
  rows.push(`| ${f.id} | ${f.name} | ${f.removed.join(', ') || '— (complete)'} | ` +
    result.findings.map((x) => `${x.element}:${x.status}`).join(' ') + ' |');
}
latencies.sort((a, b) => a - b);
const avg = latencies.reduce((a, b) => a + b, 0) / latencies.length;
const p95 = latencies[Math.min(latencies.length - 1, Math.floor(0.95 * latencies.length))];
const pct = (a, b) => (b ? (100 * a / b).toFixed(1) + '%' : 'n/a');

const md = `# Eval results — food label compliance checker

Measured by \`node eval/run-eval.js\` on ${new Date().toISOString().slice(0, 10)} against
\`fixtures/labels.json\`: **${fixtures.length} synthetic labels** with elements deliberately
removed (ground truth in each fixture's \`removed\` list). Checker runs on label **text**
(user-corrected); photo extraction quality is not measured here.

## Headline numbers

| Metric | Result | PRD target |
|---|---|---|
| Deliberately removed elements detected as "missing" | **${removedDetected}/${removedTotal} (${pct(removedDetected, removedTotal)})** | 90% |
| Citation coverage (findings with section + https link) | **${citedTotal}/${findingsTotal} (${pct(citedTotal, findingsTotal)})** | every finding |
| False "missing" on elements not removed | ${falseMissing}/${notRemovedTotal} (${pct(falseMissing, notRemovedTotal)}) | — (tracked) |
| Checker latency per label (local, in-process) | avg ${avg.toFixed(2)} ms, p95 ${p95.toFixed(2)} ms | — |
| Cost per check | $0 local (deterministic rules; Gemini extraction only if a key is configured) | $0 budget |

## Detection by element

| Element | Removed | Detected missing |
|---|---|---|
${Object.entries(perElement).map(([el, v]) => `| ${el} | ${v.removed} | ${v.detected}/${v.removed} |`).join('\n')}

## Per-label detail

| ID | Label | Removed (ground truth) | Findings |
|---|---|---|---|
${rows.join('\n')}

## Honest limits of this eval

- Synthetic, clean, typed label text — real photos add extraction errors (mitigated by
  user correction + retake prompts, not measured here).
- "Unsure" is deliberate for ambiguous cases (e.g. no allergen detected, plain allergen
  name without a Contains statement); it is not counted as detection above.
- Presence only: accuracy of values, type size, placement, claims, and formatting are
  out of scope, as are meat/poultry, supplements, and non-US rules.
`;
fs.writeFileSync(path.join(__dirname, '..', 'EVAL.md'), md);
console.log(md.split('## Per-label')[0]);
if (removedDetected / removedTotal < 0.9) { console.error('Below 90% PRD target'); process.exitCode = 1; }
