import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_BASES } from '../data/defaultBases';
import { DEFAULT_BOTANICALS } from '../data/defaultBotanicals';
import { calculateInfusion, createInitialBatchForm } from './infusionMath';
import {
  buildCmvFromInfusionBatch,
  calculateCmv,
  classifyCmvHealth,
  createInitialCmvForm,
  formatBrl,
  formatCmvSheetText,
} from './cmvMath';

test('calculateCmv computes cocktail ingredient cost, CMV %, gross profit, and suggested price', () => {
  const form = createInitialCmvForm('drinque');
  form.name = 'Negroni de Butiá';
  form.ingredients = [
    {
      id: 'i1',
      name: 'Cachaça de Butiá',
      sourceKind: 'batch',
      quantity: '50',
      unit: 'ml',
      packagePriceBrl: '60,00',
      packageSize: '1000',
      lossPercent: '0',
    },
    {
      id: 'i2',
      name: 'Vermute tinto',
      sourceKind: 'base',
      quantity: '30',
      unit: 'ml',
      packagePriceBrl: '75,00',
      packageSize: '750',
      lossPercent: '0',
    },
    {
      id: 'i3',
      name: 'Bitter italiano',
      sourceKind: 'custom',
      quantity: '30',
      unit: 'ml',
      packagePriceBrl: '90,00',
      packageSize: '900',
      lossPercent: '0',
    },
  ];
  form.packagingCostBrl = '1,00'; // gelo + guarnição
  form.yieldServings = '1';
  form.salePriceBrl = '40,00';
  form.targetCmvPercent = '25';

  const result = calculateCmv(form);

  assert.equal(result.issues.length, 0);
  // 50*(60/1000)=3 + 30*(75/750)=3 + 30*(90/900)=3 = 9 + 1 packaging = 10
  assert.ok(Math.abs(result.ingredientsCostBrl - 9) < 1e-9);
  assert.ok(Math.abs(result.totalBatchCostBrl - 10) < 1e-9);
  assert.ok(Math.abs(result.costPerServingBrl - 10) < 1e-9);
  assert.ok(Math.abs((result.cmvPercent ?? 0) - 25) < 1e-9);
  assert.ok(Math.abs((result.grossProfitBrl ?? 0) - 30) < 1e-9);
  assert.ok(Math.abs((result.grossMarginPercent ?? 0) - 75) < 1e-9);
  assert.ok(Math.abs((result.suggestedPriceBrl ?? 0) - 40) < 1e-9);
  assert.equal(result.healthLabel, 'Saudável');
});

test('calculateCmv handles loss percentage, bottle yields, and liter/dose metrics', () => {
  const form = createInitialCmvForm('infusao');
  form.name = 'Cachaça de Pitanga';
  form.ingredients = [
    {
      id: 'i1',
      name: 'Cachaça 42%',
      sourceKind: 'base',
      quantity: '1000',
      unit: 'ml',
      packagePriceBrl: '40,00',
      packageSize: '1000',
      lossPercent: '0',
    },
    {
      id: 'i2',
      name: 'Pitanga fresca',
      sourceKind: 'fruit',
      quantity: '400',
      unit: 'g',
      packagePriceBrl: '20,00',
      packageSize: '1000',
      lossPercent: '20', // 400 / 0.8 = 500 g efetivos -> R$ 10,00
    },
  ];
  form.packagingCostBrl = '30,00'; // 4 frascos + tampas + rótulos
  form.yieldServings = '4';
  form.yieldVolumeMl = '1000';
  form.salePriceBrl = '95,00';
  form.targetCmvPercent = '20';

  const result = calculateCmv(form);

  assert.equal(result.issues.length, 0);
  // 40 + 10 + 30 = 80 total; 80 / 4 = 20 per bottle
  assert.ok(Math.abs(result.totalBatchCostBrl - 80) < 1e-9);
  assert.ok(Math.abs(result.costPerServingBrl - 20) < 1e-9);
  assert.ok(Math.abs((result.costPerLiterBrl ?? 0) - 80) < 1e-9);
  assert.ok(Math.abs((result.costPer50mlDoseBrl ?? 0) - 4) < 1e-9);
  assert.ok(Math.abs((result.suggestedPriceBrl ?? 0) - 100) < 1e-9);
  assert.equal(classifyCmvHealth(21.05), 'Ótimo');
  assert.equal(classifyCmvHealth(28), 'Saudável');
  assert.equal(classifyCmvHealth(35), 'Atenção');
});

test('buildCmvFromInfusionBatch imports recipe quantities, recovered yield, and library purchase prices', () => {
  const batchForm = createInitialBatchForm();
  batchForm.recipeName = 'Butiá da Serra';
  batchForm.batchCode = '04/26';
  batchForm.bottleVolumeMl = '270';
  batchForm.liquids = [
    {
      id: 'l1',
      baseId: 'base-cachaca-42',
      name: 'Cachaça branca de alambique 42%',
      volumeMl: '1000',
      abvPercent: '42',
      sugarGPerMl: '0',
    },
  ];
  batchForm.fruits = [
    {
      id: 'f1',
      botanicalId: 'factory-butia',
      name: 'Butiá',
      weightG: '350',
      usablePulpPercent: '70',
      moisturePercent: '84',
      extractionMode: 'longa_100',
      extractionFactorPercent: '100',
    },
  ];
  batchForm.sugarGrams = '50';
  batchForm.recoveredVolumeMl = '1080';

  const basesWithCost = DEFAULT_BASES.map((b) =>
    b.id === 'base-cachaca-42' ? { ...b, purchasePriceBrl: 45, purchasePackageSize: 1000 } : b
  );
  const fruitsWithCost = DEFAULT_BOTANICALS.map((f) =>
    f.id === 'factory-butia' ? { ...f, purchasePriceBrl: 18, purchasePackageSize: 1000 } : f
  );

  const infResult = calculateInfusion(batchForm);
  const cmvForm = buildCmvFromInfusionBatch(batchForm, infResult, basesWithCost, fruitsWithCost);

  assert.equal(cmvForm.mode, 'infusao');
  assert.equal(cmvForm.name, 'Butiá da Serra (Lote 04/26)');
  assert.equal(cmvForm.ingredients.length, 3);
  assert.equal(cmvForm.ingredients[0].packagePriceBrl, '45,00');
  assert.equal(cmvForm.ingredients[1].packagePriceBrl, '18,00');
  assert.equal(cmvForm.yieldVolumeMl, '1080');
  assert.equal(cmvForm.yieldServings, '4');

  const cmvResult = calculateCmv(cmvForm);
  const text = formatCmvSheetText(cmvForm, cmvResult, { brandName: 'LAGARTO' });
  assert.match(text, /LAGARTO \| FICHA DE CMV/);
  assert.match(text, /Butiá da Serra \(Lote 04\/26\)/);
  assert.equal(formatBrl(12.5), 'R$ 12,50');
});
