import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SUGAR_DISPLACEMENT_ML_PER_G,
  calculateInfusion,
  calculatePredictedFilterDate,
  calculateReverseAbvAdjustment,
  classifySweetnessProfile,
  createInitialBatchForm,
  formatFullSheetText,
  formatLabelSummaryText,
  formatPtShortDate,
  getShortSweetnessLabel,
  matchesSavedBatchSearch,
  mergeMissingFactoryBases,
  normalizeBatchForm,
  normalizeBenchPreferences,
  normalizeSavedBatch,
  parseAndValidateBackupJson,
  parseLocaleNumber,
  resolveBrandName,
  scaleBatchForm,
} from './infusionMath';
import { DEFAULT_BOTANICALS } from '../data/defaultBotanicals';
import {
  DEFAULT_BASES,
  DEFAULT_BENCH_PREFERENCES,
  V1_NEW_FACTORY_BASES,
  V2_NEW_FACTORY_BASES,
} from '../data/defaultBases';

test('parseLocaleNumber handles pt-BR comma, dot, empty, and invalid values', () => {
  assert.equal(parseLocaleNumber('42,5'), 42.5);
  assert.equal(parseLocaleNumber('42.5'), 42.5);
  assert.equal(parseLocaleNumber('  1000  '), 1000);
  assert.equal(parseLocaleNumber(''), null);
  assert.equal(Number.isNaN(parseLocaleNumber('abc')), true);
});

