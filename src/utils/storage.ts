import {
  DEFAULT_BASES,
  DEFAULT_BENCH_PREFERENCES,
  V1_NEW_FACTORY_BASES,
  V2_NEW_FACTORY_BASES,
} from '../data/defaultBases';
import { DEFAULT_BOTANICALS } from '../data/defaultBotanicals';
import type {
  BackupPayload,
  BaseLiquidItem,
  BatchFormState,
  BenchPreferences,
  BotanicalItem,
  CmvRecipeForm,
  PreBatchFormState,
  SavedBatch,
  SavedCmvSheet,
  SavedPreBatchRecipe,
} from '../types/infusion';
import type { ActiveWorkspaceSelection } from '../types/workspace';
import {
  mergeMissingFactoryBases,
  normalizeBaseLiquidItem,
  normalizeBatchForm,
  normalizeBenchPreferences,
  normalizeBotanicalItem,
  normalizeSavedBatch,
  parseAndValidateBackupJson,
} from './infusionMath';
import { normalizeCmvRecipeForm, normalizeSavedCmvSheet } from './cmvMath';
import { normalizePreBatchForm, normalizeSavedPreBatchRecipe } from './preBatchMath';

export interface BenchDraft {
  form: BatchFormState;
  editingBatchId: string | null;
}

export interface CmvDraft {
  form: CmvRecipeForm;
  editingSheetId: string | null;
}

export interface PreBatchDraft {
  form: PreBatchFormState;
  editingRecipeId: string | null;
}

export type UiDensityPreference = 'auto' | 'compact' | 'comfortable';
export type UiThemePreference = 'light' | 'dark' | 'system';

const STORAGE_KEYS = {
  LIBRARY: 'lagarto_botanical_library_v1',
  BASES: 'lagarto_bases_library_v1',
  BASES_V1_MERGED: 'lagarto_bases_v1_catalog_merged',
  BASES_V2_MERGED: 'lagarto_bases_v2_catalog_merged',
  BATCHES: 'lagarto_saved_batches_v1',
  PREFERENCES: 'lagarto_bench_preferences_v1',
  DRAFT: 'lagarto_bench_draft_v1',
  UI_DENSITY: 'lagarto_ui_density_v1',
  UI_THEME: 'lagarto_ui_theme_v1',
  CMV_SHEETS: 'lagarto_cmv_sheets_v1',
  CMV_DRAFT: 'lagarto_cmv_draft_v1',
  PREBATCH_RECIPES: 'lagarto_prebatch_recipes_v1',
  PREBATCH_DRAFT: 'lagarto_prebatch_draft_v1',
  WORKSPACE_SELECTION: 'lagarto_workspace_selection_v1',
} as const;

export function loadUiDensityFromStorage(): UiDensityPreference {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.UI_DENSITY);
    if (raw === 'compact' || raw === 'comfortable' || raw === 'auto') {
      return raw;
    }
    return 'auto';
  } catch {
    return 'auto';
  }
}

export function saveUiDensityToStorage(density: UiDensityPreference): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEYS.UI_DENSITY, density);
    return true;
  } catch {
    return false;
  }
}

export function loadUiThemeFromStorage(): UiThemePreference {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.UI_THEME);
    if (raw === 'light' || raw === 'dark' || raw === 'system') {
      return raw;
    }
    return 'light';
  } catch {
    return 'light';
  }
}

export function saveUiThemeToStorage(theme: UiThemePreference): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEYS.UI_THEME, theme);
    return true;
  } catch {
    return false;
  }
}

export function loadCmvSheetsFromStorage(): SavedCmvSheet[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.CMV_SHEETS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const normalized: SavedCmvSheet[] = [];
    parsed.forEach((item, idx) => {
      const norm = normalizeSavedCmvSheet(item, `stored-cmv-${idx + 1}`);
      if (norm) normalized.push(norm);
    });
    return normalized;
  } catch {
    return [];
  }
}

export function saveCmvSheetsToStorage(sheets: SavedCmvSheet[]): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEYS.CMV_SHEETS, JSON.stringify(sheets));
    return true;
  } catch {
    return false;
  }
}

export function loadCmvDraftFromStorage(): CmvDraft | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.CMV_DRAFT);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const rec = parsed as Record<string, unknown>;
    if (!rec.form || typeof rec.form !== 'object') return null;

    const editingSheetId =
      typeof rec.editingSheetId === 'string' && rec.editingSheetId.trim()
        ? rec.editingSheetId.trim()
        : null;

    return {
      form: normalizeCmvRecipeForm(rec.form),
      editingSheetId,
    };
  } catch {
    return null;
  }
}

export function saveCmvDraftToStorage(draft: CmvDraft): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEYS.CMV_DRAFT, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function clearCmvDraftFromStorage(): boolean {
  try {
    window.localStorage.removeItem(STORAGE_KEYS.CMV_DRAFT);
    return true;
  } catch {
    return false;
  }
}

