import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateInfusion, createInitialBatchForm } from './infusionMath';
import {
  buildCmvFromInfusionBatch,
  calculateCmv,
  classifyCmvHealth,
  createInitialCmvForm,
  formatCmvSheetText,
} from './cmvMath';

test('calculateCmv computes cocktail ingredient cost, CMV %, markup, and suggested price', () => {
  const form = createInitialCmvForm('drinque');
  form.name = 'Rabo de Galo Lagarto';
  form.ingredients = [
    {
      id: 'i1',
      name: 'Cachaça Prata',
      sourceKind: 'base',
      quantity: '50',
      unit: 'ml',
      packagePriceBrl: '48,00',
      packageSize: '1000',
      lossPercent: '0',
    },
    {
      id: 'i2',
      name: 'Vermute Tinto',
      sourceKind: 'custom',
      quantity: '25',
      unit: 'ml',
      packagePriceBrl: '75,00',
      packageSize: '750',
      lossPercent: '0',
    },
  ];
  form.packagingCostBrl = '1,10';
  form.packagingCostScope = 'per_unit';
  form.salePriceBrl = '30,00';
  form.targetCmvPercent = '25';

  const res = calculateCmv(form);
  assert.equal(res.issues.length, 0);
  // 2.40 + 2.50 = 4.90 ingredients + 1.10 garnish = 6.00
  assert.ok(Math.abs(res.ingredientsCostBrl - 4.9) < 1e-6);
  assert.ok(Math.abs(res.costPerServingBrl - 6.0) < 1e-6);
  // CMV = 6 / 30 = 20%
  assert.ok(Math.abs((res.cmvPercent ?? 0) - 20) < 1e-6);
  assert.equal(res.healthLabel, 'Ótimo');
  assert.ok(Math.abs((res.grossProfitBrl ?? 0) - 24.0) < 1e-6);
  // Target 25% -> 4x markup -> R$ 24,00
  assert.ok(Math.abs((res.targetMarkupMultiplier ?? 0) - 4) < 1e-6);
  assert.ok(Math.abs((res.realMarkupMultiplier ?? 0) - 5) < 1e-6);
  assert.ok(Math.abs((res.suggestedPriceBrl ?? 0) - 24.0) < 1e-6);
});

test('calculateCmv handles per-unit vs total packaging, masked BRL, and bottle thresholds', () => {
  const form = createInitialCmvForm('infusao');
  form.name = 'Infusão de Butiá 500 ml';
  form.ingredients = [
    {
      id: 'i1',
      name: 'Cachaça Alambique',
      sourceKind: 'base',
      quantity: '1000',
      unit: 'ml',
      packagePriceBrl: '48,00',
      packageSize: '1000',
      lossPercent: '0',
    },
  ];
  form.packagingCostBrl = '8,50';
  form.packagingCostScope = 'per_unit';
  form.yieldServings = '2';
  form.yieldVolumeMl = '1000';
  form.salePriceBrl = '80,00';
  form.targetCmvPercent = '40';

  const res = calculateCmv(form);
  // Total packaging = 8.50 * 2 = 17.00; total batch = 65.00; per bottle = 32.50
  assert.ok(Math.abs(res.packagingCostBrl - 17.0) < 1e-6);
  assert.ok(Math.abs(res.totalBatchCostBrl - 65.0) < 1e-6);
  assert.ok(Math.abs(res.costPerServingBrl - 32.5) < 1e-6);
  // CMV = 32.50 / 80.00 = 40.625% -> Saudável for bottle mode (<= 50%)
  assert.equal(res.healthLabel, 'Saudável');
  assert.equal(classifyCmvHealth(40, 'drinque'), 'Atenção');
  assert.equal(classifyCmvHealth(40, 'infusao'), 'Saudável');
  // Target 40% -> 2.5x markup -> 32.50 / 0.40 = 81.25
  assert.ok(Math.abs((res.suggestedPriceBrl ?? 0) - 81.25) < 1e-6);
});

test('buildCmvFromInfusionBatch imports recipe quantities, recovered yield, and library prices', () => {
  const batchForm = createInitialBatchForm();
  batchForm.recipeName = 'Cachaça de Caju';
  batchForm.batchCode = '03/26';
  batchForm.bottleVolumeMl = '500';
  batchForm.liquids = [
    {
      id: 'l1',
      baseId: 'base-cachaca',
      name: 'Cachaça 42%',
      volumeMl: '1000',
      abvPercent: '42',
      sugarGPerMl: '0',
    },
  ];
  batchForm.fruits = [
    {
      id: 'f1',
      botanicalId: 'fruit-caju',
      name: 'Caju',
      weightG: '300',
      usablePulpPercent: '100',
      moisturePercent: '86',
      extractionMode: 'longa_100',
      extractionFactorPercent: '100',
    },
  ];
  batchForm.recoveredVolumeMl = '1050';

  const infResult = calculateInfusion(batchForm);
  const cmvForm = buildCmvFromInfusionBatch(
    batchForm,
    infResult,
    [
      {
        id: 'base-cachaca',
        name: 'Cachaça 42%',
        category: 'destilado',
        defaultAbv: 42,
        defaultSugarGPerMl: 0,
        purchasePriceBrl: 45,
        purchasePackageSize: 1000,
      },
    ],
    [
      {
        id: 'fruit-caju',
        name: 'Caju',
        category: 'fruta_fresca',
        defaultMoisture: 86,
        defaultUsablePulp: 100,
        purchasePriceBrl: 20,
        purchasePackageSize: 1000,
      },
    ]
  );

  assert.equal(cmvForm.mode, 'infusao');
  assert.equal(cmvForm.packagingCostScope, 'per_unit');
  assert.equal(cmvForm.targetCmvPercent, '40');
  assert.equal(cmvForm.yieldServings, '2');
  assert.equal(cmvForm.yieldVolumeMl, '1050');
  assert.equal(cmvForm.ingredients.length, 2);

  const cmvRes = calculateCmv(cmvForm);
  assert.ok(Math.abs(cmvRes.totalBatchCostBrl - 51.0) < 1e-6);

  const text = formatCmvSheetText(cmvForm, cmvRes, { brandName: 'LAGARTO' });
  assert.ok(text.includes('LAGARTO | FICHA DE CMV'));
  assert.ok(text.includes('Cachaça de Caju'));
});
