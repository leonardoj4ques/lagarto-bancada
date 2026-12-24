import type {
  BaseLiquidItem,
  BotanicalItem,
  CmvIngredientEntry,
  CmvRecipeForm,
  PreBatchCalculatedIngredient,
  PreBatchCalculationResult,
  PreBatchFormState,
  PreBatchFreezerStatus,
  PreBatchIngredientEntry,
  PreBatchRoundingMode,
  PreBatchTargetMode,
  PreBatchUnit,
  SavedPreBatchRecipe,
  ValidationIssue,
} from '../types/infusion';
import { createInitialCmvForm } from './cmvMath';
import {
  formatPtNumber,
  normalizeSearchText,
  parseLocaleNumber,
} from './infusionMath';
import { formatBrlInputFromNumber } from './inputMasks';

/**
 * Standard cocktail micro-measure equivalents in ml.
 */
export const ML_PER_DASH = 0.8;
export const ML_PER_DROP = 0.05;

const VALID_UNITS: PreBatchUnit[] = ['ml', 'dash', 'gota', 'g', 'un'];

export function createPreBatchIngredient(
  partial?: Partial<PreBatchIngredientEntry>
): PreBatchIngredientEntry {
  return {
    id: `pb-ing-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: '',
    quantity: '',
    unit: 'ml',
    inPreBatch: true,
    abvPercent: '',
    sourceKind: 'custom',
    ...partial,
  };
}

export function createInitialPreBatchForm(): PreBatchFormState {
  return {
    name: '',
    method: '',
    glass: '',
    ice: '',
    garnish: '',
    ingredients: [],
    targetMode: 'bottle',
    bottleVolumeMl: '750',
    bottleCount: '1',
    roundingMode: 'whole_servings',
    targetServings: '12',
    dilutionPercent: '0',
    notes: '',
  };
}

export interface PreBatchTemplate {
  id: string;
  label: string;
  subtitle: string;
  build: () => PreBatchFormState;
}

export const PRE_BATCH_TEMPLATES: PreBatchTemplate[] = [
  {
    id: 'whiskey_sour',
    label: 'Whiskey Sour',
    subtitle: 'Limão e clara na hora',
    build: () => ({
      name: 'Whiskey Sour',
      method: 'Batido com gelo',
      glass: 'Copo baixo',
      ice: 'Gelo grande',
      garnish: 'Cereja ou casca de laranja',
      ingredients: [
        createPreBatchIngredient({ name: 'Bourbon Whiskey', quantity: '60', unit: 'ml', inPreBatch: true, abvPercent: '40' }),
        createPreBatchIngredient({ name: 'Xarope simples (1:1)', quantity: '20', unit: 'ml', inPreBatch: true, abvPercent: '0' }),
        createPreBatchIngredient({ name: 'Angostura Bitters', quantity: '2', unit: 'dash', inPreBatch: true, abvPercent: '44.7' }),
        createPreBatchIngredient({ name: 'Suco de limão tahiti fresco', quantity: '25', unit: 'ml', inPreBatch: false, abvPercent: '0' }),
        createPreBatchIngredient({ name: 'Clara de ovo / aquafaba', quantity: '15', unit: 'ml', inPreBatch: false, abvPercent: '0' }),
      ],
      targetMode: 'bottle',
      bottleVolumeMl: '750',
      bottleCount: '1',
      roundingMode: 'whole_servings',
      targetServings: '10',
      dilutionPercent: '0',
      notes: 'Limão fresco e clara entram só na coqueteleira para manter frescor e espuma.',
    }),
  },
  {
    id: 'negroni',
    label: 'Negroni',
    subtitle: '100% na garrafa (+ pré-diluição opcional)',
    build: () => ({
      name: 'Negroni da Casa',
      method: 'Mexido com gelo',
      glass: 'Copo baixo',
      ice: 'Gelo grande',
      garnish: 'Twist de laranja bahia',
      ingredients: [
        createPreBatchIngredient({ name: 'Gin London Dry', quantity: '30', unit: 'ml', inPreBatch: true, abvPercent: '43' }),
        createPreBatchIngredient({ name: 'Campari', quantity: '30', unit: 'ml', inPreBatch: true, abvPercent: '28.5' }),
        createPreBatchIngredient({ name: 'Vermute Rosso', quantity: '30', unit: 'ml', inPreBatch: true, abvPercent: '16' }),
      ],
      targetMode: 'bottle',
      bottleVolumeMl: '750',
      bottleCount: '1',
      roundingMode: 'whole_servings',
      targetServings: '10',
      dilutionPercent: '0',
      notes: 'Se quiser servir direto do freezer sem mexer, aplique 18% de pré-diluição em água filtrada.',
    }),
  },
  {
    id: 'fitzgerald',
    label: 'Fitzgerald',
    subtitle: 'Gin + xarope + bitters na garrafa',
    build: () => ({
      name: 'Fitzgerald',
      method: 'Batido com gelo',
      glass: 'Copo baixo',
      ice: 'Gelo grande',
      garnish: 'Fatia de limão siciliano',
      ingredients: [
        createPreBatchIngredient({ name: 'Gin London Dry', quantity: '50', unit: 'ml', inPreBatch: true, abvPercent: '43' }),
        createPreBatchIngredient({ name: 'Xarope simples (1:1)', quantity: '20', unit: 'ml', inPreBatch: true, abvPercent: '0' }),
        createPreBatchIngredient({ name: 'Angostura Bitters', quantity: '2', unit: 'dash', inPreBatch: true, abvPercent: '44.7' }),
        createPreBatchIngredient({ name: 'Suco de limão siciliano fresco', quantity: '25', unit: 'ml', inPreBatch: false, abvPercent: '0' }),
      ],
      targetMode: 'bottle',
      bottleVolumeMl: '750',
      bottleCount: '1',
      roundingMode: 'whole_servings',
      targetServings: '12',
      dilutionPercent: '0',
      notes: 'Adicione o limão siciliano na hora para manter a acidez viva.',
    }),
  },
  {
    id: 'gin_tonica_infusao',
    label: 'G&T com Infusão',
    subtitle: 'Tônica gelada na hora',
    build: () => ({
      name: 'Gin Tônica Botânico',
      method: 'Montado com gelo',
      glass: 'Taça balão',
      ice: 'Bastante gelo em cubos',
      garnish: 'Rodela cítrica',
      ingredients: [
        createPreBatchIngredient({ name: 'Gin infusionado', quantity: '50', unit: 'ml', inPreBatch: true, abvPercent: '38' }),
        createPreBatchIngredient({ name: 'Cordial / xarope cítrico', quantity: '15', unit: 'ml', inPreBatch: true, abvPercent: '0' }),
        createPreBatchIngredient({ name: 'Água tônica bem gelada', quantity: '150', unit: 'ml', inPreBatch: false, abvPercent: '0' }),
      ],
      targetMode: 'bottle',
      bottleVolumeMl: '500',
      bottleCount: '1',
      roundingMode: 'whole_servings',
      targetServings: '10',
      dilutionPercent: '0',
      notes: 'Bebidas gaseificadas entram sempre na hora do serviço para preservar a carbonatação.',
    }),
  },
];

export function convertUnitToMl(quantity: number, unit: PreBatchUnit): number {
  if (!Number.isFinite(quantity) || quantity <= 0) return 0;
  if (unit === 'ml') return quantity;
  if (unit === 'dash') return quantity * ML_PER_DASH;
  if (unit === 'gota') return quantity * ML_PER_DROP;
  return 0;
}

export function formatPreBatchUnitLabel(unit: PreBatchUnit, quantity: number): string {
  if (unit === 'ml') return 'ml';
  if (unit === 'g') return 'g';
  if (unit === 'un') return 'un';
  if (unit === 'dash') return Math.abs(quantity - 1) < 0.05 ? 'dash' : 'dashes';
  return Math.abs(quantity - 1) < 0.05 ? 'gota' : 'gotas';
}

export function formatPreBatchQuantity(quantity: number, unit: PreBatchUnit): string {
  if (!Number.isFinite(quantity) || quantity <= 0) return `0 ${formatPreBatchUnitLabel(unit, 0)}`;
  const decimals = unit === 'un' ? (Math.abs(quantity - Math.round(quantity)) < 0.05 ? 0 : 1) : Math.abs(quantity - Math.round(quantity)) < 0.05 ? 0 : 1;
  return `${formatPtNumber(quantity, decimals)} ${formatPreBatchUnitLabel(unit, quantity)}`;
}

function classifyFreezerStatus(abv: number): PreBatchFreezerStatus {
  if (abv + 1e-9 >= 25) return 'freezer_safe';
  if (abv + 1e-9 >= 15) return 'slush_risk';
  return 'fridge_only';
}

export function calculatePreBatch(form: PreBatchFormState): PreBatchCalculationResult {
  const issues: ValidationIssue[] = [];

  const parsedBottle = parseLocaleNumber(form.bottleVolumeMl);
  const bottleVolumeMl = parsedBottle !== null && !Number.isNaN(parsedBottle) ? parsedBottle : 0;

  const parsedBottleCount = parseLocaleNumber(form.bottleCount);
  const bottleCount =
    parsedBottleCount !== null && !Number.isNaN(parsedBottleCount) && parsedBottleCount > 0
      ? Math.floor(parsedBottleCount)
      : 1;

  const parsedTargetServings = parseLocaleNumber(form.targetServings);
  const targetServings =
    parsedTargetServings !== null && !Number.isNaN(parsedTargetServings)
      ? parsedTargetServings
      : 0;

  const parsedDilution = parseLocaleNumber(form.dilutionPercent);
  let dilutionPercent = 0;
  if (parsedDilution !== null && !Number.isNaN(parsedDilution)) {
    if (parsedDilution < 0 || parsedDilution > 60) {
      issues.push({
        field: 'dilutionPercent',
        message: 'A pré-diluição deve ficar entre 0% e 60%.',
        severity: 'error',
      });
    } else {
      dilutionPercent = parsedDilution;
    }
  } else if (form.dilutionPercent.trim() !== '') {
    issues.push({
      field: 'dilutionPercent',
      message: 'Informe um valor numérico válido para a pré-diluição.',
      severity: 'error',
    });
  }

  if (form.targetMode === 'bottle' && bottleVolumeMl <= 0) {
    issues.push({
      field: 'bottleVolumeMl',
      message: 'Informe um tamanho de garrafa maior que 0 ml.',
      severity: 'error',
    });
  }

  if (form.targetMode === 'servings' && targetServings <= 0) {
    issues.push({
      field: 'targetServings',
      message: 'Informe a quantidade de drinques desejada (maior que 0).',
      severity: 'error',
    });
  }

  interface ParsedEntry {
    entry: PreBatchIngredientEntry;
    qty: number;
    volMl: number;
    abv: number | null;
  }

  const parsedEntries: ParsedEntry[] = [];

  form.ingredients.forEach((entry, idx) => {
    const label = entry.name.trim() || `Ingrediente ${idx + 1}`;
    const qtyRaw = parseLocaleNumber(entry.quantity);
    let qty = 0;

    if (entry.quantity.trim() !== '') {
      if (qtyRaw === null || Number.isNaN(qtyRaw) || qtyRaw < 0) {
        issues.push({
          field: `ing-qty-${entry.id}`,
          message: `Quantidade inválida em "${label}".`,
          severity: 'error',
        });
      } else {
        qty = qtyRaw;
      }
    }

    let abv: number | null = null;
    if (entry.abvPercent && entry.abvPercent.trim() !== '') {
      const abvRaw = parseLocaleNumber(entry.abvPercent);
      if (abvRaw === null || Number.isNaN(abvRaw) || abvRaw < 0 || abvRaw > 100) {
        issues.push({
          field: `ing-abv-${entry.id}`,
          message: `ABV inválido em "${label}" (use de 0% a 100%).`,
          severity: 'warning',
        });
      } else {
        abv = abvRaw;
      }
    }

    parsedEntries.push({
      entry,
      qty,
      volMl: convertUnitToMl(qty, entry.unit),
      abv,
    });
  });

  const inBatchParsed = parsedEntries.filter((p) => p.entry.inPreBatch);
  const freshParsed = parsedEntries.filter((p) => !p.entry.inPreBatch);

  const preBatchDoseBaseMl = inBatchParsed.reduce((sum, p) => sum + p.volMl, 0);
  const freshLiquidsPerDrinkMl = freshParsed.reduce((sum, p) => sum + p.volMl, 0);
  const dilutionPerDrinkMl = preBatchDoseBaseMl * (dilutionPercent / 100);
  const preBatchPourPerDrinkMl = preBatchDoseBaseMl + dilutionPerDrinkMl;
  const totalDrinkVolumeMl = preBatchPourPerDrinkMl + freshLiquidsPerDrinkMl;

  if (form.ingredients.length > 0 && preBatchDoseBaseMl <= 0) {
    issues.push({
      field: 'ingredients',
      message: 'Marque ao menos um ingrediente líquido em "Na garrafa" com medida maior que zero.',
      severity: 'warning',
    });
  }

  let servingsCount = 0;
  let targetCapacityMl = 0;

  if (preBatchPourPerDrinkMl > 0) {
    if (form.targetMode === 'bottle' && bottleVolumeMl > 0) {
      targetCapacityMl = bottleVolumeMl * bottleCount;
      const rawServings = targetCapacityMl / preBatchPourPerDrinkMl;
      if (form.roundingMode === 'whole_servings') {
        const floored = Math.floor(rawServings);
        if (floored < 1) {
          servingsCount = 0;
          issues.push({
            field: 'bottleVolumeMl',
            message: `A garrafa de ${formatPtNumber(targetCapacityMl, 0)} ml é menor que 1 dose de pré-batch (${formatPtNumber(preBatchPourPerDrinkMl, 1)} ml).`,
            severity: 'warning',
          });
        } else {
          servingsCount = floored;
        }
      } else {
        servingsCount = rawServings;
      }
    } else if (form.targetMode === 'servings' && targetServings > 0) {
      servingsCount = targetServings;
      targetCapacityMl =
        bottleVolumeMl > 0
          ? Math.ceil((preBatchPourPerDrinkMl * targetServings) / bottleVolumeMl) * bottleVolumeMl
          : preBatchPourPerDrinkMl * targetServings;
    }
  }

  const totalDilutionWaterMl = dilutionPerDrinkMl * servingsCount;
  const totalPreBatchVolumeMl = preBatchPourPerDrinkMl * servingsCount;
  const headspaceMl =
    form.targetMode === 'bottle' && targetCapacityMl > 0
      ? Math.max(0, targetCapacityMl - totalPreBatchVolumeMl)
      : 0;

  const bottlesNeededExact =
    bottleVolumeMl > 0 && totalPreBatchVolumeMl > 0
      ? totalPreBatchVolumeMl / bottleVolumeMl
      : null;

  const fullBottles =
    bottleVolumeMl > 0 && totalPreBatchVolumeMl > 0
      ? Math.floor(totalPreBatchVolumeMl / bottleVolumeMl + 1e-9)
      : 0;

  const remainderMl =
    bottleVolumeMl > 0 && totalPreBatchVolumeMl > 0
      ? Math.max(0, totalPreBatchVolumeMl - fullBottles * bottleVolumeMl)
      : 0;

  const batchIngredients: PreBatchCalculatedIngredient[] = inBatchParsed.map((p) => {
    const batchQty = p.qty * servingsCount;
    const batchVolumeMl = p.volMl * servingsCount;
    return {
      id: p.entry.id,
      name: p.entry.name.trim() || 'Ingrediente sem nome',
      unit: p.entry.unit,
      inPreBatch: true,
      perDrinkQty: p.qty,
      perDrinkVolumeMl: p.volMl,
      batchQty,
      batchVolumeMl,
      sharePercent:
        totalPreBatchVolumeMl > 0 && batchVolumeMl > 0
          ? (batchVolumeMl / totalPreBatchVolumeMl) * 100
          : 0,
    };
  });

  const freshIngredients: PreBatchCalculatedIngredient[] = freshParsed.map((p) => ({
    id: p.entry.id,
    name: p.entry.name.trim() || 'Ingrediente sem nome',
    unit: p.entry.unit,
    inPreBatch: false,
    perDrinkQty: p.qty,
    perDrinkVolumeMl: p.volMl,
    batchQty: 0,
    batchVolumeMl: 0,
    sharePercent: 0,
  }));

  const hasAnyAbv = inBatchParsed.some((p) => p.abv !== null && p.abv > 0 && p.volMl > 0);
  let estimatedPreBatchAbv: number | null = null;
  let freezerStatus: PreBatchFreezerStatus | null = null;

  if (hasAnyAbv && totalPreBatchVolumeMl > 0) {
    const pureAlcoholPerDrink = inBatchParsed.reduce(
      (sum, p) => sum + (p.abv !== null ? p.volMl * (p.abv / 100) : 0),
      0
    );
    const abv = (pureAlcoholPerDrink / preBatchPourPerDrinkMl) * 100;
    estimatedPreBatchAbv = Math.max(0, Math.min(100, abv));
    freezerStatus = classifyFreezerStatus(estimatedPreBatchAbv);
  }

  const hasBlockingErrors = issues.some((i) => i.severity === 'error');
  const hasValidBatch = !hasBlockingErrors && totalPreBatchVolumeMl > 0 && servingsCount > 0;

  return {
    hasValidBatch,
    preBatchDoseBaseMl,
    dilutionPercent,
    dilutionPerDrinkMl,
    preBatchPourPerDrinkMl,
    freshLiquidsPerDrinkMl,
    totalDrinkVolumeMl,
    bottleVolumeMl,
    bottleCount,
    targetCapacityMl,
    servingsCount,
    totalPreBatchVolumeMl,
    totalDilutionWaterMl,
    headspaceMl,
    bottlesNeededExact,
    fullBottles,
    remainderMl,
    estimatedPreBatchAbv,
    freezerStatus,
    batchIngredients,
    freshIngredients,
    issues,
  };
}

/**
 * Converts a Pre-Batch cocktail recipe (including both pre-batch and fresh ingredients)
 * into a CMV drink sheet so the bartender can immediately price the cocktail.
 */
export function buildCmvFromPreBatch(
  form: PreBatchFormState,
  bases: BaseLiquidItem[],
  library: BotanicalItem[]
): CmvRecipeForm {
  const baseCmv = createInitialCmvForm('drinque');
  const ingredients: CmvIngredientEntry[] = [];

  form.ingredients.forEach((ing, idx) => {
    const qty = parseLocaleNumber(ing.quantity);
    if (qty === null || Number.isNaN(qty) || qty <= 0) return;

    const cleanName = ing.name.trim() || `Ingrediente ${idx + 1}`;
    let unit: 'ml' | 'g' | 'un' = 'ml';
    let cmvQty = qty;

    if (ing.unit === 'g') {
      unit = 'g';
    } else if (ing.unit === 'un') {
      unit = 'un';
    } else if (ing.unit === 'dash') {
      unit = 'ml';
      cmvQty = Number((qty * ML_PER_DASH).toFixed(2));
    } else if (ing.unit === 'gota') {
      unit = 'ml';
      cmvQty = Number((qty * ML_PER_DROP).toFixed(2));
    }

    const normName = normalizeSearchText(cleanName);
    const matchedBase =
      (ing.sourceKind === 'base' && ing.sourceId
        ? bases.find((b) => b.id === ing.sourceId)
        : undefined) ?? bases.find((b) => normalizeSearchText(b.name) === normName);

    const matchedFruit =
      unit === 'g'
        ? library.find((f) => normalizeSearchText(f.name) === normName)
        : undefined;

    const defaultSize =
      unit === 'ml'
        ? matchedBase?.purchasePackageSize
          ? String(matchedBase.purchasePackageSize)
          : '1000'
        : unit === 'g'
          ? matchedFruit?.purchasePackageSize
            ? String(matchedFruit.purchasePackageSize)
            : '1000'
          : '1';

    const defaultPrice =
      matchedBase?.purchasePriceBrl !== undefined
        ? formatBrlInputFromNumber(matchedBase.purchasePriceBrl)
        : matchedFruit?.purchasePriceBrl !== undefined
          ? formatBrlInputFromNumber(matchedFruit.purchasePriceBrl)
          : '';

    ingredients.push({
      id: `cmv-pb-${Date.now()}-${idx}`,
      name: cleanName,
      sourceKind: matchedBase ? 'base' : matchedFruit ? 'fruit' : 'custom',
      sourceId: matchedBase?.id ?? matchedFruit?.id,
      quantity: String(cmvQty).replace('.', ','),
      unit,
      packagePriceBrl: defaultPrice,
      packageSize: defaultSize,
      lossPercent: '0',
    });
  });

  return {
    ...baseCmv,
    mode: 'drinque',
    name: form.name.trim() || 'Coquetel Pré-Batch',
    category: 'Coquetel (Pré-Batch)',
    ingredients,
    yieldServings: '1',
    yieldVolumeMl: '',
    notes: form.notes.trim(),
  };
}

export function formatPreBatchSheetText(
  form: PreBatchFormState,
  result: PreBatchCalculationResult,
  options?: { brandName?: string }
): string {
  const brand = (options?.brandName ?? '').trim() || 'LAGARTO';
  const title = form.name.trim() || 'Coquetel sem nome';
  const servingsLabel =
    Math.abs(result.servingsCount - Math.round(result.servingsCount)) < 0.05
      ? `${formatPtNumber(result.servingsCount, 0)} drinques`
      : `${formatPtNumber(result.servingsCount, 1)} drinques`;

  const lines: string[] = [
    `${brand} | FICHA DE PRÉ-BATCH`,
    '----------------------------------------',
    `Coquetel: ${title}`,
    `Volume total na garrafa: ${formatPtNumber(result.totalPreBatchVolumeMl, 0)} ml`,
    `Rendimento: ${servingsLabel}`,
  ];

  if (result.estimatedPreBatchAbv !== null) {
    lines.push(`ABV estimado na garrafa: ~${formatPtNumber(result.estimatedPreBatchAbv, 1)}% vol.`);
  }

  lines.push('');
  lines.push('1. MONTAGEM DO PRÉ-BATCH (ENVASE)');
  result.batchIngredients.forEach((item) => {
    const qtyText = formatPreBatchQuantity(item.batchQty, item.unit);
    const mlExtra =
      (item.unit === 'dash' || item.unit === 'gota') && item.batchVolumeMl > 0
        ? ` (~${formatPtNumber(item.batchVolumeMl, 1)} ml)`
        : '';
    lines.push(`- ${item.name}: ${qtyText}${mlExtra}`);
  });
  if (result.totalDilutionWaterMl > 0) {
    lines.push(
      `- Água filtrada (pré-diluição ${formatPtNumber(result.dilutionPercent, 0)}%): ${formatPtNumber(result.totalDilutionWaterMl, 1)} ml`
    );
  }
  if (result.headspaceMl >= 1) {
    lines.push(`Espaço livre na garrafa: ${formatPtNumber(result.headspaceMl, 0)} ml`);
  }

  lines.push('');
  lines.push('2. SERVIÇO NO BALCÃO (PARA 1 DRINQUE)');
  lines.push(`- Pré-Batch da garrafa: ${formatPtNumber(result.preBatchPourPerDrinkMl, 1)} ml`);
  if (result.freshIngredients.length > 0) {
    lines.push('Adicionar separado na hora:');
    result.freshIngredients.forEach((item) => {
      lines.push(`+ ${item.name}: ${formatPreBatchQuantity(item.perDrinkQty, item.unit)}`);
    });
  } else {
    lines.push('(Todos os ingredientes já estão na garrafa de pré-batch.)');
  }

  if (form.method.trim()) {
    lines.push(`Preparo: ${form.method.trim()}`);
  }
  if (form.glass.trim()) {
    lines.push(`Copo: ${form.glass.trim()}`);
  }
  if (form.ice.trim()) {
    lines.push(`Gelo: ${form.ice.trim()}`);
  }
  if (form.garnish.trim()) {
    lines.push(`Guarnição: ${form.garnish.trim()}`);
  }
  if (form.notes.trim()) {
    lines.push(`Notas: ${form.notes.trim()}`);
  }

  return lines.join('\n');
}

export function normalizePreBatchForm(raw: unknown): PreBatchFormState {
  const base = createInitialPreBatchForm();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;

  const targetMode: PreBatchTargetMode =
    obj.targetMode === 'servings' ? 'servings' : 'bottle';
  const roundingMode: PreBatchRoundingMode =
    obj.roundingMode === 'exact_bottle' ? 'exact_bottle' : 'whole_servings';

  const ingredients: PreBatchIngredientEntry[] = Array.isArray(obj.ingredients)
    ? obj.ingredients
        .map((item, idx): PreBatchIngredientEntry | null => {
          if (!item || typeof item !== 'object') return null;
          const r = item as Record<string, unknown>;
          const unit: PreBatchUnit =
            typeof r.unit === 'string' && VALID_UNITS.includes(r.unit as PreBatchUnit)
              ? (r.unit as PreBatchUnit)
              : 'ml';
          const sourceKind =
            r.sourceKind === 'base' || r.sourceKind === 'batch' || r.sourceKind === 'custom'
              ? r.sourceKind
              : 'custom';
          return {
            id:
              typeof r.id === 'string' && r.id.trim()
                ? r.id.trim()
                : `pb-ing-norm-${idx + 1}`,
            name: typeof r.name === 'string' ? r.name : '',
            quantity:
              typeof r.quantity === 'string'
                ? r.quantity
                : typeof r.quantity === 'number'
                  ? String(r.quantity)
                  : '',
            unit,
            inPreBatch: typeof r.inPreBatch === 'boolean' ? r.inPreBatch : true,
            abvPercent:
              typeof r.abvPercent === 'string'
                ? r.abvPercent
                : typeof r.abvPercent === 'number'
                  ? String(r.abvPercent)
                  : '',
            sourceKind,
            sourceId: typeof r.sourceId === 'string' ? r.sourceId : undefined,
          };
        })
        .filter((x): x is PreBatchIngredientEntry => x !== null)
    : base.ingredients;

  let glass = typeof obj.glass === 'string' ? obj.glass : '';
  let ice = typeof obj.ice === 'string' ? obj.ice : '';
  let garnish = typeof obj.garnish === 'string' ? obj.garnish : '';

  // Backward-compatible migration for recipes saved with the combined glassAndGarnish field
  if (!glass && !ice && !garnish && typeof obj.glassAndGarnish === 'string' && obj.glassAndGarnish.trim()) {
    const parts = obj.glassAndGarnish
      .split('·')
      .map((p) => p.trim())
      .filter(Boolean);
    glass = parts[0] ?? '';
    ice = parts[1] ?? '';
    garnish = parts.slice(2).join(' · ');
  }

  return {
    name: typeof obj.name === 'string' ? obj.name : '',
    method: typeof obj.method === 'string' ? obj.method : '',
    glass,
    ice,
    garnish,
    ingredients,
    targetMode,
    bottleVolumeMl:
      typeof obj.bottleVolumeMl === 'string'
        ? obj.bottleVolumeMl
        : typeof obj.bottleVolumeMl === 'number'
          ? String(obj.bottleVolumeMl)
          : '750',
    bottleCount:
      typeof obj.bottleCount === 'string'
        ? obj.bottleCount
        : typeof obj.bottleCount === 'number'
          ? String(obj.bottleCount)
          : '1',
    roundingMode,
    targetServings:
      typeof obj.targetServings === 'string'
        ? obj.targetServings
        : typeof obj.targetServings === 'number'
          ? String(obj.targetServings)
          : '12',
    dilutionPercent:
      typeof obj.dilutionPercent === 'string'
        ? obj.dilutionPercent
        : typeof obj.dilutionPercent === 'number'
          ? String(obj.dilutionPercent)
          : '0',
    notes: typeof obj.notes === 'string' ? obj.notes : '',
  };
}

export function buildSavedPreBatchRecipe(
  form: PreBatchFormState,
  existingId?: string
): SavedPreBatchRecipe {
  const normalized = normalizePreBatchForm(form);
  const calc = calculatePreBatch(normalized);
  return {
    id: existingId ?? `prebatch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    savedAt: new Date().toISOString(),
    form: normalized,
    summary: {
      totalPreBatchVolumeMl: calc.totalPreBatchVolumeMl,
      servingsCount: calc.servingsCount,
      preBatchPourPerDrinkMl: calc.preBatchPourPerDrinkMl,
      bottleVolumeMl: calc.bottleVolumeMl,
      freshCount: calc.freshIngredients.length,
      estimatedPreBatchAbv: calc.estimatedPreBatchAbv,
    },
  };
}

export function normalizeSavedPreBatchRecipe(
  raw: unknown,
  fallbackId: string
): SavedPreBatchRecipe | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!obj.form || typeof obj.form !== 'object') return null;

  const form = normalizePreBatchForm(obj.form);
  const calc = calculatePreBatch(form);
  const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : fallbackId;
  const savedAt =
    typeof obj.savedAt === 'string' && !Number.isNaN(Date.parse(obj.savedAt))
      ? obj.savedAt
      : new Date().toISOString();

  return {
    id,
    savedAt,
    form,
    summary: {
      totalPreBatchVolumeMl: calc.totalPreBatchVolumeMl,
      servingsCount: calc.servingsCount,
      preBatchPourPerDrinkMl: calc.preBatchPourPerDrinkMl,
      bottleVolumeMl: calc.bottleVolumeMl,
      freshCount: calc.freshIngredients.length,
      estimatedPreBatchAbv: calc.estimatedPreBatchAbv,
    },
  };
}
