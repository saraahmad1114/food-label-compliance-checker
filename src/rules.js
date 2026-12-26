'use strict';
/**
 * Rule citations. Section numbers checked against 21 CFR Part 101 structure:
 *  101.3 statement of identity, 101.4 ingredient designation,
 *  101.5 name/place of business, 101.7 net quantity, 101.9 nutrition labeling,
 *  101.100 exemptions. Major-food-allergen declaration is statutory:
 *  21 U.S.C. 343(w) (FALCPA, as amended by the FASTER Act adding sesame,
 *  effective 2023-01-01); placement interacts with the 101.4 ingredient list.
 * Always check current FDA guidance / eCFR before relying on a citation.
 */
const ecfr = (s) => `https://www.ecfr.gov/current/title-21/section-${s}`;

const RULES = {
  identity: {
    element: 'identity',
    label: 'Product name / statement of identity',
    citation: { section: '21 CFR 101.3', title: 'Statement of identity', url: ecfr('101.3') },
  },
  netQuantity: {
    element: 'netQuantity',
    label: 'Net quantity declaration',
    citation: { section: '21 CFR 101.7', title: 'Declaration of net quantity of contents', url: ecfr('101.7') },
  },
  ingredients: {
    element: 'ingredients',
    label: 'Ingredients list',
    citation: { section: '21 CFR 101.4', title: 'Food; designation of ingredients', url: ecfr('101.4') },
  },
  allergens: {
    element: 'allergens',
    label: 'Major food allergen declaration (9 allergens)',
    citation: {
      section: '21 U.S.C. 343(w)',
      title: 'Major food allergen labeling (FALCPA, as amended by FASTER Act — sesame); see also 21 CFR 101.4 ingredient declaration',
      url: 'https://www.law.cornell.edu/uscode/text/21/343',
      also: { section: '21 CFR 101.4', url: ecfr('101.4') },
    },
  },
  nutrition: {
    element: 'nutrition',
    label: 'Nutrition Facts',
    citation: { section: '21 CFR 101.9', title: 'Nutrition labeling of food', url: ecfr('101.9') },
  },
  business: {
    element: 'business',
    label: 'Business name and place (manufacturer / packer / distributor)',
    citation: { section: '21 CFR 101.5', title: 'Name and place of business of manufacturer, packer, or distributor', url: ecfr('101.5') },
  },
};

const EXEMPTION_CITATION = {
  section: '21 CFR 101.9(j) / 101.100',
  title: 'Nutrition-labeling and general labeling exemptions (eligibility must be verified)',
  url: ecfr('101.100'),
};

/** The 9 major food allergens (FALCPA 8 + sesame under the FASTER Act). */
const ALLERGENS = [
  { id: 'milk', label: 'Milk', plain: /\b(milk|butter|cheese|cream|yogurt|yoghurt)\b/i,
    derived: /\b(whey|casein|caseinate|lactose|lactalbumin|ghee|curd)\b/i },
  { id: 'egg', label: 'Egg', plain: /\b(eggs?)\b/i,
    derived: /\b(albumin|albumen|mayonnaise|lysozyme|ovalbumin)\b/i },
  { id: 'fish', label: 'Fish', plain: /\b(fish|anchovy|anchovies|tuna|salmon|cod|tilapia|bass|trout|sardines?)\b/i,
    derived: /\b(fish sauce|worcestershire)\b/i },
  { id: 'crustaceanShellfish', label: 'Crustacean shellfish', plain: /\b(shrimp|crab|lobster|prawns?|crayfish)\b/i,
    derived: /\b(glucosamine)\b/i },
  { id: 'treeNuts', label: 'Tree nuts', plain: /\b(almonds?|walnuts?|pecans?|cashews?|hazelnuts?|pistachios?|macadamia|brazil nuts?|pine nuts?|chestnuts?|coconut)\b/i,
    derived: /\b(marzipan|praline|nut butter)\b/i },
  { id: 'peanut', label: 'Peanut', plain: /\b(peanuts?)\b/i, derived: /\b(groundnuts?|arachis)\b/i },
  { id: 'wheat', label: 'Wheat', plain: /\b(wheat|semolina|durum|spelt|farina)\b/i,
    derived: /\b(seitan|bulgur|couscous)\b/i },
  { id: 'soy', label: 'Soybeans', plain: /\b(soy|soybeans?|tofu|edamame|tempeh|miso)\b/i,
    derived: /\b(tamari|soy lecithin|textured vegetable protein)\b/i },
  { id: 'sesame', label: 'Sesame', plain: /\b(sesame)\b/i, derived: /\b(tahini|benne)\b/i },
];

module.exports = { RULES, EXEMPTION_CITATION, ALLERGENS, ecfr };
