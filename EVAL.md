# Eval results — food label compliance checker

Measured by `node eval/run-eval.js` on 2026-12-26 against
`fixtures/labels.json`: **20 synthetic labels** with elements deliberately
removed (ground truth in each fixture's `removed` list). Checker runs on label **text**
(user-corrected); photo extraction quality is not measured here.

## Headline numbers

| Metric | Result | PRD target |
|---|---|---|
| Deliberately removed elements detected as "missing" | **19/19 (100.0%)** | 90% |
| Citation coverage (findings with section + https link) | **120/120 (100.0%)** | every finding |
| False "missing" on elements not removed | 0/101 (0.0%) | — (tracked) |
| Checker latency per label (local, in-process) | avg 0.06 ms, p95 0.11 ms | — |
| Cost per check | $0 local (deterministic rules; Gemini extraction only if a key is configured) | $0 budget |

## Detection by element

| Element | Removed | Detected missing |
|---|---|---|
| identity | 3 | 3/3 |
| netQuantity | 3 | 3/3 |
| ingredients | 3 | 3/3 |
| allergens | 5 | 5/5 |
| nutrition | 3 | 3/3 |
| business | 2 | 2/2 |

## Per-label detail

| ID | Label | Removed (ground truth) | Findings |
|---|---|---|---|
| label-01 | Complete granola | — (complete) | identity:found netQuantity:found ingredients:found allergens:found nutrition:found business:found |
| label-02 | Complete peanut sauce | — (complete) | identity:found netQuantity:found ingredients:found allergens:found nutrition:found business:found |
| label-03 | Complete cheese crackers | — (complete) | identity:found netQuantity:found ingredients:found allergens:found nutrition:found business:found |
| label-04 | Identity removed: trail mix | identity | identity:missing netQuantity:found ingredients:found allergens:found nutrition:found business:found |
| label-05 | Identity removed: jam | identity | identity:missing netQuantity:found ingredients:found allergens:unsure nutrition:found business:found |
| label-06 | Net quantity removed: soup | netQuantity | identity:found netQuantity:missing ingredients:found allergens:found nutrition:found business:found |
| label-07 | Net quantity removed: oat bars | netQuantity | identity:found netQuantity:missing ingredients:found allergens:unsure nutrition:found business:found |
| label-08 | Ingredients removed: cookies | ingredients | identity:found netQuantity:found ingredients:missing allergens:found nutrition:found business:found |
| label-09 | Ingredients removed: marinara | ingredients | identity:found netQuantity:found ingredients:missing allergens:found nutrition:found business:found |
| label-10 | Ingredients removed: pancake mix | ingredients | identity:found netQuantity:found ingredients:missing allergens:found nutrition:found business:found |
| label-11 | Allergen declaration removed: protein bar (whey) | allergens | identity:found netQuantity:found ingredients:found allergens:missing nutrition:found business:found |
| label-12 | Allergen declaration removed: hummus (tahini/sesame) | allergens | identity:found netQuantity:found ingredients:found allergens:missing nutrition:found business:found |
| label-13 | Allergen declaration removed: cake mix (albumin, casein) | allergens | identity:found netQuantity:found ingredients:found allergens:missing nutrition:found business:found |
| label-14 | Allergen declaration removed: curry paste (fish sauce) | allergens | identity:found netQuantity:found ingredients:found allergens:missing nutrition:found business:found |
| label-15 | Nutrition removed: salsa | nutrition | identity:found netQuantity:found ingredients:found allergens:unsure nutrition:missing business:found |
| label-16 | Nutrition removed: pickles | nutrition | identity:found netQuantity:found ingredients:found allergens:unsure nutrition:missing business:found |
| label-17 | Business removed: apple butter | business | identity:found netQuantity:found ingredients:found allergens:unsure nutrition:found business:missing |
| label-18 | Business removed: roasted almonds | business | identity:found netQuantity:found ingredients:found allergens:found nutrition:found business:missing |
| label-19 | Identity + net quantity removed: spice blend | identity, netQuantity | identity:missing netQuantity:missing ingredients:found allergens:found nutrition:found business:found |
| label-20 | Allergen + nutrition removed: smoothie mix (whey) | allergens, nutrition | identity:found netQuantity:found ingredients:found allergens:missing nutrition:missing business:found |

## Honest limits of this eval

- Synthetic, clean, typed label text — real photos add extraction errors (mitigated by
  user correction + retake prompts, not measured here).
- "Unsure" is deliberate for ambiguous cases (e.g. no allergen detected, plain allergen
  name without a Contains statement); it is not counted as detection above.
- Presence only: accuracy of values, type size, placement, claims, and formatting are
  out of scope, as are meat/poultry, supplements, and non-US rules.
