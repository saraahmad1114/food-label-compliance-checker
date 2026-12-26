'use strict';
/**
 * Deterministic, explainable presence checker over (user-corrected) label text.
 * It does NOT verify accuracy, type size, placement, claims, or formatting —
 * only whether required elements appear present, absent, or ambiguous.
 * Status: found | missing | unsure (unsure = human review required).
 */
const { RULES, EXEMPTION_CITATION, ALLERGENS } = require('./rules');

const NOT_LEGAL_ADVICE =
  'Not legal advice. This is an educational presence check on text you provided; ' +
  'it does not determine legal compliance. Verify against current 21 CFR Part 101, ' +
  'FDA Food Labeling Guide / allergen guidance, and a qualified reviewer before selling.';

function finding(element, status, evidence, explanation, action) {
  const rule = RULES[element];
  return {
    element, label: rule.label, status,
    evidence: evidence || null,
    explanation, action,
    citation: rule.citation,
  };
}
const lines = (t) => t.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
const snippet = (s, n = 140) => (s && s.length > n ? s.slice(0, n - 1) + '…' : s);

// ---------- identity (101.3) ----------
function checkIdentity(text) {
  const ls = lines(text);
  const skip = /^(ingredients?|nutrition facts|supplement facts|contains|net (wt|weight|contents)|manufactured|distributed|packed|produced|serving|calories|allergen)/i;
  const candidate = ls.find((l) => !skip.test(l) && /[a-z]/i.test(l) && !/^\d/.test(l));
  if (!candidate) return finding('identity', 'missing', null,
    'No product name / statement of identity line was found before the other label panels.',
    'Add the common or usual name of the food (statement of identity) on the principal display panel.');
  const vague = /^(delicious|tasty|premium|best|yummy|fresh|natural|food|snack|product|item)[.! ]*$/i;
  if (candidate.length < 3 || vague.test(candidate) || /\[illegible\]/i.test(candidate))
    return finding('identity', 'unsure', snippet(candidate),
      `"${snippet(candidate, 60)}" may be a brand/slogan rather than the common or usual name of the food.`,
      'Human review: confirm the statement of identity names what the food is, not only a brand or claim.');
  return finding('identity', 'found', snippet(candidate),
    'A product-name line is present. (Whether it is the correct common/usual name was not verified.)',
    'Confirm it is the common or usual name and is prominent on the principal display panel.');
}

// ---------- net quantity (101.7) ----------
function checkNetQuantity(text) {
  const labelled = text.match(/net\s*(wt\.?|weight|contents|quantity)\s*[:.]?\s*([^\n]{0,60})/i);
  const amount = /(\d+(?:\.\d+)?)\s*(fl\.?\s*oz|oz|ounces?|lbs?|pounds?|kg|g|grams?|ml|l|liters?|litres?)\b/i;
  if (labelled && amount.test(labelled[2]))
    return finding('netQuantity', 'found', snippet(labelled[0]),
      'A net quantity with amount and unit is present. (Dual inch-pound/metric declaration and placement were not verified.)',
      'Confirm units, dual declaration, and bottom-of-panel placement per 101.7.');
  if (labelled)
    return finding('netQuantity', 'unsure', snippet(labelled[0]),
      'A net-quantity label appears, but no readable amount + unit followed it (extraction may have dropped it).',
      'Human review / retake photo: confirm the amount and unit are printed.');
  const lone = lines(text).find((l) => /^\d+(?:\.\d+)?\s*(fl\.?\s*oz|oz|lbs?|kg|g|ml|l)\b(\s*\(\d+(?:\.\d+)?\s*(g|kg|ml|l|oz)\))?\.?$/i.test(l));
  if (lone)
    return finding('netQuantity', 'unsure', snippet(lone),
      'A quantity is present but without a "Net Wt/Contents" declaration wording in the extracted text.',
      'Human review: confirm this is the net quantity declaration, not a serving size.');
  return finding('netQuantity', 'missing', null,
    'No net quantity declaration (e.g. "Net Wt 12 oz (340 g)") was found.',
    'Add the net quantity of contents in the required units/placement.');
}

