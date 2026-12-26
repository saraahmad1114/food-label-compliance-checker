'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { checkLabel } = require('../src/checker');
const { SAMPLES } = require('../src/samples');

const COMPLETE = SAMPLES[0].text;
const byEl = (r) => Object.fromEntries(r.findings.map((f) => [f.element, f]));
const check = (text, answers) => byEl(checkLabel(text, answers || { productType: 'packaged-food', smallBusinessLowVolume: 'no' }));

test('complete label: all six elements found', () => {
  const f = check(COMPLETE);
  for (const el of ['identity', 'netQuantity', 'ingredients', 'allergens', 'nutrition', 'business'])
    assert.equal(f[el].status, 'found', el);
});

test('every finding cites an exact section with an https link', () => {
  for (const f of checkLabel(COMPLETE).findings) {
    assert.match(f.citation.section, /101\.\d|343\(w\)/);
    assert.match(f.citation.url, /^https:\/\//);
  }
  const f = check(COMPLETE);
  assert.equal(f.identity.citation.section, '21 CFR 101.3');
  assert.equal(f.netQuantity.citation.section, '21 CFR 101.7');
  assert.equal(f.ingredients.citation.section, '21 CFR 101.4');
  assert.equal(f.nutrition.citation.section, '21 CFR 101.9');
  assert.equal(f.business.citation.section, '21 CFR 101.5');
  assert.equal(f.allergens.citation.section, '21 U.S.C. 343(w)');
});

test('missing identity / net quantity / ingredients / nutrition / business', () => {
  assert.equal(check(COMPLETE.replace('Honey Oat Granola\n', '')).identity.status, 'missing');
  assert.equal(check(COMPLETE.replace('Net Wt 12 oz (340 g)\n', '')).netQuantity.status, 'missing');
  assert.equal(check(COMPLETE.replace(/Ingredients:[^\n]*\n/, '')).ingredients.status, 'missing');
  assert.equal(check(COMPLETE.replace(/Nutrition Facts\n[^\n]*\n/, '')).nutrition.status, 'missing');
  assert.equal(check(COMPLETE.replace(/Distributed by[^\n]*/, '')).business.status, 'missing');
});

test('allergen: derived ingredient without Contains is missing (incl. sesame/tahini)', () => {
  assert.equal(check(COMPLETE.replace(/Contains:[^\n]*\n/, '')).allergens.status, 'missing'); // whey
  const hummus = 'Classic Hummus\nNet Wt 10 oz (283 g)\nIngredients: chickpeas, tahini, lemon juice, salt\n' +
    'Nutrition Facts\nServing size 30g Calories 70 Total Fat 5g Sodium 130mg Protein 2g\nDistributed by A Foods, Atlanta, GA 30303';
  const f = check(hummus);
  assert.equal(f.allergens.status, 'missing');
  assert.match(f.allergens.explanation, /Sesame/);
});

test('allergen: parenthetical source declaration counts (whey (milk))', () => {
  const text = COMPLETE.replace('whey', 'whey (milk)').replace('Contains: Almonds (tree nuts), Milk.', 'Contains: Almonds (tree nuts).');
  assert.equal(check(text).allergens.status, 'found');
});

test('unsure handling: ambiguous cases ask for human review, not missing/found', () => {
  // vague identity, net-wt wording without amount, partial business, heading-only nutrition
  const f = check(SAMPLES[2].text);
  assert.equal(f.identity.status, 'unsure');
  assert.equal(f.netQuantity.status, 'unsure');
  assert.equal(f.business.status, 'unsure');
  assert.equal(f.nutrition.status, 'unsure');
  assert.equal(f.allergens.status, 'unsure'); // unspecified flour / natural flavors
  // plain allergen name, no Contains statement
  const plain = COMPLETE.replace('whey, ', '').replace(/Contains:[^\n]*\n/, '');
  assert.equal(check(plain).allergens.status, 'unsure');
  // no allergen detected at all
  const none = 'Tomato Salsa\nNet Wt 16 oz (454 g)\nIngredients: tomatoes, onions, salt, lime juice\n' +
    'Nutrition Facts\nServing size 30g Calories 10 Total Fat 0g Sodium 200mg Protein 0g\nDistributed by A Foods, Atlanta, GA 30303';
  assert.equal(check(none).allergens.status, 'unsure');
  // quantity without Net Wt wording
  assert.equal(check(COMPLETE.replace('Net Wt 12 oz (340 g)', '12 oz (340 g)')).netQuantity.status, 'unsure');
  // business name without place / place without name
  assert.equal(check(COMPLETE.replace(', Atlanta, GA 30303', '')).business.status, 'unsure');
});

test('exemption + out-of-scope answers change nutrition handling and warn', () => {
  const noNutrition = COMPLETE.replace(/Nutrition Facts\n[^\n]*\n/, '');
  const exempt = checkLabel(noNutrition, { productType: 'packaged-food', smallBusinessLowVolume: 'yes' });
  assert.equal(byEl(exempt).nutrition.status, 'unsure');
  assert.match(byEl(exempt).nutrition.citation.also.section, /101\.100/);
  const supp = checkLabel(noNutrition, { productType: 'supplement', smallBusinessLowVolume: 'no' });
  assert.equal(byEl(supp).nutrition.status, 'unsure');
  assert.ok(supp.warnings.some((w) => /OUT OF SCOPE/.test(w)));
  const meat = checkLabel(COMPLETE, { productType: 'meat-poultry', smallBusinessLowVolume: 'no' });
  assert.ok(meat.warnings.some((w) => /FSIS/.test(w)));
});

test('retake prompt for tiny / illegible text; disclaimer present', () => {
  const r = checkLabel('Granola [illegible]');
  assert.ok(r.warnings.some((w) => /RETAKE/.test(w)));
  assert.match(r.disclaimer, /Not legal advice/);
  assert.equal(r.summary.found + r.summary.missing + r.summary.unsure, 6);
});
