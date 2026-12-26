# Food Label Compliance Checker (PRD 3)

For a small US packaged-food maker checking a draft label: upload a photo (or type the
text), correct the extraction, answer exemption questions first, and get
**found / missing / unsure** findings for the required label elements — every finding
citing the exact rule section with a link. Downloadable report included.

> **Not legal advice.** This is an educational presence check on text you provide. It
> does not determine legal compliance. Verify against current 21 CFR Part 101, FDA's
> Food Labeling Guide and allergen guidance, and a qualified reviewer before selling.

All demo data is synthetic (made-up brands/businesses). $0 budget: no paid services.

## Quick start

```sh
npm start          # http://localhost:3000  (Node 24, zero dependencies)
npm test           # node --test — 13 tests
npm run eval       # 20 synthetic labels -> EVAL.md
```

Optional real photo extraction: set `GEMINI_API_KEY` in the server environment
(see `.env.example`). Without it, extraction is a clearly labeled **DEMO/STUB** —
no OCR is performed; you pick a synthetic sample or type/paste the label text.

## How it works

```mermaid
flowchart TD
    A[1. Exemption + scope questions<br/>small-business/low-volume? supplement? meat?] --> B[2. Upload label photo<br/>JPG/PNG/WebP, 5 MB, preview]
    B --> C{GEMINI_API_KEY set<br/>on server?}
    C -- yes --> D[Gemini vision REST<br/>server-side only, key never in browser]
    C -- no --> E[DEMO/STUB: no OCR<br/>synthetic samples + manual entry]
    D --> F[3. User corrects extracted text]
    E --> F
    F --> G[Deterministic checker<br/>src/checker.js + src/rules.js]
    G --> H[Findings: found / missing / unsure<br/>each with 21 CFR / U.S.C. citation + link]
    H --> I[Downloadable report .md / .html<br/>with not-legal-advice notice]
    G -.-> J[(In-memory history<br/>default, labeled, lost on restart)]
    G -.-> K[(Supabase + pgvector<br/>schema provided, not wired)]
```

## What is checked (presence only)