test('calculateInfusion applies usable pulp factor and exact volume balance formulas', () => {
  const form = createInitialBatchForm();
  form.batchCode = '01/26';
  form.origin = 'Pátio na Cidade Baixa';
  form.startDate = '2026-03-10';
  form.macerationDays = '20';
  form.bottleVolumeMl = '270';
  form.liquids = [
    {
      id: 'l1',
      name: 'Cachaça branca de alambique 42%',
      volumeMl: '1000',
      abvPercent: '42',
      sugarGPerMl: '0',
    },
  ];
  // Butiá inteiro com caroço grande: 350g * 70% polpa * 84% umidade * 100% extração = 205.8 ml
  form.fruits = [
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
  form.sugarGrams = '80';
  form.recoveredVolumeMl = '1120';

  const result = calculateInfusion(form);

  assert.equal(result.issues.length, 0);
  assert.equal(result.pureAlcoholMl, 420);
  assert.equal(result.baseLiquidsMl, 1000);
  assert.ok(Math.abs(result.fruitWaterMl - 205.8) < 1e-9);
  assert.ok(Math.abs(result.sugarVolumeMl - 80 * SUGAR_DISPLACEMENT_ML_PER_G) < 1e-9);
  const expectedTotal = 1000 + 205.8 + 49.6; // 1255.4
  assert.ok(Math.abs(result.theoreticalTotalMl - expectedTotal) < 1e-9);
  assert.ok(Math.abs(result.estimatedAbv - (420 / expectedTotal) * 100) < 1e-9);
  assert.equal(result.predictedFilterDateIso, '2026-03-30');
  assert.equal(result.hasValidVolume, true);

  // Added sweetness: 80 g / (1255.4 / 1000 L) = 63.7247 g/L -> Doce / Infusão adocicada
  assert.ok(Math.abs(result.addedSweetnessGPerL - 80 / (expectedTotal / 1000)) < 1e-9);
  assert.equal(result.sweetnessProfile, 'Doce / Infusão adocicada');
});

test('calculateInfusion computes added sweetness from both solid sugar and syrups', () => {
  const form = createInitialBatchForm();
  form.liquids = [
    {
      id: 'l1',
      name: 'Cachaça 45%',
      volumeMl: '800',
      abvPercent: '45',
      sugarGPerMl: '0',
    },
    {
      id: 'l2',
      name: 'Xarope simples 1:1',
      volumeMl: '200',
      abvPercent: '0',
      sugarGPerMl: '0,62',
    },
  ];
  form.sugarGrams = '26';
  const result = calculateInfusion(form);

  // syrup sugar = 200 * 0.62 = 124g; solid = 26g; total = 150g
  // V_total = 1000 + 26*0.62 = 1016.12 ml = 1.01612 L
  assert.ok(Math.abs(result.syrupSugarGrams - 124) < 1e-9);
  assert.ok(Math.abs(result.totalAddedSugarGrams - 150) < 1e-9);
  assert.ok(Math.abs(result.addedSweetnessGPerL - 150 / 1.01612) < 1e-6);
  assert.equal(result.sweetnessProfile, 'Perfil licor');

  assert.equal(classifySweetnessProfile(0), 'Seco');
  assert.equal(classifySweetnessProfile(25), 'Levemente adocicado');
  assert.equal(classifySweetnessProfile(30), 'Levemente adocicado');
  assert.equal(classifySweetnessProfile(65), 'Doce / Infusão adocicada');
  assert.equal(classifySweetnessProfile(100), 'Doce / Infusão adocicada');
  assert.equal(classifySweetnessProfile(101), 'Perfil licor');
});

test('calculateReverseAbvAdjustment computes exact dilution and fortification volumes', () => {
  const form = createInitialBatchForm();
  form.liquids = [
    {
      id: 'l1',
      name: 'Cachaça 42%',
      volumeMl: '1000',
      abvPercent: '42',
      sugarGPerMl: '0',
    },
  ];
  const result = calculateInfusion(form); // 1000 ml @ 42%, 420 ml pure ethanol

  // Dilution to 36%: V_add = (420 / 0.36) - 1000 = 166.6667 ml
  const dil = calculateReverseAbvAdjustment(result, '36', '96');
  assert.equal(dil.mode, 'dilute');
  assert.ok(Math.abs(dil.volumeToAddMl - (420 / 0.36 - 1000)) < 1e-6);

  // Fortification to 48% using 96% cereal alcohol:
  // V_add = ((1000 * 0.48) - 420) / ((96 - 48) / 100) = 60 / 0.48 = 125 ml
  const fort = calculateReverseAbvAdjustment(result, '48', '96');
  assert.equal(fort.mode, 'fortify');
  assert.ok(Math.abs(fort.volumeToAddMl - 125) < 1e-6);

  // Invalid fortification when base ABV <= target ABV
  const invalidFort = calculateReverseAbvAdjustment(result, '48', '45');
  assert.equal(invalidFort.mode, 'invalid');
  assert.ok(invalidFort.message && invalidFort.message.includes('maior que a meta'));
});

test('scaleBatchForm multiplies liquids, fruits, sugar and clears recoveredVolumeMl', () => {
  const form = createInitialBatchForm();
  form.liquids = [
    { id: 'l1', name: 'Cachaça 42%', volumeMl: '1000', abvPercent: '42', sugarGPerMl: '0' },
  ];
  form.fruits = [
    {
      id: 'f1',
      botanicalId: 'factory-butia',
      name: 'Butiá',
      weightG: '350',
      usablePulpPercent: '100',
      moisturePercent: '84',
      extractionMode: 'longa_100',
      extractionFactorPercent: '100',
    },
  ];
  form.sugarGrams = '80';
  form.recoveredVolumeMl = '1120';

  const scaled = scaleBatchForm(form, 2);
  assert.equal(scaled.liquids[0].volumeMl, '2000');
  assert.equal(scaled.fruits[0].weightG, '700');
  assert.equal(scaled.sugarGrams, '160');
  assert.equal(scaled.recoveredVolumeMl, '');

  // Half scaling with decimal rounding
  const half = scaleBatchForm(
    { ...form, sugarGrams: '75' },
    0.5
  );
  assert.equal(half.sugarGrams, '37,5');
});

test('calculatePredictedFilterDate handles month/year rollover cleanly', () => {
  assert.equal(calculatePredictedFilterDate('2026-12-20', '20'), '2027-01-09');
  assert.equal(calculatePredictedFilterDate('2026-02-20', '10'), '2026-03-02');
  assert.equal(calculatePredictedFilterDate('', '20'), null);
});

test('calculateInfusion prevents division by zero, negative values, and NaN', () => {
  const form = createInitialBatchForm();
  form.liquids = [
    { id: 'l1', name: 'Cachaça', volumeMl: '-500', abvPercent: '120', sugarGPerMl: '-1' },
  ];
  form.fruits = [
    {
      id: 'f1',
      botanicalId: 'factory-limao',
      name: 'Limão',
      weightG: '-20',
      usablePulpPercent: '150',
      moisturePercent: '89',
      extractionMode: 'longa_100',
      extractionFactorPercent: '100',
    },
  ];
  form.sugarGrams = '-10';
  form.bottleVolumeMl = '0';

  const result = calculateInfusion(form);

  assert.equal(Number.isNaN(result.estimatedAbv), false);
  assert.equal(Number.isNaN(result.addedSweetnessGPerL), false);
  assert.equal(result.hasValidVolume, false);
  assert.equal(result.estimatedAbv, 0);
  assert.ok(result.issues.length >= 6);
});

test('backward compatibility normalizes v1 form & v1 backup JSON without new fields', () => {
  assert.equal(DEFAULT_BOTANICALS.length, 15);
  assert.equal(DEFAULT_BASES.length, 53);
  assert.equal(new Set(DEFAULT_BASES.map((b) => b.id)).size, DEFAULT_BASES.length);
  assert.ok(DEFAULT_BOTANICALS.every((b) => b.defaultUsablePulp === 100));

  const v1Form = normalizeBatchForm({
    batchCode: '99/25',
    liquids: [{ id: 'l1', name: 'Cachaça', volumeMl: '1000', abvPercent: '42' } as never],
    fruits: [
      {
        id: 'f1',
        botanicalId: 'factory-butia',
        name: 'Butiá',
        weightG: '300',
        moisturePercent: '84',
        extractionMode: 'longa_100',
        extractionFactorPercent: '100',
      } as never,
    ],
  });
  assert.equal(v1Form.recipeName, '');
  assert.equal(v1Form.liquids[0].sugarGPerMl, '0');
  assert.equal(v1Form.fruits[0].usablePulpPercent, '100');
  assert.equal(v1Form.benchNotes, '');

  const v1Backup = JSON.stringify({
    version: 1,
    app: 'LAGARTO',
    exportedAt: '2026-03-10T12:00:00.000Z',
    library: [{ id: 'f1', name: 'Butiá', category: 'fruta_fresca', defaultMoisture: 84 }],
    batches: [
      {
        id: 'b1',
        savedAt: '2026-03-10T12:00:00.000Z',
        form: {
          batchCode: '01/26',
          origin: 'Quintal',
          startDate: '2026-03-10',
          macerationDays: '20',
          bottleVolumeMl: '270',
          liquids: [{ id: 'l1', name: 'Cachaça', volumeMl: '1000', abvPercent: '42' }],
          fruits: [],
          sugarGrams: '',
          recoveredVolumeMl: '',
        },
      },
    ],
  });

  const parsed = parseAndValidateBackupJson(v1Backup);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.data.library[0].defaultUsablePulp, 100);
    assert.equal(parsed.data.bases.length, DEFAULT_BASES.length);
    assert.equal(parsed.data.preferences, undefined);
    assert.equal(parsed.data.batches[0].form.recipeName, '');
    assert.equal(parsed.data.batches[0].status, 'macerando');
    assert.equal(parsed.data.batches[0].predictedFilterDateIso, '2026-03-30');
  }
});