// ---------- ingredients (101.4) ----------
function ingredientSection(text) {
  const m = text.match(/ingredients?\s*[:\-]\s*([\s\S]*?)(?=\n\s*(contains|nutrition facts|supplement facts|manufactured|distributed|packed|produced|net (wt|weight|contents)|allergen)|\s*$)/i);
  return m ? m[1].trim() : null;
}
function checkIngredients(text) {
  const sec = ingredientSection(text);
  if (sec !== null) {
    if (sec.length < 3 || /see (website|online)|tbd|coming soon/i.test(sec))
      return finding('ingredients', 'unsure', snippet('Ingredients: ' + sec),
        'An ingredients heading is present but the list itself is empty or deferred elsewhere.',
        'Human review: print the full ingredient list in descending order of predominance by weight.');
    return finding('ingredients', 'found', snippet('Ingredients: ' + sec),
      'An ingredients list is present. (Order by predominance and sub-ingredient breakdown were not verified.)',
      'Confirm descending order of predominance and that compound ingredients are broken out.');
  }
  if (/\b(water|flour|sugar|salt|oil)\b[^.\n]*,\s*\w+[^.\n]*,/i.test(text))
    return finding('ingredients', 'unsure', null,
      'A comma-separated list that looks like ingredients appears without an "Ingredients:" heading.',
      'Human review: add/confirm the ingredients heading and list.');
  return finding('ingredients', 'missing', null,
    'No ingredients list was found.',
    'Add "Ingredients:" followed by every ingredient in descending order of predominance by weight.');
}

// ---------- allergens (21 USC 343(w); FALCPA + FASTER Act sesame) ----------
function declaredAllergens(text) {
  const declared = new Set();
  const zones = [];
  const contains = text.match(/contains\s*[:\-]?\s*([^\n.]{0,200})/i);
  if (contains) zones.push(contains[1]);
  for (const m of text.matchAll(/\(([^)]{1,60})\)/g)) zones.push(m[1]); // e.g. whey (milk)
  for (const a of ALLERGENS)
    if (zones.some((z) => a.plain.test(z) || a.derived.test(z) ||
        new RegExp('\\b' + a.label.split(' ')[0] + '\\b', 'i').test(z) ||
        (a.id === 'crustaceanShellfish' && /shellfish/i.test(z)) ||
        (a.id === 'treeNuts' && /tree nuts?/i.test(z)) ||
        (a.id === 'soy' && /soybeans?/i.test(z)))) declared.add(a.id);
  return { declared, containsText: contains ? contains[0] : null };
}
function checkAllergens(text) {
  const sec = ingredientSection(text) || '';
  const hay = sec || text;
  const detectedPlain = [], detectedDerived = [];
  for (const a of ALLERGENS) {
    if (a.derived.test(hay)) detectedDerived.push(a);
    else if (a.plain.test(hay)) detectedPlain.push(a);
  }
  const { declared, containsText } = declaredAllergens(text);
  const detected = [...detectedPlain, ...detectedDerived];
  const uncoveredDerived = detectedDerived.filter((a) => !declared.has(a.id));
  const uncoveredPlain = detectedPlain.filter((a) => !declared.has(a.id));
  const ambiguous = /\b(natural flavors?|spices?|flour|lecithin|vegetable oil)\b/i.test(sec) &&
    !/\b(wheat|rice|oat|corn|almond|coconut|soy|sunflower)\s+(flour|lecithin|oil)\b/i.test(sec);

  if (uncoveredDerived.length)
    return finding('allergens', 'missing', snippet(sec),
      `Allergen-derived ingredient(s) suggest ${uncoveredDerived.map((a) => a.label).join(', ')}, but no "Contains" statement or parenthetical source declaration covering them was found. Sesame is a major allergen since 2023 (FASTER Act).`,
      'Add a "Contains:" statement (or parenthetical source names) naming every major allergen present.');
  if (detected.length && detected.every((a) => declared.has(a.id)))
    return finding('allergens', 'found', snippet(containsText || sec),
      `Detected major allergen(s) (${detected.map((a) => a.label).join(', ')}) appear covered by a Contains/parenthetical declaration. Cross-contact ("may contain") was not assessed.`,
      'Confirm the declaration lists the specific fish/shellfish/tree-nut type where required and matches the recipe.');
  if (uncoveredPlain.length)
    return finding('allergens', 'unsure', snippet(sec),
      `${uncoveredPlain.map((a) => a.label).join(', ')} is named in the ingredients but no "Contains" statement was found; whether the ingredient name alone satisfies the source-name requirement depends on wording.`,
      'Human review: safest is an explicit "Contains:" statement naming each major allergen.');
  if (containsText && declared.size)
    return finding('allergens', 'found', snippet(containsText),
      'A "Contains" declaration naming major allergen(s) is present, though no matching allergen ingredient was detected in the extracted text.',
      'Confirm the declaration matches the actual recipe (extraction may have missed ingredients).');
  if (ambiguous)
    return finding('allergens', 'unsure', snippet(sec),
      'Ambiguous ingredient wording (e.g. "natural flavors", "spices", unspecified "flour"/"lecithin") could hide a major allergen, and no Contains statement was found.',
      'Human review with the recipe/supplier specs: confirm no major allergen (incl. sesame) is present, or declare it.');
  return finding('allergens', 'unsure', null,
    'No major allergen (milk, egg, fish, crustacean shellfish, tree nuts, peanut, wheat, soybeans, sesame) was detected in the text provided, so no declaration may be required — but this checker cannot see the recipe.',
    'Human review: confirm against the full recipe and supplier specs that none of the 9 major allergens is present.');
}