| Element | Rule cited |
|---|---|
| Product name / statement of identity | [21 CFR 101.3](https://www.ecfr.gov/current/title-21/section-101.3) |
| Net quantity declaration | [21 CFR 101.7](https://www.ecfr.gov/current/title-21/section-101.7) |
| Ingredients list | [21 CFR 101.4](https://www.ecfr.gov/current/title-21/section-101.4) |
| Major allergen declaration — 9 allergens (milk, egg, fish, crustacean shellfish, tree nuts, peanut, wheat, soybeans, **sesame** since the FASTER Act, 2023) | [21 U.S.C. 343(w)](https://www.law.cornell.edu/uscode/text/21/343) (FALCPA as amended), with 101.4 for ingredient-list placement |
| Nutrition Facts | [21 CFR 101.9](https://www.ecfr.gov/current/title-21/section-101.9) (exemptions: 101.9(j) / [101.100](https://www.ecfr.gov/current/title-21/section-101.100)) |
| Business name + place (manufacturer/packer/distributor) | [21 CFR 101.5](https://www.ecfr.gov/current/title-21/section-101.5) |

**Unsure = human review.** Ambiguous cases are never forced into found/missing:
vague identity ("Premium"), net-wt wording without an amount, a quantity with no
"Net Wt" wording, a plain allergen name with no Contains statement, no allergen
detected (recipe not visible to the checker), ambiguous ingredients ("natural
flavors", unspecified "flour"), heading-only Nutrition Facts, business name without
place (or vice versa), and a missing Nutrition panel when an exemption may apply.

## Measured results (real numbers, `npm run eval`)

From [EVAL.md](EVAL.md) — 20 synthetic labels, 19 elements deliberately removed:

| Metric | Result | PRD target |
|---|---|---|
| Removed elements detected as "missing" | **19/19 (100%)** | 90% |
| Citation coverage | **120/120 findings (100%)** | every finding |
| False "missing" on elements not removed | 0/101 | tracked |
| Checker latency (local, in-process, warmed) | avg 0.06 ms, p95 0.11 ms per label | — |
| Cost per check | **$0** (deterministic rules; Gemini extraction only if a key is configured, on its free tier — confirm current limits) | $0 |
| Tests | 13/13 pass (`node --test`) | — |

Honest caveat: eval text is clean and typed. Real-photo extraction errors are
mitigated by user correction + retake prompts but are **not** measured here.

## Stack: $0 substitute, Vercel-ready

The PRD names Next.js + Supabase + Vercel + Gemini. This MVP deliberately uses
**zero-dependency Node 24** (built-in `http`, `node:test`) + vanilla phone-friendly
HTML/CSS/JS instead of Next.js: $0, nothing to install, and the checker logic is
framework-free (`src/checker.js`) so it ports into Next.js API routes unchanged.
`api/index.js` + `vercel.json` make the same handler deployable to Vercel as a
serverless function today. Storage is a **labeled in-memory default** (history lost
on restart); `supabase/schema.sql` provides the Supabase + pgvector schema
(`label_rules` with `vector(768)` for rule retrieval, `label_checks`,
`label_findings`, RLS enabled) for the production path — it is **not wired up** yet,
and citations currently come from the curated table in `src/rules.js`, not retrieval.

Security/robustness: API keys server-side only (env, sent as a header, never in a
URL or to the browser); rate limits on every public POST endpoint (check/report
30/min/IP, extract 10/min/IP, in-memory per process); image type + magic-byte +
5 MB validation; 20k-char text cap; report HTML escapes label text.

## Built vs not yet (against PRD L1–L6)

| ID | Requirement | Status |
|---|---|---|
| L1 | Upload a photo (common formats) | **Built** — JPG/PNG/WebP, 5 MB limit, preview, magic-byte check |
| L2 | Extract text; user can correct before checking | **Built with caveat** — Gemini vision REST when `GEMINI_API_KEY` is set (untested live without a key); otherwise labeled DEMO/STUB manual entry + samples. Correction textarea always shown |
| L3 | Check required elements | **Built** — identity, net quantity, ingredients, allergens (9), Nutrition Facts, business name + place; exemption/scope questions asked first |
| L4 | Cite the rule for every finding, link to exact section | **Built** — 120/120 findings cited in eval |
| L5 | Separate found / missing / unsure; unsure asks for human review | **Built** |
| L6 | Downloadable report with "not legal advice" notice | **Built** — Markdown + HTML downloads |

**Not yet:** live Gemini extraction verification (needs a key); Supabase/pgvector
wiring and rule retrieval (schema only); Next.js port; deployment; demo video
(record once deployed — shared README requirement); auth/owner dashboard (not in
PRD 3); multi-panel photo stitching; accuracy/format/type-size checks (out of scope).

## Known limits

- **Exemptions:** small-business/low-volume nutrition exemptions (101.9(j)/101.100)
  and other exemptions can make "missing" lawful — the app asks first and downgrades
  to *unsure*, but eligibility is never verified. Nutrient/health claims can void
  exemptions.
- **Out of scope:** meat/poultry (USDA FSIS), dietary supplements (Supplement Facts,
  101.36), health/nutrient-content claims, type-size/placement/format measurement,
  rules outside the US, cross-contact ("may contain") assessment, ingredient order
  by predominance, nutrient value accuracy.
- **Photo quality:** poor photos need a retake — the app prompts when text is tiny
  or marked `[illegible]`; always correct extracted text before checking.
- Allergen detection is a synonym list over the provided text; it cannot see the
  recipe, supplier specs, or highly-refined-oil exemptions. Check current FDA
  allergen guidance.

## Deploy (free tiers — confirm current limits first)

1. **Vercel:** import this repo/folder, no build command needed (`vercel.json`
   rewrites to `api/index.js`). Set `GEMINI_API_KEY` in project env vars if wanted.
2. **Or any Node 24 host / locally:** `PORT=3000 npm start`.
3. **Supabase (optional, later):** create a project, run `supabase/schema.sql`,
   then wire `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` (server-side only) in
   place of the in-memory history.

Note: in-memory rate limits/history are per-process and reset on serverless cold
starts — fine for a demo, not for production abuse protection.

## What Sara must provide

- A **Gemini API key** (free tier) to enable real photo extraction — set as a
  server env var, never committed.
- **Vercel and/or Supabase accounts** if/when deploying and wiring storage.
- A recorded **demo video** once deployed (README shared requirement).
- Legal review before any real business relies on findings (not legal advice).