test('formatLabelSummaryText includes predicted filter date and added sweetness', () => {
  const form = createInitialBatchForm();
  form.batchCode = '04/26';
  form.origin = 'Feira da Redenção';
  form.startDate = '2026-04-10';
  form.macerationDays = '15';
  form.sugarGrams = '45';
  form.benchNotes = 'Cor âmbar viva';
  const result = calculateInfusion(form);
  const text = formatLabelSummaryText(form, result);

  assert.match(text, /Prev\. para coar: 25\/04\/2026/);
  assert.match(text, /Dulçor adicionado:/);
  assert.match(text, /Notas de bancada: Cor âmbar viva/);
});

test('formatFullSheetText outputs all 4 sections with inputs, balance, sweetness, and yield', () => {
  const form = createInitialBatchForm();
  form.batchCode = '07/26';
  form.origin = 'Pomar da Serra';
  form.startDate = '2026-05-01';
  form.macerationDays = '25';
  form.bottleVolumeMl = '270';
  form.benchNotes = 'Coar em voal duplo';
  form.liquids = [
    {
      id: 'l1',
      name: 'Cachaça branca de alambique 42%',
      volumeMl: '1000',
      abvPercent: '42',
      sugarGPerMl: '0',
    },
    {
      id: 'l2',
      name: 'Xarope simples 1:1',
      volumeMl: '150',
      abvPercent: '0',
      sugarGPerMl: '0,62',
    },
  ];
  form.fruits = [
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
  form.sugarGrams = '30';
  form.recoveredVolumeMl = '1150';

  const result = calculateInfusion(form);
  const sheet = formatFullSheetText(form, result, { statusLabel: 'Filtrado' });

  assert.match(sheet, /1\. IDENTIFICAÇÃO/);
  assert.match(sheet, /Código do lote: 07\/26/);
  assert.match(sheet, /Status: Filtrado/);
  assert.match(sheet, /Data prevista para coar: 26\/05\/2026/);
  assert.match(sheet, /Notas de bancada: Coar em voal duplo/);
  assert.match(sheet, /2\. RECEITA \(ENTRADAS\)/);
  assert.match(sheet, /Xarope simples 1:1: 150 ml · 0% vol\. · açúcar 0,62 g\/ml \(\+93,0 g\)/);
  assert.match(sheet, /Butiá: 350 g · polpa útil 70% · umidade 84%.*água cedida \+205,8 ml/);
  assert.match(sheet, /Açúcar sólido adicionado: 30 g \(deslocamento \+18,6 ml\)/);
  assert.match(sheet, /3\. RESULTADOS E BALANÇO/);
  assert.match(sheet, /Dulçor adicionado:/);
  assert.match(sheet, /4\. FILTRAGEM E ENVASE/);
  assert.match(sheet, /Frascos completos \(270 ml\): 4 frascos/);
});

test('matchesSavedBatchSearch matches code, fruit, base, origin, and bench notes ignoring accents', () => {
  const form = createInitialBatchForm();
  form.batchCode = '08/26';
  form.origin = 'Pátio na Cidade Baixa';
  form.benchNotes = 'Aroma cítrico de bergamota';
  form.liquids = [
    {
      id: 'l1',
      name: 'Cachaça armazenada amburana',
      volumeMl: '1000',
      abvPercent: '40',
      sugarGPerMl: '0',
    },
  ];
  form.fruits = [
    {
      id: 'f1',
      botanicalId: 'factory-butia',
      name: 'Butiá',
      weightG: '300',
      usablePulpPercent: '100',
      moisturePercent: '84',
      extractionMode: 'longa_100',
      extractionFactorPercent: '100',
    },
  ];

  const batch = normalizeSavedBatch({ id: 'b-search', savedAt: '2026-05-01T10:00:00Z', form }, 'b-search');
  assert.ok(batch);
  if (!batch) return;

  assert.equal(matchesSavedBatchSearch(batch, ''), true);
  assert.equal(matchesSavedBatchSearch(batch, '08/26'), true);
  assert.equal(matchesSavedBatchSearch(batch, 'butia'), true);
  assert.equal(matchesSavedBatchSearch(batch, 'AMBURANA'), true);
  assert.equal(matchesSavedBatchSearch(batch, 'patio'), true);
  assert.equal(matchesSavedBatchSearch(batch, 'citrico'), true);
  assert.equal(matchesSavedBatchSearch(batch, 'pitanga'), false);
});

test('formatPtShortDate and getShortSweetnessLabel produce compact bench labels', () => {
  assert.equal(formatPtShortDate('2026-12-20'), '20/12');
  assert.equal(formatPtShortDate('2027-01-09'), '09/01');
  assert.equal(formatPtShortDate(''), '—');
  assert.equal(getShortSweetnessLabel('Seco'), 'Seco');
  assert.equal(getShortSweetnessLabel('Levemente adocicado'), 'Leve');
  assert.equal(getShortSweetnessLabel('Doce / Infusão adocicada'), 'Doce');
  assert.equal(getShortSweetnessLabel('Perfil licor'), 'Licor');
});

test('v1.0 bench preferences customize new batches without mutating defaults and support empty start', () => {
  const defaultForm = createInitialBatchForm();
  assert.equal(defaultForm.bottleVolumeMl, '270');
  assert.equal(defaultForm.liquids.length, 1);
  assert.equal(defaultForm.liquids[0].name, 'Cachaça branca de alambique 42%');
  assert.equal(defaultForm.liquids[0].volumeMl, '1000');

  const ginPrefs = normalizeBenchPreferences({
    brandName: 'Bar do Zé',
    defaultBottleVolumeMl: '500',
    defaultBaseId: 'base-gin',
  });
  const ginForm = createInitialBatchForm(ginPrefs, DEFAULT_BASES);
  assert.equal(ginForm.bottleVolumeMl, '500');
  assert.equal(ginForm.liquids.length, 1);
  assert.equal(ginForm.liquids[0].name, 'Gin');
  assert.equal(ginForm.liquids[0].abvPercent, '43');
  assert.equal(ginForm.liquids[0].volumeMl, '1000');

  const emptyPrefs = normalizeBenchPreferences({
    ...DEFAULT_BENCH_PREFERENCES,
    defaultBaseId: '',
    defaultBottleVolumeMl: '750',
  });
  const emptyForm = createInitialBatchForm(emptyPrefs, DEFAULT_BASES);
  assert.equal(emptyForm.bottleVolumeMl, '750');
  assert.equal(emptyForm.liquids.length, 0);

  assert.equal(resolveBrandName('   '), 'LAGARTO');
  assert.equal(resolveBrandName('Bar da Praça'), 'Bar da Praça');
});

test('mergeMissingFactoryBases appends only missing factory bases without duplicating or overwriting custom items', () => {
  const v1Ids = new Set(V1_NEW_FACTORY_BASES.map((b) => b.id));
  const v2Ids = new Set(V2_NEW_FACTORY_BASES.map((b) => b.id));
  const legacyBases = DEFAULT_BASES.filter((b) => !v1Ids.has(b.id) && !v2Ids.has(b.id)).map((b) =>
    b.id === 'base-cachaca-42' ? { ...b, name: 'Minha Cachaça 42%' } : b
  );
  assert.equal(legacyBases.length, 10);
  const customBase = {
    id: 'custom-amaro',
    name: 'Amaro da Casa',
    category: 'destilado' as const,
    defaultAbv: 28,
    defaultSugarGPerMl: 0.12,
  };
  const merged = mergeMissingFactoryBases([...legacyBases, customBase], V1_NEW_FACTORY_BASES);
  assert.equal(merged.length, 16);
  assert.equal(merged.find((b) => b.id === 'base-cachaca-42')?.name, 'Minha Cachaça 42%');
  assert.ok(merged.some((b) => b.id === 'base-gin' && b.defaultAbv === 43));
  assert.ok(merged.some((b) => b.id === 'base-xarope-mel' && b.defaultSugarGPerMl === 0.47));
  assert.ok(merged.some((b) => b.id === 'custom-amaro'));

  // Re-running merge is idempotent
  const mergedAgain = mergeMissingFactoryBases(merged, V1_NEW_FACTORY_BASES);
  assert.equal(mergedAgain.length, 16);

  // Merging v2 bar catalog appends all 38 new items cleanly without duplicates
  const mergedV2 = mergeMissingFactoryBases(mergedAgain, V2_NEW_FACTORY_BASES);
  assert.equal(mergedV2.length, 54);
  assert.ok(mergedV2.some((b) => b.id === 'base-campari' && b.defaultAbv === 28.5));
  assert.ok(mergedV2.some((b) => b.id === 'base-tequila-blanco' && b.defaultAbv === 38));
  assert.equal(mergeMissingFactoryBases(mergedV2, V2_NEW_FACTORY_BASES).length, 54);
});

test('v1.0 recipeName and custom brandName appear in sheets, search, and v3 backup JSON', () => {
  const form = createInitialBatchForm();
  form.recipeName = 'Butiá com Gengibre';
  form.batchCode = '11/26';
  form.origin = 'Feira local';
  const result = calculateInfusion(form);

  const label = formatLabelSummaryText(form, result, { brandName: 'Bar do Zé' });
  const sheet = formatFullSheetText(form, result, {
    brandName: 'Bar do Zé',
    statusLabel: 'Macerando',
  });

  assert.match(label, /^Bar do Zé — FICHA DE LOTE E RÓTULO/);
  assert.match(label, /Receita: Butiá com Gengibre/);
  assert.match(sheet, /^Bar do Zé — FICHA COMPLETA DE LOTE/);
  assert.match(sheet, /RECEITA: Butiá com Gengibre/);
  assert.match(sheet, /Nome da receita: Butiá com Gengibre/);

  const saved = normalizeSavedBatch({ id: 'b-v1', savedAt: '2026-06-01T10:00:00Z', form }, 'b-v1');
  assert.ok(saved);
  if (saved) {
    assert.equal(matchesSavedBatchSearch(saved, 'gengibre'), true);
    assert.equal(matchesSavedBatchSearch(saved, 'butia com'), true);
  }

  const v3Backup = JSON.stringify({
    version: 3,
    app: 'LAGARTO',
    exportedAt: '2026-06-01T12:00:00.000Z',
    library: DEFAULT_BOTANICALS,
    bases: DEFAULT_BASES,
    batches: saved ? [saved] : [],
    preferences: {
      brandName: 'Bar do Zé',
      defaultBottleVolumeMl: '500',
      defaultBaseId: 'base-rum-branco',
    },
  });
  const parsed = parseAndValidateBackupJson(v3Backup);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.data.preferences?.brandName, 'Bar do Zé');
    assert.equal(parsed.data.preferences?.defaultBottleVolumeMl, '500');
    assert.equal(parsed.data.preferences?.defaultBaseId, 'base-rum-branco');
    assert.equal(parsed.data.batches[0].form.recipeName, 'Butiá com Gengibre');
  }
});