export function loadDraftFromStorage(): BenchDraft | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.DRAFT);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const rec = parsed as Record<string, unknown>;
    if (!rec.form || typeof rec.form !== 'object') return null;

    const rawForm = rec.form as Partial<BatchFormState>;
    const normalizedForm = normalizeBatchForm(rawForm);
    // Preserve intentionally empty liquids list when user starts empty or removes all bases
    if (Array.isArray(rawForm.liquids) && rawForm.liquids.length === 0) {
      normalizedForm.liquids = [];
    }

    const editingBatchId =
      typeof rec.editingBatchId === 'string' && rec.editingBatchId.trim()
        ? rec.editingBatchId.trim()
        : null;

    return {
      form: normalizedForm,
      editingBatchId,
    };
  } catch {
    return null;
  }
}

export function saveDraftToStorage(draft: BenchDraft): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEYS.DRAFT, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function clearDraftFromStorage(): boolean {
  try {
    window.localStorage.removeItem(STORAGE_KEYS.DRAFT);
    return true;
  } catch {
    return false;
  }
}

export function loadPreferencesFromStorage(): BenchPreferences {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.PREFERENCES);
    if (!raw) {
      return { ...DEFAULT_BENCH_PREFERENCES };
    }
    return normalizeBenchPreferences(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_BENCH_PREFERENCES };
  }
}

export function savePreferencesToStorage(prefs: BenchPreferences): boolean {
  try {
    window.localStorage.setItem(
      STORAGE_KEYS.PREFERENCES,
      JSON.stringify(normalizeBenchPreferences(prefs))
    );
    return true;
  } catch {
    return false;
  }
}

export function loadLibraryFromStorage(): BotanicalItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.LIBRARY);
    if (!raw) {
      saveLibraryToStorage(DEFAULT_BOTANICALS);
      return [...DEFAULT_BOTANICALS];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [...DEFAULT_BOTANICALS];
    }
    const normalized: BotanicalItem[] = [];
    parsed.forEach((item, idx) => {
      const norm = normalizeBotanicalItem(item, `stored-fruit-${idx + 1}`);
      if (norm) normalized.push(norm);
    });
    return normalized;
  } catch {
    return [...DEFAULT_BOTANICALS];
  }
}

export function saveLibraryToStorage(items: BotanicalItem[]): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEYS.LIBRARY, JSON.stringify(items));
    return true;
  } catch {
    return false;
  }
}

export function loadBasesFromStorage(): BaseLiquidItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.BASES);
    if (!raw) {
      saveBasesToStorage(DEFAULT_BASES);
      try {
        window.localStorage.setItem(STORAGE_KEYS.BASES_V1_MERGED, '1');
        window.localStorage.setItem(STORAGE_KEYS.BASES_V2_MERGED, '1');
      } catch {
        // ignore
      }
      return [...DEFAULT_BASES];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [...DEFAULT_BASES];
    }
    const normalized: BaseLiquidItem[] = [];
    parsed.forEach((item, idx) => {
      const norm = normalizeBaseLiquidItem(item, `stored-base-${idx + 1}`);
      if (norm) normalized.push(norm);
    });

    // Safe one-time catalog migrations so existing users receive new factory bases
    // without losing custom bases or resurrecting bases intentionally deleted afterwards.
    let current = normalized;
    let changed = false;

    const alreadyMergedV1 = window.localStorage.getItem(STORAGE_KEYS.BASES_V1_MERGED) === '1';
    if (!alreadyMergedV1) {
      current = mergeMissingFactoryBases(current, V1_NEW_FACTORY_BASES);
      changed = true;
      try {
        window.localStorage.setItem(STORAGE_KEYS.BASES_V1_MERGED, '1');
      } catch {
        // ignore
      }
    }

    const alreadyMergedV2 = window.localStorage.getItem(STORAGE_KEYS.BASES_V2_MERGED) === '1';
    if (!alreadyMergedV2) {
      current = mergeMissingFactoryBases(current, V2_NEW_FACTORY_BASES);
      changed = true;
      try {
        window.localStorage.setItem(STORAGE_KEYS.BASES_V2_MERGED, '1');
      } catch {
        // ignore
      }
    }

    if (changed) {
      saveBasesToStorage(current);
    }

    return current;
  } catch {
    return [...DEFAULT_BASES];
  }
}

export function saveBasesToStorage(items: BaseLiquidItem[]): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEYS.BASES, JSON.stringify(items));
    return true;
  } catch {
    return false;
  }
}

