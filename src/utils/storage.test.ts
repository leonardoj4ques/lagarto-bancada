import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialBatchForm, parseAndValidateBackupJson } from './infusionMath';
import { calculateCmv, createInitialCmvForm } from './cmvMath';
import {
  buildBackupPayload,
  clearCmvDraftFromStorage,
  clearDraftFromStorage,
  loadCmvDraftFromStorage,
  loadCmvSheetsFromStorage,
  loadDraftFromStorage,
  loadUiDensityFromStorage,
  loadUiThemeFromStorage,
  saveBatchesToStorage,
  saveCmvDraftToStorage,
  saveCmvSheetsToStorage,
  saveDraftToStorage,
  saveUiDensityToStorage,
  saveUiThemeToStorage,
} from './storage';

function installMockLocalStorage(options?: { failOnSet?: boolean }) {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string) {
      if (options?.failOnSet) {
        throw new Error('QuotaExceededError');
      }
      store.set(key, String(value));
    },
    removeItem(key: string) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
  };

  Object.defineProperty(globalThis, 'window', {
    value: { localStorage: mockStorage },
    configurable: true,
    writable: true,
  });

  return store;
}

test('draft persistence saves, loads, preserves empty liquids, and clears cleanly', () => {
  installMockLocalStorage();

  assert.equal(loadDraftFromStorage(), null);

  const form = createInitialBatchForm();
  form.recipeName = 'Cachaça de Butiá';
  form.batchCode = '07/26';
  form.sugarGrams = '45';
  form.liquids = [];

  assert.equal(saveDraftToStorage({ form, editingBatchId: 'batch-123' }), true);

  const loaded = loadDraftFromStorage();
  assert.ok(loaded);
  assert.equal(loaded.editingBatchId, 'batch-123');
  assert.equal(loaded.form.recipeName, 'Cachaça de Butiá');
  assert.equal(loaded.form.batchCode, '07/26');
  assert.equal(loaded.form.sugarGrams, '45');
  assert.deepEqual(loaded.form.liquids, []);

  assert.equal(clearDraftFromStorage(), true);
  assert.equal(loadDraftFromStorage(), null);
});

test('loadDraftFromStorage returns null when stored JSON is corrupted', () => {
  const store = installMockLocalStorage();
  store.set('lagarto_bench_draft_v1', '{invalid-json');
  assert.equal(loadDraftFromStorage(), null);
});

test('storage writers return false without throwing when localStorage fails', () => {
  installMockLocalStorage({ failOnSet: true });

  const form = createInitialBatchForm();
  assert.equal(saveDraftToStorage({ form, editingBatchId: null }), false);
  assert.equal(saveBatchesToStorage([]), false);
});

test('UI density preference defaults to auto and persists valid values per device', () => {
  const store = installMockLocalStorage();
  assert.equal(loadUiDensityFromStorage(), 'auto');

  assert.equal(saveUiDensityToStorage('compact'), true);
  assert.equal(loadUiDensityFromStorage(), 'compact');

  assert.equal(saveUiDensityToStorage('comfortable'), true);
  assert.equal(loadUiDensityFromStorage(), 'comfortable');

  store.set('lagarto_ui_density_v1', 'unknown-mode');
  assert.equal(loadUiDensityFromStorage(), 'auto');
});

test('UI theme preference defaults to light and persists valid values', () => {
  const store = installMockLocalStorage();
  assert.equal(loadUiThemeFromStorage(), 'light');

  assert.equal(saveUiThemeToStorage('dark'), true);
  assert.equal(loadUiThemeFromStorage(), 'dark');

  assert.equal(saveUiThemeToStorage('system'), true);
  assert.equal(loadUiThemeFromStorage(), 'system');

  store.set('lagarto_ui_theme_v1', 'neon');
  assert.equal(loadUiThemeFromStorage(), 'light');
});