// ---------- nutrition (101.9) ----------
function checkNutrition(text, answers) {
  const header = /nutrition facts/i.test(text);
  const fields = ['serving size', 'calories', 'total fat', 'saturated fat', 'cholesterol',
    'sodium', 'total carbohydrate', 'dietary fiber', 'total sugars', 'protein', 'vitamin d',
    'calcium', 'iron', 'potassium'].filter((f) => new RegExp(f, 'i').test(text));
  if (header && fields.length >= 3)
    return finding('nutrition', 'found', snippet(`Nutrition Facts (${fields.length} fields detected: ${fields.slice(0, 5).join(', ')}…)`),
      'A Nutrition Facts panel with multiple required fields is present. (Values, format, serving size, and %DV accuracy were not verified.)',
      'Verify format, serving size/reference amount, and nutrient values per 101.9.');
  if (header || fields.length >= 3)
    return finding('nutrition', 'unsure', snippet(header ? 'Nutrition Facts heading only' : fields.join(', ')),
      header ? 'A "Nutrition Facts" heading appears but few nutrient fields were extracted (photo/extraction may be truncated).'
             : 'Nutrient fields appear without a "Nutrition Facts" heading.',
      'Human review / retake photo: confirm the complete panel is printed and legible.');
  if (answers.smallBusinessLowVolume === 'yes') {
    const f = finding('nutrition', 'unsure', null,
      'No Nutrition Facts panel found, but you indicated a possible small-business/low-volume exemption. Eligibility (sales/employee/unit thresholds and claim conditions) was not verified.',
      'Human review: verify exemption eligibility before omitting nutrition labeling; nutrient/health claims can void it.');
    f.citation = { ...f.citation, also: EXEMPTION_CITATION };
    return f;
  }
  if (answers.productType === 'supplement' || answers.productType === 'meat-poultry') {
    const f = finding('nutrition', 'unsure', null,
      answers.productType === 'supplement'
        ? 'Out of scope: dietary supplements use "Supplement Facts" (21 CFR 101.36), not the Nutrition Facts check here.'
        : 'Out of scope: meat/poultry labeling is primarily USDA FSIS, not this FDA 21 CFR 101 check.',
      'Use the supplement / FSIS rules for this product type; do not rely on this finding.');
    return f;
  }
  return finding('nutrition', 'missing', null,
    'No Nutrition Facts panel was found. (If a small-business/low-volume exemption applies, answer that question "yes" and verify eligibility.)',
    'Add a Nutrition Facts panel, or document a valid exemption.');
}

