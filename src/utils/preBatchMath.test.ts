import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_BASES } from '../data/defaultBases';
import { DEFAULT_BOTANICALS } from '../data/defaultBotanicals';
import {
  buildCmvFromPreBatch,
  calculatePreBatch,
  createInitialPreBatchForm,
  createPreBatchIngredient,
  formatPreBatchSheetText,
  normalizePreBatchForm,
  PRE_BATCH_TEMPLATES,
} from './preBatchMath';

test('calculatePreBatch separates in-bottle vs fresh-on-serve ingredients and rounds to whole servings', () => {
  const form = {
    ...createInitialPreBatchForm(),
    name: 'Whiskey Sour',
    targetMode: 'bottle' as const,
    bottleVolumeMl: '750',
    bottleCount: '1',
    roundingMode: 'whole_servings' as const,
    dilutionPercent: '0',
    ingredients: [
      createPreBatchIngredient({ id: 'b', name: 'Bourbon', quantity: '60', unit: 'ml', inPreBatch: true, abvPercent: '40' }),
      createPreBatchIngredient({ id: 's', name: 'Xarope simples', quantity: '20', unit: 'ml', inPreBatch: true, abvPercent: '0' }),
      createPreBatchIngredient({ id: 'l', name: 'Limão fresco', quantity: '25', unit: 'ml', inPreBatch: false, abvPercent: '0' }),
      createPreBatchIngredient({ id: 'c', name: 'Clara', quantity: '15', unit: 'ml', inPreBatch: false, abvPercent: '0' }),
    ],
  };

  const res = calculatePreBatch(form);
  assert.equal(res.hasValidBatch, true);
  assert.equal(res.preBatchDoseBaseMl, 80);
  assert.equal(res.preBatchPourPerDrinkMl, 80);
  assert.equal(res.freshLiquidsPerDrinkMl, 40);
  assert.equal(res.totalDrinkVolumeMl, 120);
  // 750 / 80 = 9.375 -> 9 whole drinks = 720 ml, 30 ml headspace
  assert.equal(res.servingsCount, 9);
  assert.equal(res.totalPreBatchVolumeMl, 720);
  assert.equal(res.headspaceMl, 30);
  assert.equal(res.batchIngredients.length, 2);
  assert.equal(res.freshIngredients.length, 2);
  assert.equal(res.batchIngredients[0].batchQty, 540); // 60 * 9
  assert.equal(res.batchIngredients[1].batchQty, 180); // 20 * 9
  // ABV: (60 * 40%) / 80 = 30% -> freezer safe
  assert.equal(res.estimatedPreBatchAbv, 30);
  assert.equal(res.freezerStatus, 'freezer_safe');
});

test('calculatePreBatch fills bottle exactly in exact_bottle mode and applies pre-dilution water', () => {
  const form = {
    ...createInitialPreBatchForm(),
    name: 'Negroni Freezer',
    targetMode: 'bottle' as const,
    bottleVolumeMl: '750',
    bottleCount: '1',
    roundingMode: 'exact_bottle' as const,
    dilutionPercent: '20',
    ingredients: [
      createPreBatchIngredient({ id: 'g', name: 'Gin', quantity: '30', unit: 'ml', inPreBatch: true, abvPercent: '45' }),
      createPreBatchIngredient({ id: 'c', name: 'Campari', quantity: '30', unit: 'ml', inPreBatch: true, abvPercent: '28.5' }),
      createPreBatchIngredient({ id: 'v', name: 'Vermute', quantity: '30', unit: 'ml', inPreBatch: true, abvPercent: '16.5' }),
    ],
  };

  const res = calculatePreBatch(form);
  assert.equal(res.hasValidBatch, true);
  assert.equal(res.preBatchDoseBaseMl, 90);
  assert.equal(res.dilutionPerDrinkMl, 18);
  assert.equal(res.preBatchPourPerDrinkMl, 108);
  assert.ok(Math.abs(res.totalPreBatchVolumeMl - 750) < 0.01);
  assert.equal(res.headspaceMl, 0);
  assert.ok(Math.abs(res.totalDilutionWaterMl - 125) < 0.01); // 18/108 * 750 = 125 ml
  // Pure alcohol per drink = 13.5 + 8.55 + 4.95 = 27 ml -> 27 / 108 = 25% ABV
  assert.ok(res.estimatedPreBatchAbv !== null && Math.abs(res.estimatedPreBatchAbv - 25) < 0.01);
  assert.equal(res.freezerStatus, 'freezer_safe');
});