test('CMV draft and sheets persist cleanly and survive backup JSON round-trip', () => {
  installMockLocalStorage();

  const cmvForm = createInitialCmvForm('drinque');
  cmvForm.name = 'Rabo de Galo Lagarto';
  cmvForm.salePriceBrl = '32';
  cmvForm.ingredients = [
    {
      id: 'ing-1',
      name: 'Cachaça Prata',
      sourceKind: 'base',
      quantity: '50',
      unit: 'ml',
      packagePriceBrl: '48',
      packageSize: '1000',
      lossPercent: '0',
    },
  ];

  assert.equal(saveCmvDraftToStorage({ form: cmvForm, editingSheetId: 'cmv-1' }), true);
  const loadedDraft = loadCmvDraftFromStorage();
  assert.ok(loadedDraft);
  assert.equal(loadedDraft.form.name, 'Rabo de Galo Lagarto');
  assert.equal(loadedDraft.editingSheetId, 'cmv-1');

  assert.equal(clearCmvDraftFromStorage(), true);
  assert.equal(loadCmvDraftFromStorage(), null);

  const calc = calculateCmv(cmvForm);
  const sheet = {
    id: 'cmv-1',
    savedAt: '2026-12-24T10:00:00.000Z',
    form: cmvForm,
    summary: {
      totalBatchCostBrl: calc.totalBatchCostBrl,
      costPerServingBrl: calc.costPerServingBrl,
      salePriceBrl: calc.salePriceBrl,
      cmvPercent: calc.cmvPercent,
      grossProfitBrl: calc.grossProfitBrl,
      suggestedPriceBrl: calc.suggestedPriceBrl,
      healthLabel: calc.healthLabel,
      yieldVolumeMl: calc.yieldVolumeMl,
      costPerLiterBrl: calc.costPerLiterBrl,
    },
  };

  assert.equal(saveCmvSheetsToStorage([sheet]), true);
  const loadedSheets = loadCmvSheetsFromStorage();
  assert.equal(loadedSheets.length, 1);
  assert.equal(loadedSheets[0].form.name, 'Rabo de Galo Lagarto');

  const payload = buildBackupPayload(
    [
      {
        id: 'fruit-1',
        name: 'Caju',
        category: 'fruta_fresca',
        defaultMoisture: 86,
        defaultUsablePulp: 100,
        purchasePriceBrl: 18,
        purchasePackageSize: 1000,
      },
    ],
    [
      {
        id: 'base-1',
        name: 'Cachaça Prata',
        category: 'destilado',
        defaultAbv: 40,
        defaultSugarGPerMl: 0,
        purchasePriceBrl: 48,
        purchasePackageSize: 1000,
      },
    ],
    [],
    undefined,
    loadedSheets
  );

  const parsed = parseAndValidateBackupJson(JSON.stringify(payload));
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.data.library[0].purchasePriceBrl, 18);
    assert.equal(parsed.data.bases[0].purchasePackageSize, 1000);
    assert.equal(parsed.data.cmvSheets?.length, 1);
    assert.equal(parsed.data.cmvSheets?.[0].form.name, 'Rabo de Galo Lagarto');
  }
});

test('Pre-Batch draft and recipes persist cleanly and survive v5 backup round-trip', async () => {
  const storageMod = await import('./storage');
  const pbMod = await import('./preBatchMath');
  installMockLocalStorage();

  const pbForm = pbMod.PRE_BATCH_TEMPLATES[0].build();
  assert.equal(
    storageMod.savePreBatchDraftToStorage({ form: pbForm, editingRecipeId: 'pb-1' }),
    true
  );
  const loadedDraft = storageMod.loadPreBatchDraftFromStorage();
  assert.ok(loadedDraft);
  assert.equal(loadedDraft.form.name, 'Whiskey Sour');
  assert.equal(loadedDraft.editingRecipeId, 'pb-1');
  assert.equal(storageMod.clearPreBatchDraftFromStorage(), true);
  assert.equal(storageMod.loadPreBatchDraftFromStorage(), null);

  const saved = pbMod.buildSavedPreBatchRecipe(pbForm, 'pb-1');
  assert.equal(storageMod.savePreBatchRecipesToStorage([saved]), true);
  const loaded = storageMod.loadPreBatchRecipesFromStorage();
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].form.name, 'Whiskey Sour');

  const payload = storageMod.buildBackupPayload([], [], [], undefined, [], loaded);
  const parsed = storageMod.parseFullBackupJson(JSON.stringify(payload));
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.data.preBatchRecipes?.length, 1);
    assert.equal(parsed.data.preBatchRecipes?.[0].form.name, 'Whiskey Sour');
    assert.equal(parsed.data.preBatchRecipes?.[0].summary.freshCount, 2);
  }
});