export function loadBatchesFromStorage(): SavedBatch[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.BATCHES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const normalized: SavedBatch[] = [];
    parsed.forEach((item, idx) => {
      const norm = normalizeSavedBatch(item, `stored-batch-${idx + 1}`);
      if (norm) normalized.push(norm);
    });
    return normalized;
  } catch {
    return [];
  }
}

export function saveBatchesToStorage(batches: SavedBatch[]): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEYS.BATCHES, JSON.stringify(batches));
    return true;
  } catch {
    return false;
  }
}

export function loadPreBatchRecipesFromStorage(): SavedPreBatchRecipe[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.PREBATCH_RECIPES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const normalized: SavedPreBatchRecipe[] = [];
    parsed.forEach((item, idx) => {
      const norm = normalizeSavedPreBatchRecipe(item, `stored-pb-${idx + 1}`);
      if (norm) normalized.push(norm);
    });
    return normalized;
  } catch {
    return [];
  }
}

export function savePreBatchRecipesToStorage(recipes: SavedPreBatchRecipe[]): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEYS.PREBATCH_RECIPES, JSON.stringify(recipes));
    return true;
  } catch {
    return false;
  }
}

export function loadPreBatchDraftFromStorage(): PreBatchDraft | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.PREBATCH_DRAFT);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const rec = parsed as Record<string, unknown>;
    if (!rec.form || typeof rec.form !== 'object') return null;

    const editingRecipeId =
      typeof rec.editingRecipeId === 'string' && rec.editingRecipeId.trim()
        ? rec.editingRecipeId.trim()
        : null;

    const form = normalizePreBatchForm(rec.form);
    const isUntouchedLegacyExample =
      editingRecipeId === null &&
      form.name.trim() === '' &&
      form.glass.trim() === '' &&
      form.ice.trim() === '' &&
      form.garnish.trim() === '' &&
      form.notes.trim() === '' &&
      form.ingredients.length === 3 &&
      form.ingredients[0]?.id === 'pb-init-1' &&
      form.ingredients[1]?.id === 'pb-init-2' &&
      form.ingredients[2]?.id === 'pb-init-3';

    if (isUntouchedLegacyExample) {
      return null;
    }

    return {
      form,
      editingRecipeId,
    };
  } catch {
    return null;
  }
}

export function savePreBatchDraftToStorage(draft: PreBatchDraft): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEYS.PREBATCH_DRAFT, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function clearPreBatchDraftFromStorage(): boolean {
  try {
    window.localStorage.removeItem(STORAGE_KEYS.PREBATCH_DRAFT);
    return true;
  } catch {
    return false;
  }
}

export function buildBackupPayload(
  library: BotanicalItem[],
  bases: BaseLiquidItem[],
  batches: SavedBatch[],
  preferences?: BenchPreferences,
  cmvSheets?: SavedCmvSheet[],
  preBatchRecipes?: SavedPreBatchRecipe[]
): BackupPayload {
  return {
    version: 5,
    app: 'LAGARTO',
    exportedAt: new Date().toISOString(),
    library,
    bases,
    batches,
    ...(preferences ? { preferences: normalizeBenchPreferences(preferences) } : {}),
    ...(cmvSheets ? { cmvSheets } : {}),
    ...(preBatchRecipes ? { preBatchRecipes } : {}),
  };
}

export function parseFullBackupJson(rawJson: string):
  | { ok: true; data: BackupPayload }
  | { ok: false; error: string } {
  const baseResult = parseAndValidateBackupJson(rawJson);
  if (!baseResult.ok) return baseResult;

  try {
    const raw = JSON.parse(rawJson) as Record<string, unknown>;
    if (Array.isArray(raw.preBatchRecipes)) {
      const sanitizedPreBatch: SavedPreBatchRecipe[] = [];
      raw.preBatchRecipes.forEach((item, idx) => {
        const norm = normalizeSavedPreBatchRecipe(item, `pb-imp-${idx + 1}`);
        if (norm) sanitizedPreBatch.push(norm);
      });
      return {
        ok: true,
        data: {
          ...baseResult.data,
          preBatchRecipes: sanitizedPreBatch,
        },
      };
    }
  } catch {
    // baseResult already parsed JSON
  }

  return baseResult;
}

export function loadWorkspaceSelectionFromStorage(): ActiveWorkspaceSelection {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.WORKSPACE_SELECTION);
    if (!raw) return { kind: 'local' };
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (parsed.kind === 'personal') return { kind: 'personal' };
    if (parsed.kind === 'bar' && typeof parsed.barId === 'string' && parsed.barId.trim()) {
      return { kind: 'bar', barId: parsed.barId.trim() };
    }
    return { kind: 'local' };
  } catch {
    return { kind: 'local' };
  }
}

export function saveWorkspaceSelectionToStorage(selection: ActiveWorkspaceSelection): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEYS.WORKSPACE_SELECTION, JSON.stringify(selection));
    return true;
  } catch {
    return false;
  }
}