test('calculatePreBatch handles servings target mode, dashes, and bottle count calculation', () => {
  const form = {
    ...createInitialPreBatchForm(),
    name: 'Fitzgerald',
    targetMode: 'servings' as const,
    bottleVolumeMl: '500',
    targetServings: '15',
    dilutionPercent: '0',
    ingredients: [
      createPreBatchIngredient({ id: 'g', name: 'Gin', quantity: '50', unit: 'ml', inPreBatch: true, abvPercent: '43' }),
      createPreBatchIngredient({ id: 'x', name: 'Xarope', quantity: '20', unit: 'ml', inPreBatch: true, abvPercent: '0' }),
      createPreBatchIngredient({ id: 'a', name: 'Angostura', quantity: '2', unit: 'dash', inPreBatch: true, abvPercent: '44.7' }),
      createPreBatchIngredient({ id: 'l', name: 'Limão', quantity: '25', unit: 'ml', inPreBatch: false, abvPercent: '0' }),
    ],
  };

  const res = calculatePreBatch(form);
  assert.equal(res.hasValidBatch, true);
  assert.equal(res.servingsCount, 15);
  // 50 + 20 + 2*0.8 = 71.6 ml per drink
  assert.ok(Math.abs(res.preBatchPourPerDrinkMl - 71.6) < 0.01);
  // 15 * 71.6 = 1074 ml -> 2 full 500 ml bottles + 74 ml remainder
  assert.ok(Math.abs(res.totalPreBatchVolumeMl - 1074) < 0.1);
  assert.equal(res.fullBottles, 2);
  assert.ok(Math.abs(res.remainderMl - 74) < 0.1);
  assert.equal(res.batchIngredients[2].batchQty, 30); // 30 dashes
  assert.ok(Math.abs(res.batchIngredients[2].batchVolumeMl - 24) < 0.01); // 24 ml
});

test('buildCmvFromPreBatch and formatPreBatchSheetText keep both bottle and fresh items clear', () => {
  const whiskeySour = PRE_BATCH_TEMPLATES[0].build();
  const res = calculatePreBatch(whiskeySour);
  const text = formatPreBatchSheetText(whiskeySour, res, { brandName: 'LAGARTO' });

  assert.match(text, /1\. MONTAGEM DO PRÉ-BATCH/);
  assert.match(text, /2\. SERVIÇO NO BALCÃO/);
  assert.match(text, /Adicionar separado na hora:/);
  assert.match(text, /Suco de limão tahiti fresco/);
  assert.match(text, /Copo: Copo baixo/);
  assert.match(text, /Gelo: Gelo grande/);
  assert.match(text, /Guarnição: Cereja ou casca de laranja/);

  const cmv = buildCmvFromPreBatch(whiskeySour, DEFAULT_BASES, DEFAULT_BOTANICALS);
  assert.equal(cmv.mode, 'drinque');
  assert.equal(cmv.name, 'Whiskey Sour');
  assert.equal(cmv.ingredients.length, 5);
  assert.equal(cmv.ingredients[2].unit, 'ml'); // 2 dashes -> 1,6 ml
  assert.equal(cmv.ingredients[2].quantity, '1,6');

  const normalized = normalizePreBatchForm({
    name: 'Teste',
    targetMode: 'invalid',
    glassAndGarnish: 'Taça Coupe · Sem gelo · Twist de limão',
  });
  assert.equal(normalized.name, 'Teste');
  assert.equal(normalized.targetMode, 'bottle');
  assert.equal(normalized.glass, 'Taça Coupe');
  assert.equal(normalized.ice, 'Sem gelo');
  assert.equal(normalized.garnish, 'Twist de limão');

  const initial = createInitialPreBatchForm();
  assert.equal(initial.name, '');
  assert.equal(initial.method, '');
  assert.equal(initial.glass, '');
  assert.equal(initial.ice, '');
  assert.equal(initial.garnish, '');
  assert.equal(initial.ingredients.length, 0);
  const initialCalc = calculatePreBatch(initial);
  assert.equal(initialCalc.hasValidBatch, false);
  assert.equal(initialCalc.issues.length, 0);
});