test('loadBasesFromStorage merges v2 bar bases once without overwriting custom items or resurrecting deletions', async () => {
  const storageMod = await import('./storage');
  const { DEFAULT_BASES, V2_NEW_FACTORY_BASES } = await import('../data/defaultBases');
  installMockLocalStorage();

  const v2Ids = new Set(V2_NEW_FACTORY_BASES.map((b) => b.id));
  const preV2Bases = DEFAULT_BASES.filter((b) => !v2Ids.has(b.id));
  const customItem = {
    id: 'custom-bar-1',
    name: 'Bourbon de banana da casa',
    category: 'destilado' as const,
    defaultAbv: 38,
    defaultSugarGPerMl: 0,
    purchasePriceBrl: 120,
    purchasePackageSize: 750,
  };
  storageMod.saveBasesToStorage([...preV2Bases, customItem]);
  window.localStorage.setItem('lagarto_bases_v1_catalog_merged', '1');

  const migrated = storageMod.loadBasesFromStorage();
  assert.equal(migrated.length, 54);
  assert.ok(migrated.some((b) => b.id === 'custom-bar-1' && b.purchasePriceBrl === 120));
  assert.ok(migrated.some((b) => b.id === 'base-aperol'));
  assert.ok(migrated.some((b) => b.id === 'base-vinagre-maca'));

  // Deleting an item afterwards should not be resurrected on next load
  const withoutAperol = migrated.filter((b) => b.id !== 'base-aperol');
  storageMod.saveBasesToStorage(withoutAperol);
  const reloaded = storageMod.loadBasesFromStorage();
  assert.equal(reloaded.length, 53);
  assert.equal(reloaded.some((b) => b.id === 'base-aperol'), false);
});

test('workspace selection persists local, personal, and bar modes with safe fallback', async () => {
  const storageMod = await import('./storage');
  const store = installMockLocalStorage();

  assert.deepEqual(storageMod.loadWorkspaceSelectionFromStorage(), { kind: 'local' });

  assert.equal(storageMod.saveWorkspaceSelectionToStorage({ kind: 'personal' }), true);
  assert.deepEqual(storageMod.loadWorkspaceSelectionFromStorage(), { kind: 'personal' });

  assert.equal(storageMod.saveWorkspaceSelectionToStorage({ kind: 'bar', barId: 'bar-42' }), true);
  assert.deepEqual(storageMod.loadWorkspaceSelectionFromStorage(), { kind: 'bar', barId: 'bar-42' });

  store.set('lagarto_workspace_selection_v1', JSON.stringify({ kind: 'bar', barId: '' }));
  assert.deepEqual(storageMod.loadWorkspaceSelectionFromStorage(), { kind: 'local' });

  store.set('lagarto_workspace_selection_v1', '{broken-json');
  assert.deepEqual(storageMod.loadWorkspaceSelectionFromStorage(), { kind: 'local' });
});

test('team workspace CMV permissions restrict bartenders unless allowTeamCmv is enabled', async () => {
  const { canAccessWorkspaceCmv, getUserBarRole } = await import('../types/workspace');
  const barRestricted = {
    id: 'bar-1',
    name: 'Bar Lagarto',
    ownerId: 'uid-owner',
    memberIds: ['uid-owner', 'uid-admin', 'uid-bartender'],
    memberRoles: {
      'uid-owner': 'admin' as const,
      'uid-admin': 'admin' as const,
      'uid-bartender': 'bartender' as const,
    },
    memberNames: {
      'uid-owner': 'Leo',
      'uid-admin': 'Ana',
      'uid-bartender': 'Caio',
    },
    allowTeamCmv: false,
    inviteCode: 'ABCD1234',
  };

  assert.equal(getUserBarRole(barRestricted, 'uid-owner'), 'admin');
  assert.equal(getUserBarRole(barRestricted, 'uid-admin'), 'admin');
  assert.equal(getUserBarRole(barRestricted, 'uid-bartender'), 'bartender');
  assert.equal(getUserBarRole(barRestricted, 'uid-outsider'), null);

  // Local and personal always allow CMV
  assert.equal(canAccessWorkspaceCmv({ kind: 'local' }, null, null), true);
  assert.equal(canAccessWorkspaceCmv({ kind: 'personal' }, null, 'uid-bartender'), true);

  // Restricted bar: owner/admin allowed, bartender denied
  assert.equal(canAccessWorkspaceCmv({ kind: 'bar', barId: 'bar-1' }, barRestricted, 'uid-owner'), true);
  assert.equal(canAccessWorkspaceCmv({ kind: 'bar', barId: 'bar-1' }, barRestricted, 'uid-admin'), true);
  assert.equal(
    canAccessWorkspaceCmv({ kind: 'bar', barId: 'bar-1' }, barRestricted, 'uid-bartender'),
    false
  );
  assert.equal(
    canAccessWorkspaceCmv({ kind: 'bar', barId: 'bar-1' }, barRestricted, 'uid-outsider'),
    false
  );

  // Bar with allowTeamCmv enabled: bartender allowed, outsider still denied
  const barOpenCmv = { ...barRestricted, allowTeamCmv: true };
  assert.equal(
    canAccessWorkspaceCmv({ kind: 'bar', barId: 'bar-1' }, barOpenCmv, 'uid-bartender'),
    true
  );
  assert.equal(
    canAccessWorkspaceCmv({ kind: 'bar', barId: 'bar-1' }, barOpenCmv, 'uid-outsider'),
    false
  );
});

