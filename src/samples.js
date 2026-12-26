'use strict';
/** Synthetic sample labels for the DEMO/STUB extraction path. Made-up brands. */
const SAMPLES = [
  {
    id: 'complete-granola',
    title: 'DEMO sample: complete granola label (synthetic)',
    text: [
      'Honey Oat Granola',
      'Net Wt 12 oz (340 g)',
      'Ingredients: rolled oats, honey, almonds, whey, sunflower oil, sea salt',
      'Contains: Almonds (tree nuts), Milk.',
      'Nutrition Facts',
      'Serving size 1/4 cup (30g)  Calories 140  Total Fat 5g  Sodium 85mg  Total Carbohydrate 21g  Dietary Fiber 3g  Total Sugars 8g  Protein 4g',
      'Distributed by Sunny Acres Foods LLC, Atlanta, GA 30303',
    ].join('\n'),
  },
  {
    id: 'missing-pieces-salsa',
    title: 'DEMO sample: salsa missing several elements (synthetic)',
    text: [
      'Smoky Tomato Salsa',
      'Ingredients: tomatoes, onions, jalapeno peppers, tahini, salt, lime juice',
      'Distributed by Riverbend Pantry',
    ].join('\n'),
  },
  {
    id: 'ambiguous-crackers',
    title: 'DEMO sample: ambiguous crackers — expect unsure findings (synthetic)',
    text: [
      'Premium',
      'Net Wt',
      'Ingredients: flour, natural flavors, spices, salt',
      'Nutrition Facts',
      'Packed by Golden Grain Co.',
    ].join('\n'),
  },
];
module.exports = { SAMPLES };