// ---------- business name + place (101.5) ----------
function checkBusiness(text) {
  const role = text.match(/(manufactured|distributed|packed|produced|imported)\s+(by|for)\s*[:\-]?\s*([^\n]{2,80})/i);
  const cityStateZip = text.match(/\b[A-Z][a-zA-Z.'-]+(?:\s[A-Z][a-zA-Z.'-]+)?,\s*(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC)\s+\d{5}(?:-\d{4})?\b/);
  const street = /\b\d{1,6}\s+[A-Z][\w.'-]+(\s+[\w.'-]+){0,3}\s+(St|Street|Ave|Avenue|Blvd|Boulevard|Rd|Road|Dr|Drive|Ln|Lane|Ct|Court|Way|Pkwy|Hwy)\b/i.test(text);
  const hasPlace = Boolean(cityStateZip || street);
  if (role && hasPlace)
    return finding('business', 'found', snippet(role[0] + (cityStateZip ? ' … ' + cityStateZip[0] : '')),
      'A responsible-business statement with a place (city/state/ZIP or street) is present.',
      'Confirm name/place match the manufacturer, packer, or distributor of record (street address rules in 101.5).');
  if (role || hasPlace)
    return finding('business', 'unsure', snippet(role ? role[0] : cityStateZip[0]),
      role ? 'A business name/role is present but no city/state/ZIP or street place was found in the text.'
           : 'An address-like place is present but no manufacturer/packer/distributor name statement was found.',
      'Human review: 101.5 requires both the business name and its place; check the panel the photo may have cropped.');
  return finding('business', 'missing', null,
    'No manufacturer/packer/distributor name and place was found.',
    'Add e.g. "Distributed by [Business], [City, ST ZIP]" (plus street address where 101.5 requires it).');
}

// ---------- orchestration ----------
function normalizeAnswers(a = {}) {
  return {
    productType: ['packaged-food', 'supplement', 'meat-poultry', 'other'].includes(a.productType) ? a.productType : 'packaged-food',
    smallBusinessLowVolume: ['yes', 'no', 'unsure'].includes(a.smallBusinessLowVolume) ? a.smallBusinessLowVolume : 'unsure',
  };
}

function checkLabel(rawText, rawAnswers = {}) {
  const text = String(rawText || '').replace(/\r\n/g, '\n').trim();
  const answers = normalizeAnswers(rawAnswers);
  const warnings = [];
  if (answers.productType === 'supplement')
    warnings.push('OUT OF SCOPE: dietary supplements follow Supplement Facts and other rules (e.g. 21 CFR 101.36, 111). Findings below are preliminary only.');
  if (answers.productType === 'meat-poultry')
    warnings.push('OUT OF SCOPE: meat and poultry labeling is primarily USDA FSIS (9 CFR), not FDA 21 CFR Part 101. Findings below are preliminary only.');
  if (answers.smallBusinessLowVolume === 'unsure')
    warnings.push('Exemption status unsure: a missing Nutrition Facts panel may be lawful for some small/low-volume businesses (21 CFR 101.9(j)/101.100) — verify eligibility; claims can void exemptions.');
  if (text.length < 40)
    warnings.push('RETAKE PROMPT: very little text was provided/extracted. Retake the photo flat, in focus, filling the frame, with all panels visible — or type the full label text.');
  if (/\[illegible\]/i.test(text))
    warnings.push('RETAKE PROMPT: part of the label was marked [illegible]. Retake that panel or correct the text manually before relying on findings.');

  const findings = [
    checkIdentity(text), checkNetQuantity(text), checkIngredients(text),
    checkAllergens(text), checkNutrition(text, answers), checkBusiness(text),
  ];
  const summary = { found: 0, missing: 0, unsure: 0 };
  for (const f of findings) summary[f.status]++;
  return {
    answers, warnings, findings, summary,
    disclaimer: NOT_LEGAL_ADVICE,
    checkedAt: new Date().toISOString(),
    textLength: text.length,
  };
}

module.exports = { checkLabel, normalizeAnswers, NOT_LEGAL_ADVICE,
  _internals: { checkIdentity, checkNetQuantity, checkIngredients, checkAllergens, checkNutrition, checkBusiness, ingredientSection } };
