import { DEFAULT_BASES, DEFAULT_BENCH_PREFERENCES } from '../data/defaultBases';
import type {
  BackupPayload,
  BaseLiquidCategory,
  BaseLiquidItem,
  BatchFormState,
  BatchStatus,
  BenchPreferences,
  BotanicalCategory,
  BotanicalItem,
  CalculationResult,
  ExtractionModeId,
  FruitEntry,
  LiquidEntry,
  ReverseAbvAdjustment,
  SavedBatch,
  SavedCmvSheet,
  SweetnessProfileLabel,
  ValidationIssue,
} from '../types/infusion';
import { normalizeSavedCmvSheet } from './cmvMath';

export const SUGAR_DISPLACEMENT_ML_PER_G = 0.62;

/**
 * Parses a decimal string accepting both Brazilian comma and dot separators.
 * Returns null if empty/whitespace, NaN if non-numeric.
 */
export function parseLocaleNumber(raw: string | number | undefined | null): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : Number.NaN;
  }
  if (raw === undefined || raw === null) return null;
  const trimmed = String(raw).trim();
  if (trimmed === '') return null;
  const normalized = trimmed.replace(',', '.');
  if (!/^-?\d*(\.\d+)?$/.test(normalized) || normalized === '-' || normalized === '.') {
    return Number.NaN;
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

export function formatPtNumber(value: number, decimals = 1): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe.toLocaleString('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/**
 * Formats a scaled numeric value cleanly for form inputs:
 * rounds to 1 decimal place and omits ".0" when exact integer.
 */
export function formatScaledInputValue(value: number): string {
  if (!Number.isFinite(value) || value < 0) return '0';
  const rounded = Math.round(value * 10) / 10;
  if (Number.isInteger(rounded)) {
    return String(rounded);
  }
  return rounded.toFixed(1).replace('.', ',');
}

export function formatPtDate(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function formatPtShortDate(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}`;
}

/**
 * Adds integer days to an ISO date string (YYYY-MM-DD) using UTC calendar math
 * to prevent local timezone or DST off-by-one shifts.
 */
export function calculatePredictedFilterDate(
  startDateIso: string,
  macerationDaysRaw: string | number
): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((startDateIso || '').trim());
  if (!match) return null;
  const days = parseLocaleNumber(macerationDaysRaw);
  if (days === null || Number.isNaN(days) || days < 0) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utcMs = Date.UTC(year, month - 1, day + Math.round(days));
  const dt = new Date(utcMs);
  if (Number.isNaN(dt.getTime())) return null;

  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function classifySweetnessProfile(gPerL: number): SweetnessProfileLabel {
  const safe = Number.isFinite(gPerL) && gPerL > 0 ? gPerL : 0;
  if (safe === 0) return 'Seco';
  if (safe <= 30) return 'Levemente adocicado';
  if (safe <= 100) return 'Doce / Infusão adocicada';
  return 'Perfil licor';
}

export function getShortSweetnessLabel(profile: SweetnessProfileLabel): string {
  if (profile === 'Seco') return 'Seco';
  if (profile === 'Levemente adocicado') return 'Leve';
  if (profile === 'Doce / Infusão adocicada') return 'Doce';
  return 'Licor';
}

export function resolveBrandName(brandName?: string | null): string {
  const cleaned = typeof brandName === 'string' ? brandName.trim() : '';
  return cleaned || DEFAULT_BENCH_PREFERENCES.brandName;
}

export function normalizeBenchPreferences(raw: unknown): BenchPreferences {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_BENCH_PREFERENCES };
  }
  const rec = raw as Record<string, unknown>;
  const brandName = resolveBrandName(typeof rec.brandName === 'string' ? rec.brandName : undefined);

  const rawBottle =
    rec.defaultBottleVolumeMl !== undefined && rec.defaultBottleVolumeMl !== null
      ? String(rec.defaultBottleVolumeMl).trim()
      : '';
  const parsedBottle = parseLocaleNumber(rawBottle);
  const defaultBottleVolumeMl =
    parsedBottle !== null && !Number.isNaN(parsedBottle) && parsedBottle > 0
      ? rawBottle
      : DEFAULT_BENCH_PREFERENCES.defaultBottleVolumeMl;

  const defaultBaseId =
    typeof rec.defaultBaseId === 'string'
      ? rec.defaultBaseId.trim()
      : DEFAULT_BENCH_PREFERENCES.defaultBaseId;

  return {
    brandName,
    defaultBottleVolumeMl,
    defaultBaseId,
  };
}

/**
 * Safely merges new factory bases by ID into an existing base library
 * without overwriting user edits or duplicating existing IDs.
 */
export function mergeMissingFactoryBases(
  existingBases: BaseLiquidItem[],
  factoryBasesToMerge: BaseLiquidItem[]
): BaseLiquidItem[] {
  const existingIds = new Set(existingBases.map((b) => b.id));
  const missing = factoryBasesToMerge.filter((b) => !existingIds.has(b.id));
  if (missing.length === 0) return existingBases;
  return [...existingBases, ...missing];
}

export function createInitialBatchForm(
  preferences?: BenchPreferences,
  bases?: BaseLiquidItem[]
): BatchFormState {
  const prefs = preferences ? normalizeBenchPreferences(preferences) : DEFAULT_BENCH_PREFERENCES;
  const catalog = bases && bases.length > 0 ? bases : DEFAULT_BASES;

  let initialLiquids: LiquidEntry[] = [];
  if (prefs.defaultBaseId !== '') {
    const chosen =
      catalog.find((b) => b.id === prefs.defaultBaseId) ??
      DEFAULT_BASES.find((b) => b.id === prefs.defaultBaseId) ??
      catalog.find((b) => b.id === DEFAULT_BENCH_PREFERENCES.defaultBaseId) ??
      catalog[0];

    if (chosen) {
      initialLiquids = [
        {
          id: 'liquid-initial-1',
          baseId: chosen.id,
          name: chosen.name,
          volumeMl: '1000',
          abvPercent: String(chosen.defaultAbv).replace('.', ','),
          sugarGPerMl: String(chosen.defaultSugarGPerMl ?? 0).replace('.', ','),
        },
      ];
    }
  }

  return {
    recipeName: '',
    batchCode: '',
    origin: '',
    startDate: getTodayIsoDate(),
    macerationDays: '20',
    bottleVolumeMl: prefs.defaultBottleVolumeMl,
    benchNotes: '',
    liquids: initialLiquids,
    fruits: [],
    sugarGrams: '',
    recoveredVolumeMl: '',
  };
}

/**
 * Ensures older v1/v2 BatchFormState objects loaded from localStorage or JSON backups
 * receive safe default values for all newly added fields.
 */
export function normalizeBatchForm(raw: Partial<BatchFormState> | undefined): BatchFormState {
  const fallback = createInitialBatchForm();
  if (!raw || typeof raw !== 'object') return fallback;

  const liquids: LiquidEntry[] = Array.isArray(raw.liquids)
    ? raw.liquids.map((l, idx) => ({
        id: typeof l?.id === 'string' && l.id ? l.id : `liq-norm-${idx + 1}`,
        baseId: typeof l?.baseId === 'string' ? l.baseId : undefined,
        name: typeof l?.name === 'string' ? l.name : '',
        volumeMl: l?.volumeMl !== undefined && l?.volumeMl !== null ? String(l.volumeMl) : '',
        abvPercent:
          l?.abvPercent !== undefined && l?.abvPercent !== null ? String(l.abvPercent) : '0',
        sugarGPerMl:
          l?.sugarGPerMl !== undefined && l?.sugarGPerMl !== null && String(l.sugarGPerMl) !== ''
            ? String(l.sugarGPerMl)
            : '0',
      }))
    : fallback.liquids;

  const fruits: FruitEntry[] = Array.isArray(raw.fruits)
    ? raw.fruits.map((f, idx) => ({
        id: typeof f?.id === 'string' && f.id ? f.id : `fruit-norm-${idx + 1}`,
        botanicalId: typeof f?.botanicalId === 'string' ? f.botanicalId : '',
        name: typeof f?.name === 'string' ? f.name : '',
        weightG: f?.weightG !== undefined && f?.weightG !== null ? String(f.weightG) : '',
        usablePulpPercent:
          f?.usablePulpPercent !== undefined &&
          f?.usablePulpPercent !== null &&
          String(f.usablePulpPercent) !== ''
            ? String(f.usablePulpPercent)
            : '100',
        moisturePercent:
          f?.moisturePercent !== undefined && f?.moisturePercent !== null
            ? String(f.moisturePercent)
            : '0',
        extractionMode: f?.extractionMode ?? 'longa_100',
        extractionFactorPercent:
          f?.extractionFactorPercent !== undefined && f?.extractionFactorPercent !== null
            ? String(f.extractionFactorPercent)
            : '100',
      }))
    : [];

  return {
    recipeName: typeof raw.recipeName === 'string' ? raw.recipeName : '',
    batchCode: typeof raw.batchCode === 'string' ? raw.batchCode : '',
    origin: typeof raw.origin === 'string' ? raw.origin : '',
    startDate: typeof raw.startDate === 'string' ? raw.startDate : fallback.startDate,
    macerationDays:
      raw.macerationDays !== undefined && raw.macerationDays !== null
        ? String(raw.macerationDays)
        : '',
    bottleVolumeMl:
      raw.bottleVolumeMl !== undefined && raw.bottleVolumeMl !== null
        ? String(raw.bottleVolumeMl)
        : '270',
    benchNotes: typeof raw.benchNotes === 'string' ? raw.benchNotes : '',
    liquids: liquids.length > 0 ? liquids : fallback.liquids,
    fruits,
    sugarGrams:
      raw.sugarGrams !== undefined && raw.sugarGrams !== null ? String(raw.sugarGrams) : '',
    recoveredVolumeMl:
      raw.recoveredVolumeMl !== undefined && raw.recoveredVolumeMl !== null
        ? String(raw.recoveredVolumeMl)
        : '',
  };
}

/**
 * Deterministic client-side volume balance & sweetness calculator for artisanal cachaça infusions.
 *
 * Exact formulas:
 * - V_alcool_puro = sum(Volume_liquido_i * (ABV_liquido_i / 100))
 * - V_agua_frutas = sum(Peso_fruta_j * (Polpa_util_j / 100) * (Umidade_j / 100) * (Fator_extracao_j / 100))
 * - V_acucar = Massa_acucar_g * 0.62
 * - V_total_teorico = sum(Volume_liquido_i) + V_agua_frutas + V_acucar
 * - ABV_estimado = (V_alcool_puro / V_total_teorico) * 100
 * - M_acucar_xaropes = sum(Volume_liquido_i * Acucar_g_por_ml_i)
 * - M_acucar_total = Massa_acucar_solido_g + M_acucar_xaropes
 * - Dulcor_gL = M_acucar_total / (V_total_teorico / 1000)
 */
export function calculateInfusion(form: BatchFormState): CalculationResult {
  const issues: ValidationIssue[] = [];

  let pureAlcoholMl = 0;
  let baseLiquidsMl = 0;
  let syrupSugarGrams = 0;

  form.liquids.forEach((liq, idx) => {
    const label = liq.name.trim() || `Líquido ${idx + 1}`;
    const vol = parseLocaleNumber(liq.volumeMl);
    const abv = parseLocaleNumber(liq.abvPercent);
    const sugarGPerMl = parseLocaleNumber(liq.sugarGPerMl ?? '0');

    let safeVol = 0;
    if (vol !== null) {
      if (Number.isNaN(vol)) {
        issues.push({
          field: `liquid-${liq.id}-volume`,
          message: `Volume inválido em "${label}".`,
          severity: 'error',
        });
      } else if (vol < 0) {
        issues.push({
          field: `liquid-${liq.id}-volume`,
          message: `Volume de "${label}" não pode ser negativo.`,
          severity: 'error',
        });
      } else {
        safeVol = vol;
      }
    }

    let safeAbv = 0;
    if (abv !== null) {
      if (Number.isNaN(abv)) {
        issues.push({
          field: `liquid-${liq.id}-abv`,
          message: `Teor alcoólico inválido em "${label}".`,
          severity: 'error',
        });
      } else if (abv < 0 || abv > 100) {
        issues.push({
          field: `liquid-${liq.id}-abv`,
          message: `Teor alcoólico de "${label}" deve ficar entre 0% e 100%.`,
          severity: 'error',
        });
        safeAbv = Math.max(0, Math.min(100, abv));
      } else {
        safeAbv = abv;
      }
    }

    let safeSugarGPerMl = 0;
    if (sugarGPerMl !== null) {
      if (Number.isNaN(sugarGPerMl)) {
        issues.push({
          field: `liquid-${liq.id}-sugar`,
          message: `Açúcar (g/ml) inválido em "${label}".`,
          severity: 'error',
        });
      } else if (sugarGPerMl < 0) {
        issues.push({
          field: `liquid-${liq.id}-sugar`,
          message: `Açúcar (g/ml) de "${label}" não pode ser negativo.`,
          severity: 'error',
        });
      } else {
        safeSugarGPerMl = sugarGPerMl;
      }
    }

    baseLiquidsMl += safeVol;
    pureAlcoholMl += safeVol * (safeAbv / 100);
    syrupSugarGrams += safeVol * safeSugarGPerMl;
  });

  let fruitWaterMl = 0;
  form.fruits.forEach((fruit, idx) => {
    const label = fruit.name.trim() || `Botânico ${idx + 1}`;
    const weight = parseLocaleNumber(fruit.weightG);
    const pulpRaw =
      fruit.usablePulpPercent === undefined || fruit.usablePulpPercent === ''
        ? 100
        : parseLocaleNumber(fruit.usablePulpPercent);
    const moisture = parseLocaleNumber(fruit.moisturePercent);
    const extraction = parseLocaleNumber(fruit.extractionFactorPercent);

    let safeWeight = 0;
    if (weight !== null) {
      if (Number.isNaN(weight)) {
        issues.push({
          field: `fruit-${fruit.id}-weight`,
          message: `Peso inválido em "${label}".`,
          severity: 'error',
        });
      } else if (weight < 0) {
        issues.push({
          field: `fruit-${fruit.id}-weight`,
          message: `Peso de "${label}" não pode ser negativo.`,
          severity: 'error',
        });
      } else {
        safeWeight = weight;
      }
    }

    let safePulp = 100;
    if (pulpRaw !== null) {
      if (Number.isNaN(pulpRaw)) {
        issues.push({
          field: `fruit-${fruit.id}-pulp`,
          message: `Polpa útil (%) inválida em "${label}".`,
          severity: 'error',
        });
        safePulp = 0;
      } else if (pulpRaw < 0 || pulpRaw > 100) {
        issues.push({
          field: `fruit-${fruit.id}-pulp`,
          message: `Polpa útil de "${label}" deve ficar entre 0% e 100%.`,
          severity: 'error',
        });
        safePulp = Math.max(0, Math.min(100, pulpRaw));
      } else {
        safePulp = pulpRaw;
      }
    }

    let safeMoisture = 0;
    if (moisture !== null) {
      if (Number.isNaN(moisture)) {
        issues.push({
          field: `fruit-${fruit.id}-moisture`,
          message: `Umidade inválida em "${label}".`,
          severity: 'error',
        });
      } else if (moisture < 0 || moisture > 100) {
        issues.push({
          field: `fruit-${fruit.id}-moisture`,
          message: `Umidade de "${label}" deve ficar entre 0% e 100%.`,
          severity: 'error',
        });
        safeMoisture = Math.max(0, Math.min(100, moisture));
      } else {
        safeMoisture = moisture;
      }
    }

    let safeExtraction = 0;
    if (extraction !== null) {
      if (Number.isNaN(extraction)) {
        issues.push({
          field: `fruit-${fruit.id}-extraction`,
          message: `Fator de extração inválido em "${label}".`,
          severity: 'error',
        });
      } else if (extraction < 0 || extraction > 100) {
        issues.push({
          field: `fruit-${fruit.id}-extraction`,
          message: `Fator de extração de "${label}" deve ficar entre 0% e 100%.`,
          severity: 'error',
        });
        safeExtraction = Math.max(0, Math.min(100, extraction));
      } else {
        safeExtraction = extraction;
      }
    }

    fruitWaterMl +=
      safeWeight * (safePulp / 100) * (safeMoisture / 100) * (safeExtraction / 100);
  });

  // Solid sugar displacement
  const sugarParsed = parseLocaleNumber(form.sugarGrams);
  let safeSugarG = 0;
  if (sugarParsed !== null) {
    if (Number.isNaN(sugarParsed)) {
      issues.push({
        field: 'sugarGrams',
        message: 'Massa de açúcar inválida.',
        severity: 'error',
      });
    } else if (sugarParsed < 0) {
      issues.push({
        field: 'sugarGrams',
        message: 'Massa de açúcar não pode ser negativa.',
        severity: 'error',
      });
    } else {
      safeSugarG = sugarParsed;
    }
  }
  const sugarVolumeMl = safeSugarG * SUGAR_DISPLACEMENT_ML_PER_G;

  // Maceration days validation
  const macerationParsed = parseLocaleNumber(form.macerationDays);
  if (macerationParsed !== null && (Number.isNaN(macerationParsed) || macerationParsed < 0)) {
    issues.push({
      field: 'macerationDays',
      message: 'Tempo de maceração não pode ser negativo.',
      severity: 'error',
    });
  }

  // Bottle volume validation
  const bottleParsed = parseLocaleNumber(form.bottleVolumeMl);
  let safeBottleMl = 0;
  if (bottleParsed !== null) {
    if (Number.isNaN(bottleParsed) || bottleParsed <= 0) {
      issues.push({
        field: 'bottleVolumeMl',
        message: 'Volume útil do frasco deve ser maior que zero.',
        severity: 'error',
      });
    } else {
      safeBottleMl = bottleParsed;
    }
  }

  const theoreticalTotalMl = baseLiquidsMl + fruitWaterMl + sugarVolumeMl;
  const hasValidVolume = theoreticalTotalMl > 0;
  const rawAbv = hasValidVolume ? (pureAlcoholMl / theoreticalTotalMl) * 100 : 0;
  const estimatedAbv = Number.isFinite(rawAbv) ? Math.max(0, Math.min(100, rawAbv)) : 0;
  const roundedAbv = Math.round(estimatedAbv);

  // Added sweetness (g/L)
  const totalAddedSugarGrams = safeSugarG + syrupSugarGrams;
  const rawSweetnessGPerL =
    hasValidVolume && theoreticalTotalMl > 0
      ? totalAddedSugarGrams / (theoreticalTotalMl / 1000)
      : 0;
  const addedSweetnessGPerL = Number.isFinite(rawSweetnessGPerL)
    ? Math.max(0, rawSweetnessGPerL)
    : 0;
  const sweetnessProfile = classifySweetnessProfile(addedSweetnessGPerL);

  const predictedFilterDateIso = calculatePredictedFilterDate(
    form.startDate,
    form.macerationDays
  );

  // Filtration & real yield
  let yieldStats: CalculationResult['yieldStats'] = null;
  const recoveredParsed = parseLocaleNumber(form.recoveredVolumeMl);
  if (recoveredParsed !== null) {
    if (Number.isNaN(recoveredParsed)) {
      issues.push({
        field: 'recoveredVolumeMl',
        message: 'Volume real recuperado inválido.',
        severity: 'error',
      });
    } else if (recoveredParsed < 0) {
      issues.push({
        field: 'recoveredVolumeMl',
        message: 'Volume real recuperado não pode ser negativo.',
        severity: 'error',
      });
    } else if (recoveredParsed > 0) {
      const exceedsTheoretical = hasValidVolume && recoveredParsed > theoreticalTotalMl;
      if (exceedsTheoretical) {
        issues.push({
          field: 'recoveredVolumeMl',
          message:
            'Volume recuperado maior que o volume teórico total. Revise os volumes ou pesos informados.',
          severity: 'warning',
        });
      }
      const pomaceLossMl = hasValidVolume ? Math.max(0, theoreticalTotalMl - recoveredParsed) : 0;
      const pomaceLossPercent =
        hasValidVolume && theoreticalTotalMl > 0 ? (pomaceLossMl / theoreticalTotalMl) * 100 : 0;

      const fullBottles = safeBottleMl > 0 ? Math.floor(recoveredParsed / safeBottleMl) : 0;
      const remainderMl =
        safeBottleMl > 0
          ? Math.max(0, recoveredParsed - fullBottles * safeBottleMl)
          : recoveredParsed;

      yieldStats = {
        recoveredVolumeMl: recoveredParsed,
        pomaceLossMl,
        pomaceLossPercent,
        exceedsTheoretical,
        bottleVolumeMl: safeBottleMl,
        fullBottles,
        remainderMl,
      };
    }
  }

  return {
    pureAlcoholMl,
    baseLiquidsMl,
    fruitWaterMl,
    sugarVolumeMl,
    theoreticalTotalMl,
    estimatedAbv,
    roundedAbv,
    hasValidVolume,
    syrupSugarGrams,
    solidSugarGrams: safeSugarG,
    totalAddedSugarGrams,
    addedSweetnessGPerL,
    sweetnessProfile,
    predictedFilterDateIso,
    yieldStats,
    issues,
  };
}

/**
 * Reverse ABV calculator to dilute (0% liquid) or fortify (higher-ABV base) to a target ABV.
 */
export function calculateReverseAbvAdjustment(
  result: CalculationResult,
  targetAbvRaw: string | number,
  fortifyBaseAbvRaw: string | number
): ReverseAbvAdjustment {
  if (!result.hasValidVolume || result.theoreticalTotalMl <= 0) {
    return {
      mode: 'invalid',
      volumeToAddMl: 0,
      message: 'Informe ao menos um líquido com volume válido para calcular o ajuste.',
    };
  }

  const targetAbv = parseLocaleNumber(targetAbvRaw);
  if (targetAbv === null) {
    return { mode: 'none', volumeToAddMl: 0 };
  }
  if (Number.isNaN(targetAbv) || targetAbv <= 0 || targetAbv >= 100) {
    return {
      mode: 'invalid',
      volumeToAddMl: 0,
      message: 'Informe um teor alcoólico alvo válido entre 0,1% e 99,9% vol.',
    };
  }

  const diff = result.estimatedAbv - targetAbv;
  if (Math.abs(diff) < 0.05) {
    return {
      mode: 'none',
      volumeToAddMl: 0,
      message: 'O teor alcoólico atual já corresponde à meta informada.',
    };
  }

  // Need to dilute with 0% liquid (water or syrup)
  if (result.estimatedAbv > targetAbv) {
    const vAdd = result.pureAlcoholMl / (targetAbv / 100) - result.theoreticalTotalMl;
    if (!Number.isFinite(vAdd) || vAdd <= 0) {
      return { mode: 'none', volumeToAddMl: 0 };
    }
    return {
      mode: 'dilute',
      volumeToAddMl: vAdd,
    };
  }

  // Need to fortify with higher ABV base
  const baseAbv = parseLocaleNumber(fortifyBaseAbvRaw);
  if (baseAbv === null || Number.isNaN(baseAbv) || baseAbv <= 0 || baseAbv > 100) {
    return {
      mode: 'invalid',
      volumeToAddMl: 0,
      message: 'Informe uma graduação válida (até 100%) para a base de fortificação.',
    };
  }
  if (baseAbv <= targetAbv) {
    return {
      mode: 'invalid',
      volumeToAddMl: 0,
      message: `A base escolhida (${formatPtNumber(baseAbv, 1)}%) precisa ter graduação maior que a meta (${formatPtNumber(targetAbv, 1)}%).`,
    };
  }

  const numerator = result.theoreticalTotalMl * (targetAbv / 100) - result.pureAlcoholMl;
  const denominator = (baseAbv - targetAbv) / 100;
  const vAdd = numerator / denominator;

  if (!Number.isFinite(vAdd) || vAdd <= 0) {
    return { mode: 'none', volumeToAddMl: 0 };
  }

  return {
    mode: 'fortify',
    volumeToAddMl: vAdd,
  };
}

/**
 * Scales all recipe quantities (liquid volumes, fruit weights, solid sugar) by a positive factor.
 * Rounds outputs to 1 decimal place (or integer when exact) and clears recoveredVolumeMl.
 */
export function scaleBatchForm(form: BatchFormState, factor: number): BatchFormState {
  if (!Number.isFinite(factor) || factor <= 0) {
    return form;
  }

  const scaleRaw = (raw: string): string => {
    const parsed = parseLocaleNumber(raw);
    if (parsed === null || Number.isNaN(parsed) || parsed <= 0) return raw;
    return formatScaledInputValue(parsed * factor);
  };

  return {
    ...form,
    liquids: form.liquids.map((liq) => ({
      ...liq,
      volumeMl: scaleRaw(liq.volumeMl),
    })),
    fruits: form.fruits.map((fruit) => ({
      ...fruit,
      weightG: scaleRaw(fruit.weightG),
    })),
    sugarGrams: scaleRaw(form.sugarGrams),
    recoveredVolumeMl: '',
  };
}

export function buildFruitsSummaryList(form: BatchFormState): string {
  const names = form.fruits
    .map((f) => {
      const cleanName = f.name.trim();
      if (!cleanName) return null;
      const w = parseLocaleNumber(f.weightG);
      if (w !== null && !Number.isNaN(w) && w > 0) {
        return `${cleanName} (${formatPtNumber(w, w % 1 === 0 ? 0 : 1)} g)`;
      }
      return cleanName;
    })
    .filter((v): v is string => Boolean(v));

  return names.length > 0 ? names.join(', ') : 'Sem frutas/botânicos informados';
}

export function formatLabelSummaryText(
  form: BatchFormState,
  result: CalculationResult,
  options?: { brandName?: string }
): string {
  const brand = resolveBrandName(options?.brandName);
  const recipeName = (form.recipeName ?? '').trim();
  const lote = form.batchCode.trim() || 'Sem código';
  const procedencia = form.origin.trim() || 'Não informada';
  const dataFmt = formatPtDate(form.startDate);
  const dias = parseLocaleNumber(form.macerationDays);
  const preparo =
    dias !== null && !Number.isNaN(dias) && dias >= 0
      ? `${dataFmt} · ${formatPtNumber(dias, 0)} dias de maceração`
      : dataFmt;

  const coarPrevisto = result.predictedFilterDateIso
    ? formatPtDate(result.predictedFilterDateIso)
    : '—';

  const bottleParsed = parseLocaleNumber(form.bottleVolumeMl);
  const volumePote =
    bottleParsed !== null && !Number.isNaN(bottleParsed) && bottleParsed > 0
      ? `${formatPtNumber(bottleParsed, 0)} ml`
      : '—';

  const frutas = buildFruitsSummaryList(form);
  const abvText = result.hasValidVolume
    ? `${formatPtNumber(result.estimatedAbv, 1)}% vol. (rótulo: ~${result.roundedAbv}% vol.)`
    : '—';

  const sweetnessText = result.hasValidVolume
    ? `${formatPtNumber(result.addedSweetnessGPerL, 0)} g/L (${result.sweetnessProfile})`
    : '—';

  const lines = [
    `${brand} — FICHA DE LOTE E RÓTULO`,
    '----------------------------------------',
  ];

  if (recipeName) {
    lines.push(`Receita: ${recipeName}`);
  }

  lines.push(
    `Lote: ${lote}`,
    `Frutas / Botânicos: ${frutas}`,
    `Procedência: ${procedencia}`,
    `Coleta / Preparo: ${preparo}`,
    `Prev. para coar: ${coarPrevisto}`,
    `Volume por pote: ${volumePote}`,
    `Teor alc. estimado: ${abvText}`,
    `Dulçor adicionado: ${sweetnessText}`
  );

  if (result.yieldStats) {
    const y = result.yieldStats;
    const yieldLine =
      y.bottleVolumeMl > 0
        ? `Rendimento real: ${formatPtNumber(y.recoveredVolumeMl, 0)} ml (${y.fullBottles} ${
            y.fullBottles === 1 ? 'frasco' : 'frascos'
          } de ${formatPtNumber(y.bottleVolumeMl, 0)} ml + ${formatPtNumber(y.remainderMl, 0)} ml de sobra)`
        : `Rendimento real: ${formatPtNumber(y.recoveredVolumeMl, 0)} ml`;
    lines.push(yieldLine);
  }

  if (form.benchNotes && form.benchNotes.trim()) {
    lines.push(`Notas de bancada: ${form.benchNotes.trim()}`);
  }

  return lines.join('\n');
}

export function getExtractionModeLabel(
  mode: ExtractionModeId,
  factorPercent: string
): string {
  const parsed = parseLocaleNumber(factorPercent);
  const pct =
    parsed !== null && !Number.isNaN(parsed)
      ? `${formatPtNumber(Math.max(0, Math.min(100, parsed)), parsed % 1 === 0 ? 0 : 1)}%`
      : '0%';

  if (mode === 'longa_100') return `Cortada/amassada · maceração longa (${pct})`;
  if (mode === 'curta_80') return `Inteira / infusão curta (${pct})`;
  if (mode === 'seco_0') return `Seco, casca fina ou especiaria (${pct})`;
  return `Equilíbrio personalizado (${pct})`;
}

export function computeFruitWaterMl(fruit: FruitEntry): number {
  const w = parseLocaleNumber(fruit.weightG);
  const p =
    fruit.usablePulpPercent === undefined || fruit.usablePulpPercent === ''
      ? 100
      : parseLocaleNumber(fruit.usablePulpPercent);
  const m = parseLocaleNumber(fruit.moisturePercent);
  const ex = parseLocaleNumber(fruit.extractionFactorPercent);

  if (
    w === null ||
    Number.isNaN(w) ||
    w <= 0 ||
    p === null ||
    Number.isNaN(p) ||
    p < 0 ||
    m === null ||
    Number.isNaN(m) ||
    m < 0 ||
    ex === null ||
    Number.isNaN(ex) ||
    ex < 0
  ) {
    return 0;
  }

  return (
    w *
    (Math.min(100, p) / 100) *
    (Math.min(100, m) / 100) *
    (Math.min(100, ex) / 100)
  );
}

/**
 * Formats the complete consolidated batch sheet (inputs + balance + results + yield)
 * as clean monospaced plain text ready for WhatsApp or digital bench notebooks.
 */
export function formatFullSheetText(
  form: BatchFormState,
  result: CalculationResult,
  options?: { statusLabel?: string; brandName?: string }
): string {
  const brand = resolveBrandName(options?.brandName);
  const recipeName = (form.recipeName ?? '').trim();
  const lote = form.batchCode.trim() || 'Sem código';
  const procedencia = form.origin.trim() || 'Não informada';
  const inicio = formatPtDate(form.startDate);
  const diasParsed = parseLocaleNumber(form.macerationDays);
  const maceracao =
    diasParsed !== null && !Number.isNaN(diasParsed) && diasParsed >= 0
      ? `${formatPtNumber(diasParsed, 0)} dias`
      : 'Não informada';
  const coarPrevisto = result.predictedFilterDateIso
    ? formatPtDate(result.predictedFilterDateIso)
    : '—';
  const bottleParsed = parseLocaleNumber(form.bottleVolumeMl);
  const frascoUtil =
    bottleParsed !== null && !Number.isNaN(bottleParsed) && bottleParsed > 0
      ? `${formatPtNumber(bottleParsed, 0)} ml`
      : '—';

  const lines: string[] = [
    `${brand} — FICHA COMPLETA DE LOTE`,
    '========================================',
  ];

  if (recipeName) {
    lines.push(`RECEITA: ${recipeName}`);
  }

  lines.push('', '1. IDENTIFICAÇÃO');
  if (recipeName) {
    lines.push(`• Nome da receita: ${recipeName}`);
  }
  lines.push(`• Código do lote: ${lote}`);

  if (options?.statusLabel) {
    lines.push(`• Status: ${options.statusLabel}`);
  }

  lines.push(
    `• Procedência: ${procedencia}`,
    `• Data de início: ${inicio}`,
    `• Tempo de maceração: ${maceracao}`,
    `• Data prevista para coar: ${coarPrevisto}`,
    `• Volume útil do frasco: ${frascoUtil}`
  );

  if (form.benchNotes && form.benchNotes.trim()) {
    lines.push(`• Notas de bancada: ${form.benchNotes.trim()}`);
  }

  lines.push('', '2. RECEITA (ENTRADAS)', 'Bases e Líquidos:');
  if (form.liquids.length === 0) {
    lines.push('  - Nenhum líquido informado');
  } else {
    form.liquids.forEach((liq, idx) => {
      const name = liq.name.trim() || `Líquido ${idx + 1}`;
      const vol = parseLocaleNumber(liq.volumeMl);
      const abv = parseLocaleNumber(liq.abvPercent);
      const sug = parseLocaleNumber(liq.sugarGPerMl ?? '0');
      const volText =
        vol !== null && !Number.isNaN(vol)
          ? `${formatPtNumber(vol, vol % 1 === 0 ? 0 : 1)} ml`
          : '0 ml';
      const abvText =
        abv !== null && !Number.isNaN(abv)
          ? `${formatPtNumber(abv, abv % 1 === 0 ? 0 : 1)}% vol.`
          : '0% vol.';
      let line = `  - ${name}: ${volText} · ${abvText}`;
      if (sug !== null && !Number.isNaN(sug) && sug > 0) {
        const aportedG = vol && vol > 0 ? vol * sug : 0;
        line += ` · açúcar ${formatPtNumber(sug, 2)} g/ml (+${formatPtNumber(aportedG, 1)} g)`;
      }
      lines.push(line);
    });
  }

  lines.push('Frutas e Botânicos:');
  if (form.fruits.length === 0) {
    lines.push('  - Nenhuma fruta ou botânico adicionado');
  } else {
    form.fruits.forEach((fruit, idx) => {
      const name = fruit.name.trim() || `Botânico ${idx + 1}`;
      const w = parseLocaleNumber(fruit.weightG);
      const p =
        fruit.usablePulpPercent === '' ? 100 : parseLocaleNumber(fruit.usablePulpPercent);
      const m = parseLocaleNumber(fruit.moisturePercent);
      const waterMl = computeFruitWaterMl(fruit);
      const wText =
        w !== null && !Number.isNaN(w)
          ? `${formatPtNumber(w, w % 1 === 0 ? 0 : 1)} g`
          : '0 g';
      const pText =
        p !== null && !Number.isNaN(p)
          ? `${formatPtNumber(p, p % 1 === 0 ? 0 : 1)}%`
          : '100%';
      const mText =
        m !== null && !Number.isNaN(m)
          ? `${formatPtNumber(m, m % 1 === 0 ? 0 : 1)}%`
          : '0%';
      const modeText = getExtractionModeLabel(
        fruit.extractionMode,
        fruit.extractionFactorPercent
      );
      lines.push(
        `  - ${name}: ${wText} · polpa útil ${pText} · umidade ${mText} · ${modeText} · água cedida +${formatPtNumber(waterMl, 1)} ml`
      );
    });
  }

  lines.push(
    `Açúcar sólido adicionado: ${formatPtNumber(result.solidSugarGrams, result.solidSugarGrams % 1 === 0 ? 0 : 1)} g (deslocamento +${formatPtNumber(result.sugarVolumeMl, 1)} ml)`
  );

  lines.push(
    '',
    '3. RESULTADOS E BALANÇO',
    `• Teor alcoólico estimado: ${
      result.hasValidVolume
        ? `${formatPtNumber(result.estimatedAbv, 1)}% vol. (rótulo: ~${result.roundedAbv}% vol.)`
        : '—'
    }`,
    `• Dulçor adicionado: ${
      result.hasValidVolume
        ? `${formatPtNumber(result.addedSweetnessGPerL, 0)} g/L · ${result.sweetnessProfile} (total ${formatPtNumber(result.totalAddedSugarGrams, 1)} g)`
        : '—'
    }`,
    `• Álcool puro (etanol): ${formatPtNumber(result.pureAlcoholMl, 1)} ml`,
    `• Líquidos base: ${formatPtNumber(result.baseLiquidsMl, 1)} ml`,
    `• Água estimada das frutas: ${formatPtNumber(result.fruitWaterMl, 1)} ml`,
    `• Volume do açúcar (0,62 ml/g): ${formatPtNumber(result.sugarVolumeMl, 1)} ml`,
    `• Volume teórico total: ${formatPtNumber(result.theoreticalTotalMl, 1)} ml`
  );

  if (result.yieldStats) {
    const y = result.yieldStats;
    lines.push(
      '',
      '4. FILTRAGEM E ENVASE',
      `• Volume recuperado após coar: ${formatPtNumber(y.recoveredVolumeMl, 1)} ml`,
      `• Perda retida no bagaço: ${formatPtNumber(y.pomaceLossMl, 1)} ml (${formatPtNumber(y.pomaceLossPercent, 1)}%)`
    );
    if (y.bottleVolumeMl > 0) {
      lines.push(
        `• Frascos completos (${formatPtNumber(y.bottleVolumeMl, 0)} ml): ${y.fullBottles} ${
          y.fullBottles === 1 ? 'frasco' : 'frascos'
        }`,
        `• Sobra após envase: ${formatPtNumber(y.remainderMl, 1)} ml`
      );
    }
  }

  lines.push(
    '',
    'Nota: Estimativa determinística por balanço de volume para controle artesanal.'
  );

  return lines.join('\n');
}

export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Matches a saved batch against a real-time search query across batch code,
 * origin, fruit/botanical names, base/liquid names, and bench notes.
 */
export function matchesSavedBatchSearch(batch: SavedBatch, rawQuery: string): boolean {
  const q = normalizeSearchText(rawQuery);
  if (!q) return true;

  const haystackParts: string[] = [
    batch.form.recipeName || '',
    batch.form.batchCode,
    batch.form.origin,
    batch.benchNotes || '',
    batch.form.benchNotes || '',
    batch.summary.fruitsLabel,
    ...batch.form.fruits.map((f) => f.name),
    ...batch.form.liquids.map((l) => l.name),
  ];

  const haystack = normalizeSearchText(haystackParts.join(' '));
  return haystack.includes(q);
}

const VALID_BOTANICAL_CATEGORIES = new Set<BotanicalCategory>([
  'fruta_fresca',
  'raiz_fresco',
  'seco_especiaria',
]);

const VALID_BASE_CATEGORIES = new Set<BaseLiquidCategory>([
  'destilado',
  'xarope',
  'agua_suco',
]);

const VALID_STATUSES = new Set<BatchStatus>(['macerando', 'filtrado', 'envasado']);

export function normalizeBotanicalItem(
  raw: unknown,
  fallbackId: string
): BotanicalItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  const name = typeof rec.name === 'string' ? rec.name.trim() : '';
  const moistureNum = Number(rec.defaultMoisture);
  if (!name || !Number.isFinite(moistureNum) || moistureNum < 0 || moistureNum > 100) {
    return null;
  }
  const pulpRaw = rec.defaultUsablePulp === undefined ? 100 : Number(rec.defaultUsablePulp);
  const defaultUsablePulp =
    Number.isFinite(pulpRaw) && pulpRaw >= 0 && pulpRaw <= 100 ? pulpRaw : 100;

  const priceRaw =
    rec.purchasePriceBrl !== undefined && rec.purchasePriceBrl !== null && rec.purchasePriceBrl !== ''
      ? Number(rec.purchasePriceBrl)
      : undefined;
  const purchasePriceBrl =
    priceRaw !== undefined && Number.isFinite(priceRaw) && priceRaw >= 0 ? priceRaw : undefined;

  const pkgSizeRaw =
    rec.purchasePackageSize !== undefined &&
    rec.purchasePackageSize !== null &&
    rec.purchasePackageSize !== ''
      ? Number(rec.purchasePackageSize)
      : undefined;
  const purchasePackageSize =
    pkgSizeRaw !== undefined && Number.isFinite(pkgSizeRaw) && pkgSizeRaw > 0
      ? pkgSizeRaw
      : undefined;

  return {
    id: typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : fallbackId,
    name,
    category: VALID_BOTANICAL_CATEGORIES.has(rec.category as BotanicalCategory)
      ? (rec.category as BotanicalCategory)
      : 'fruta_fresca',
    defaultMoisture: moistureNum,
    defaultUsablePulp,
    notes: typeof rec.notes === 'string' && rec.notes.trim() ? rec.notes.trim() : undefined,
    isFactory: Boolean(rec.isFactory),
    ...(purchasePriceBrl !== undefined ? { purchasePriceBrl } : {}),
    ...(purchasePackageSize !== undefined ? { purchasePackageSize } : {}),
  };
}

export function normalizeBaseLiquidItem(
  raw: unknown,
  fallbackId: string
): BaseLiquidItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  const name = typeof rec.name === 'string' ? rec.name.trim() : '';
  const abvNum = Number(rec.defaultAbv);
  if (!name || !Number.isFinite(abvNum) || abvNum < 0 || abvNum > 100) {
    return null;
  }
  const sugarRaw = rec.defaultSugarGPerMl === undefined ? 0 : Number(rec.defaultSugarGPerMl);
  const defaultSugarGPerMl =
    Number.isFinite(sugarRaw) && sugarRaw >= 0 ? sugarRaw : 0;

  const priceRaw =
    rec.purchasePriceBrl !== undefined && rec.purchasePriceBrl !== null && rec.purchasePriceBrl !== ''
      ? Number(rec.purchasePriceBrl)
      : undefined;
  const purchasePriceBrl =
    priceRaw !== undefined && Number.isFinite(priceRaw) && priceRaw >= 0 ? priceRaw : undefined;

  const pkgSizeRaw =
    rec.purchasePackageSize !== undefined &&
    rec.purchasePackageSize !== null &&
    rec.purchasePackageSize !== ''
      ? Number(rec.purchasePackageSize)
      : undefined;
  const purchasePackageSize =
    pkgSizeRaw !== undefined && Number.isFinite(pkgSizeRaw) && pkgSizeRaw > 0
      ? pkgSizeRaw
      : undefined;

  return {
    id: typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : fallbackId,
    name,
    category: VALID_BASE_CATEGORIES.has(rec.category as BaseLiquidCategory)
      ? (rec.category as BaseLiquidCategory)
      : 'destilado',
    defaultAbv: abvNum,
    defaultSugarGPerMl,
    notes: typeof rec.notes === 'string' && rec.notes.trim() ? rec.notes.trim() : undefined,
    isFactory: Boolean(rec.isFactory),
    ...(purchasePriceBrl !== undefined ? { purchasePriceBrl } : {}),
    ...(purchasePackageSize !== undefined ? { purchasePackageSize } : {}),
  };
}

export function normalizeSavedBatch(raw: unknown, fallbackId: string): SavedBatch | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  if (!rec.form || typeof rec.form !== 'object') return null;

  const normalizedForm = normalizeBatchForm(rec.form as Partial<BatchFormState>);
  const benchNotes =
    typeof rec.benchNotes === 'string'
      ? rec.benchNotes
      : normalizedForm.benchNotes;
  normalizedForm.benchNotes = benchNotes;

  const recomputed = calculateInfusion(normalizedForm);
  const status: BatchStatus = VALID_STATUSES.has(rec.status as BatchStatus)
    ? (rec.status as BatchStatus)
    : 'macerando';

  return {
    id: typeof rec.id === 'string' && rec.id.trim() ? rec.id : fallbackId,
    savedAt: typeof rec.savedAt === 'string' ? rec.savedAt : new Date().toISOString(),
    status,
    predictedFilterDateIso:
      typeof rec.predictedFilterDateIso === 'string'
        ? rec.predictedFilterDateIso
        : recomputed.predictedFilterDateIso,
    benchNotes,
    form: normalizedForm,
    summary: {
      estimatedAbv: recomputed.estimatedAbv,
      roundedAbv: recomputed.roundedAbv,
      theoreticalTotalMl: recomputed.theoreticalTotalMl,
      addedSweetnessGPerL: recomputed.addedSweetnessGPerL,
      sweetnessProfile: recomputed.sweetnessProfile,
      recoveredVolumeMl: recomputed.yieldStats ? recomputed.yieldStats.recoveredVolumeMl : null,
      fullBottles: recomputed.yieldStats ? recomputed.yieldStats.fullBottles : null,
      remainderMl: recomputed.yieldStats ? recomputed.yieldStats.remainderMl : null,
      fruitsLabel: buildFruitsSummaryList(normalizedForm),
    },
  };
}

export function parseAndValidateBackupJson(rawJson: string):
  | { ok: true; data: BackupPayload }
  | { ok: false; error: string } {
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Arquivo JSON inválido: estrutura raiz não reconhecida.' };
    }
    const obj = parsed as Record<string, unknown>;
    if (!Array.isArray(obj.library) || !Array.isArray(obj.batches)) {
      return {
        ok: false,
        error: 'Arquivo de backup incompleto: esperado campos "library" e "batches".',
      };
    }

    const sanitizedLibrary: BotanicalItem[] = [];
    obj.library.forEach((item, idx) => {
      const norm = normalizeBotanicalItem(item, `imp-fruit-${idx + 1}`);
      if (norm) sanitizedLibrary.push(norm);
    });

    // Backward compatible with v1 backups (which had no "bases" field)
    let sanitizedBases: BaseLiquidItem[] = [];
    if (Array.isArray(obj.bases)) {
      obj.bases.forEach((item, idx) => {
        const norm = normalizeBaseLiquidItem(item, `imp-base-${idx + 1}`);
        if (norm) sanitizedBases.push(norm);
      });
    }
    if (sanitizedBases.length === 0) {
      sanitizedBases = [...DEFAULT_BASES];
    }

    const sanitizedBatches: SavedBatch[] = [];
    obj.batches.forEach((batch, idx) => {
      const norm = normalizeSavedBatch(batch, `batch-imp-${idx + 1}`);
      if (norm) sanitizedBatches.push(norm);
    });

    const sanitizedPreferences =
      obj.preferences && typeof obj.preferences === 'object'
        ? normalizeBenchPreferences(obj.preferences)
        : undefined;

    let sanitizedCmvSheets: SavedCmvSheet[] | undefined;
    if (Array.isArray(obj.cmvSheets)) {
      sanitizedCmvSheets = [];
      obj.cmvSheets.forEach((sheet, idx) => {
        const norm = normalizeSavedCmvSheet(sheet, `cmv-imp-${idx + 1}`);
        if (norm) sanitizedCmvSheets!.push(norm);
      });
    }

    return {
      ok: true,
      data: {
        version: typeof obj.version === 'number' ? obj.version : 2,
        app: 'LAGARTO',
        exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
        library: sanitizedLibrary,
        bases: sanitizedBases,
        batches: sanitizedBatches,
        preferences: sanitizedPreferences,
        ...(sanitizedCmvSheets !== undefined ? { cmvSheets: sanitizedCmvSheets } : {}),
      },
    };
  } catch {
    return {
      ok: false,
      error: 'Não foi possível ler o arquivo JSON. Verifique se o arquivo não está corrompido.',
    };
  }
}
