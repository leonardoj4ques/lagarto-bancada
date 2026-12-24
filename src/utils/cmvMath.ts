import type {
  BaseLiquidItem,
  BatchFormState,
  BotanicalItem,
  CalculationResult,
  CmvCalculationResult,
  CmvHealthLabel,
  CmvIngredientBreakdown,
  CmvIngredientEntry,
  CmvIngredientUnit,
  CmvMode,
  CmvPackagingScope,
  CmvRecipeForm,
  SavedCmvSheet,
  ValidationIssue,
} from '../types/infusion';
import {
  formatPtNumber,
  formatScaledInputValue,
  parseLocaleNumber,
  resolveBrandName,
} from './infusionMath';
import { formatBrlInputFromNumber, parseBrlInput } from './inputMasks';

export function formatBrl(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `R$ ${formatPtNumber(safe, 2)}`;
}

/**
 * Mode-aware CMV health classifier:
 * - Drinque / Dose no bar: Ótimo <= 25%, Saudável <= 35%, Atenção > 35%
 * - Garrafa / Lote fechado: Ótimo <= 35%, Saudável <= 50%, Atenção > 50%
 */
export function classifyCmvHealth(
  cmvPercent: number,
  mode: CmvMode = 'drinque'
): CmvHealthLabel {
  const optimalMax = mode === 'infusao' ? 35 : 25;
  const healthyMax = mode === 'infusao' ? 50 : 35;
  if (!Number.isFinite(cmvPercent) || cmvPercent <= optimalMax) return 'Ótimo';
  if (cmvPercent <= healthyMax) return 'Saudável';
  return 'Atenção';
}

export function getDefaultTargetCmv(mode: CmvMode): string {
  return mode === 'infusao' ? '40' : '25';
}

export function createInitialCmvForm(mode: CmvMode = 'drinque'): CmvRecipeForm {
  return {
    mode,
    name: '',
    category: mode === 'infusao' ? 'Garrafa / Lote' : 'Coquetel autoral',
    ingredients: [],
    packagingCostBrl: '',
    packagingCostScope: 'per_unit',
    yieldServings: '1',
    yieldVolumeMl: '',
    salePriceBrl: '',
    targetCmvPercent: getDefaultTargetCmv(mode),
    notes: '',
  };
}

/**
 * Deterministic CMV (Custo de Mercadoria Vendida) engine for cocktails, pours,
 * and artisanal infusion bottles/batches.
 */
export function calculateCmv(form: CmvRecipeForm): CmvCalculationResult {
  const issues: ValidationIssue[] = [];
  const rawBreakdown: Omit<CmvIngredientBreakdown, 'sharePercent'>[] = [];
  let ingredientsCostBrl = 0;

  form.ingredients.forEach((item, idx) => {
    const label = item.name.trim() || `Insumo ${idx + 1}`;
    const qty = parseLocaleNumber(item.quantity);
    const pkgPrice = parseBrlInput(item.packagePriceBrl);
    const pkgSize = parseLocaleNumber(item.packageSize);
    const loss = parseLocaleNumber(item.lossPercent || '0');

    let safeQty = 0;
    if (qty !== null) {
      if (Number.isNaN(qty) || qty < 0) {
        issues.push({
          field: `cmv-${item.id}-qty`,
          message: `Quantidade inválida em "${label}".`,
          severity: 'error',
        });
      } else {
        safeQty = qty;
      }
    }

    let safePkgPrice = 0;
    if (pkgPrice !== null) {
      if (Number.isNaN(pkgPrice) || pkgPrice < 0) {
        issues.push({
          field: `cmv-${item.id}-price`,
          message: `Preço pago inválido em "${label}".`,
          severity: 'error',
        });
      } else {
        safePkgPrice = pkgPrice;
      }
    }

    let safePkgSize = 0;
    if (pkgSize !== null) {
      if (Number.isNaN(pkgSize) || pkgSize <= 0) {
        issues.push({
          field: `cmv-${item.id}-size`,
          message: `Tamanho da embalagem de "${label}" deve ser maior que zero.`,
          severity: 'error',
        });
      } else {
        safePkgSize = pkgSize;
      }
    } else if (safePkgPrice > 0 && safeQty > 0) {
      issues.push({
        field: `cmv-${item.id}-size`,
        message: `Informe o tamanho da embalagem comprada de "${label}" para calcular o custo unitário.`,
        severity: 'warning',
      });
    }

    let safeLoss = 0;
    if (loss !== null) {
      if (Number.isNaN(loss) || loss < 0 || loss >= 100) {
        issues.push({
          field: `cmv-${item.id}-loss`,
          message: `Perda (%) de "${label}" deve ficar entre 0% e 99%.`,
          severity: 'error',
        });
      } else {
        safeLoss = loss;
      }
    }

    const effectiveQuantity = safeLoss > 0 ? safeQty / (1 - safeLoss / 100) : safeQty;
    const unitCostBrl = safePkgSize > 0 ? safePkgPrice / safePkgSize : 0;
    const lineCostBrl = effectiveQuantity * unitCostBrl;

    ingredientsCostBrl += lineCostBrl;
    rawBreakdown.push({
      id: item.id,
      name: label,
      unit: item.unit,
      quantity: safeQty,
      effectiveQuantity,
      unitCostBrl,
      lineCostBrl,
    });
  });

  const servingsParsed = parseLocaleNumber(form.yieldServings || '1');
  let yieldServings = 1;
  if (servingsParsed !== null) {
    if (Number.isNaN(servingsParsed) || servingsParsed <= 0) {
      issues.push({
        field: 'yieldServings',
        message: 'Rendimento (doses ou frascos) deve ser maior que zero.',
        severity: 'error',
      });
    } else {
      yieldServings = servingsParsed;
    }
  }

  const pkgCostParsed = parseBrlInput(form.packagingCostBrl);
  let rawPackagingInputBrl = 0;
  if (pkgCostParsed !== null) {
    if (Number.isNaN(pkgCostParsed) || pkgCostParsed < 0) {
      issues.push({
        field: 'packagingCostBrl',
        message: 'Custo de embalagem / guarnição não pode ser negativo.',
        severity: 'error',
      });
    } else {
      rawPackagingInputBrl = pkgCostParsed;
    }
  }

  const packagingScope: CmvPackagingScope = form.packagingCostScope ?? 'total';
  const packagingCostBrl =
    packagingScope === 'per_unit'
      ? rawPackagingInputBrl * yieldServings
      : rawPackagingInputBrl;

  const volumeParsed = parseLocaleNumber(form.yieldVolumeMl);
  let yieldVolumeMl = 0;
  if (volumeParsed !== null) {
    if (Number.isNaN(volumeParsed) || volumeParsed < 0) {
      issues.push({
        field: 'yieldVolumeMl',
        message: 'Volume útil (ml) não pode ser negativo.',
        severity: 'error',
      });
    } else {
      yieldVolumeMl = volumeParsed;
    }
  }

  const saleParsed = parseBrlInput(form.salePriceBrl);
  let salePriceBrl = 0;
  if (saleParsed !== null) {
    if (Number.isNaN(saleParsed) || saleParsed < 0) {
      issues.push({
        field: 'salePriceBrl',
        message: 'Preço de venda não pode ser negativo.',
        severity: 'error',
      });
    } else {
      salePriceBrl = saleParsed;
    }
  }

  const targetParsed = parseLocaleNumber(form.targetCmvPercent);
  let targetCmvPercent = 0;
  if (targetParsed !== null) {
    if (Number.isNaN(targetParsed) || targetParsed <= 0 || targetParsed >= 100) {
      issues.push({
        field: 'targetCmvPercent',
        message: 'Meta de CMV deve ficar entre 1% e 99%.',
        severity: 'error',
      });
    } else {
      targetCmvPercent = targetParsed;
    }
  }

  const totalBatchCostBrl = ingredientsCostBrl + packagingCostBrl;
  const costPerServingBrl =
    yieldServings > 0 ? totalBatchCostBrl / yieldServings : totalBatchCostBrl;
  const hasValidCost = totalBatchCostBrl > 0;

  // Liquid cost per liter/dose uses ingredient cost when packaging is per-bottle or total batch cost when no bottle packaging
  const costPerLiterBrl =
    hasValidCost && yieldVolumeMl > 0 ? (totalBatchCostBrl / yieldVolumeMl) * 1000 : null;
  const costPer50mlDoseBrl =
    hasValidCost && yieldVolumeMl > 0 ? (totalBatchCostBrl / yieldVolumeMl) * 50 : null;

  const cmvPercent =
    hasValidCost && salePriceBrl > 0 ? (costPerServingBrl / salePriceBrl) * 100 : null;
  const grossProfitBrl = salePriceBrl > 0 ? salePriceBrl - costPerServingBrl : null;
  const grossMarginPercent =
    salePriceBrl > 0 ? ((salePriceBrl - costPerServingBrl) / salePriceBrl) * 100 : null;
  const targetMarkupMultiplier =
    targetCmvPercent > 0 && targetCmvPercent < 100 ? 100 / targetCmvPercent : null;
  const realMarkupMultiplier =
    hasValidCost && salePriceBrl > 0 && costPerServingBrl > 0
      ? salePriceBrl / costPerServingBrl
      : null;
  const suggestedPriceBrl =
    hasValidCost && targetCmvPercent > 0 && targetCmvPercent < 100
      ? costPerServingBrl / (targetCmvPercent / 100)
      : null;

  const healthLabel =
    cmvPercent !== null ? classifyCmvHealth(cmvPercent, form.mode) : null;

  const breakdown: CmvIngredientBreakdown[] = rawBreakdown.map((item) => ({
    ...item,
    sharePercent: totalBatchCostBrl > 0 ? (item.lineCostBrl / totalBatchCostBrl) * 100 : 0,
  }));

  return {
    ingredientsCostBrl,
    packagingCostBrl,
    totalBatchCostBrl,
    yieldServings,
    costPerServingBrl,
    yieldVolumeMl,
    costPerLiterBrl,
    costPer50mlDoseBrl,
    salePriceBrl,
    cmvPercent,
    grossProfitBrl,
    grossMarginPercent,
    targetCmvPercent,
    targetMarkupMultiplier,
    realMarkupMultiplier,
    suggestedPriceBrl,
    healthLabel,
    hasValidCost,
    breakdown,
    issues,
  };
}

/**
 * Converts an infusion batch (active calculator or saved batch) into a pre-filled CMV form,
 * automatically inheriting purchase costs configured in the user's Biblioteca.
 */
export function buildCmvFromInfusionBatch(
  form: BatchFormState,
  result: CalculationResult,
  bases: BaseLiquidItem[],
  library: BotanicalItem[]
): CmvRecipeForm {
  const ingredients: CmvIngredientEntry[] = [];
  const baseById = new Map(bases.map((b) => [b.id, b]));
  const fruitById = new Map(library.map((f) => [f.id, f]));

  form.liquids.forEach((liq, idx) => {
    const vol = parseLocaleNumber(liq.volumeMl);
    if (vol === null || Number.isNaN(vol) || vol <= 0) return;
    const matched = liq.baseId ? baseById.get(liq.baseId) : undefined;
    ingredients.push({
      id: `cmv-liq-${idx + 1}-${Date.now()}`,
      name: liq.name.trim() || `Líquido ${idx + 1}`,
      sourceKind: 'base',
      sourceId: liq.baseId,
      quantity: liq.volumeMl,
      unit: 'ml',
      packagePriceBrl: formatBrlInputFromNumber(matched?.purchasePriceBrl),
      packageSize:
        matched?.purchasePackageSize !== undefined
          ? formatScaledInputValue(matched.purchasePackageSize)
          : '1000',
      lossPercent: '0',
    });
  });

  form.fruits.forEach((fruit, idx) => {
    const w = parseLocaleNumber(fruit.weightG);
    if (w === null || Number.isNaN(w) || w <= 0) return;
    const matched = fruit.botanicalId ? fruitById.get(fruit.botanicalId) : undefined;
    ingredients.push({
      id: `cmv-fruit-${idx + 1}-${Date.now()}`,
      name: fruit.name.trim() || `Botânico ${idx + 1}`,
      sourceKind: 'fruit',
      sourceId: fruit.botanicalId,
      quantity: fruit.weightG,
      unit: 'g',
      packagePriceBrl: formatBrlInputFromNumber(matched?.purchasePriceBrl),
      packageSize:
        matched?.purchasePackageSize !== undefined
          ? formatScaledInputValue(matched.purchasePackageSize)
          : '1000',
      lossPercent: '0',
    });
  });

  const solidSugar = parseLocaleNumber(form.sugarGrams);
  if (solidSugar !== null && !Number.isNaN(solidSugar) && solidSugar > 0) {
    ingredients.push({
      id: `cmv-sugar-${Date.now()}`,
      name: 'Açúcar sólido',
      sourceKind: 'custom',
      quantity: form.sugarGrams,
      unit: 'g',
      packagePriceBrl: '',
      packageSize: '1000',
      lossPercent: '0',
    });
  }

  const effectiveVolume = result.yieldStats
    ? result.yieldStats.recoveredVolumeMl
    : result.theoreticalTotalMl;

  const bottleVol = parseLocaleNumber(form.bottleVolumeMl);
  let servings = 1;
  if (result.yieldStats && result.yieldStats.fullBottles > 0) {
    servings = result.yieldStats.fullBottles;
  } else if (bottleVol !== null && !Number.isNaN(bottleVol) && bottleVol > 0 && effectiveVolume > 0) {
    servings = Math.max(1, Math.floor(effectiveVolume / bottleVol));
  }

  const recipeName = form.recipeName.trim();
  const batchCode = form.batchCode.trim();
  const title =
    recipeName && batchCode
      ? `${recipeName} (Lote ${batchCode})`
      : recipeName || (batchCode ? `Lote ${batchCode}` : 'Infusão importada');

  return {
    mode: 'infusao',
    name: title,
    category: 'Garrafa / Lote',
    ingredients,
    packagingCostBrl: '',
    packagingCostScope: 'per_unit',
    yieldServings: String(servings),
    yieldVolumeMl: effectiveVolume > 0 ? formatScaledInputValue(effectiveVolume) : '',
    salePriceBrl: '',
    targetCmvPercent: getDefaultTargetCmv('infusao'),
    notes: form.benchNotes.trim(),
  };
}

export function formatCmvSheetText(
  form: CmvRecipeForm,
  result: CmvCalculationResult,
  options?: { brandName?: string }
): string {
  const brand = resolveBrandName(options?.brandName);
  const title = form.name.trim() || (form.mode === 'infusao' ? 'Lote de Infusão' : 'Drinque');
  const unitLabel = form.mode === 'infusao' ? 'frasco/unidade' : 'dose/drinque';

  const lines: string[] = [
    `${brand} | FICHA DE CMV`,
    '========================================',
    `Bebida: ${title}`,
    `Tipo: ${form.mode === 'infusao' ? 'Garrafa / Lote de Infusão' : 'Drinque / Coquetel'}`,
  ];

  if (form.category.trim()) {
    lines.push(`Categoria: ${form.category.trim()}`);
  }

  lines.push('', 'INSUMOS:');
  if (result.breakdown.length === 0) {
    lines.push('  - Nenhum insumo informado');
  } else {
    result.breakdown.forEach((item) => {
      lines.push(
        `  - ${item.name}: ${formatPtNumber(item.quantity, item.quantity % 1 === 0 ? 0 : 1)} ${item.unit} · ${formatBrl(item.lineCostBrl)} (${formatPtNumber(item.sharePercent, 0)}%)`
      );
    });
  }

  if (result.packagingCostBrl > 0) {
    lines.push(`Embalagem / rótulo / guarnição (total): ${formatBrl(result.packagingCostBrl)}`);
  }

  lines.push(
    '',
    'RESUMO DE CUSTO E PREÇO:',
    `• Custo total da receita: ${formatBrl(result.totalBatchCostBrl)}`,
    `• Rendimento: ${formatPtNumber(result.yieldServings, result.yieldServings % 1 === 0 ? 0 : 1)} ${
      result.yieldServings === 1 ? unitLabel : 'unidades'
    }`,
    `• Custo por ${unitLabel}: ${formatBrl(result.costPerServingBrl)}`
  );

  if (result.costPerLiterBrl !== null) {
    lines.push(`• Custo por litro: ${formatBrl(result.costPerLiterBrl)} / L`);
  }
  if (result.costPer50mlDoseBrl !== null) {
    lines.push(`• Custo por dose (50 ml): ${formatBrl(result.costPer50mlDoseBrl)}`);
  }
  if (result.salePriceBrl > 0 && result.cmvPercent !== null) {
    lines.push(
      `• Preço de venda: ${formatBrl(result.salePriceBrl)}`,
      `• CMV real: ${formatPtNumber(result.cmvPercent, 1)}% (${result.healthLabel})`,
      `• Lucro bruto: ${formatBrl(result.grossProfitBrl ?? 0)} (${formatPtNumber(
        result.grossMarginPercent ?? 0,
        1
      )}%)`
    );
  }
  if (result.suggestedPriceBrl !== null) {
    lines.push(
      `• Preço sugerido (CMV alvo ${formatPtNumber(result.targetCmvPercent, 0)}%): ${formatBrl(
        result.suggestedPriceBrl
      )}`
    );
  }
  if (form.notes.trim()) {
    lines.push('', `Observações: ${form.notes.trim()}`);
  }

  return lines.join('\n');
}

const VALID_UNITS = new Set<CmvIngredientUnit>(['ml', 'g', 'un']);

export function normalizeCmvRecipeForm(raw: unknown): CmvRecipeForm {
  if (!raw || typeof raw !== 'object') {
    return createInitialCmvForm();
  }
  const rec = raw as Record<string, unknown>;
  const mode: CmvMode = rec.mode === 'infusao' ? 'infusao' : 'drinque';

  const ingredients: CmvIngredientEntry[] = Array.isArray(rec.ingredients)
    ? rec.ingredients.map((item, idx) => {
        const entry = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        const unit: CmvIngredientUnit = VALID_UNITS.has(entry.unit as CmvIngredientUnit)
          ? (entry.unit as CmvIngredientUnit)
          : 'ml';
        const sourceKind =
          entry.sourceKind === 'base' ||
          entry.sourceKind === 'fruit' ||
          entry.sourceKind === 'batch'
            ? entry.sourceKind
            : 'custom';
        return {
          id: typeof entry.id === 'string' && entry.id ? entry.id : `cmv-norm-${idx + 1}`,
          name: typeof entry.name === 'string' ? entry.name : '',
          sourceKind,
          sourceId: typeof entry.sourceId === 'string' ? entry.sourceId : undefined,
          quantity:
            entry.quantity !== undefined && entry.quantity !== null ? String(entry.quantity) : '',
          unit,
          packagePriceBrl:
            entry.packagePriceBrl !== undefined && entry.packagePriceBrl !== null
              ? String(entry.packagePriceBrl)
              : '',
          packageSize:
            entry.packageSize !== undefined && entry.packageSize !== null
              ? String(entry.packageSize)
              : '1000',
          lossPercent:
            entry.lossPercent !== undefined && entry.lossPercent !== null
              ? String(entry.lossPercent)
              : '0',
        };
      })
    : [];

  const packagingCostScope: CmvPackagingScope =
    rec.packagingCostScope === 'per_unit' || rec.packagingCostScope === 'total'
      ? rec.packagingCostScope
      : 'total';

  return {
    mode,
    name: typeof rec.name === 'string' ? rec.name : '',
    category:
      typeof rec.category === 'string'
        ? rec.category
        : mode === 'infusao'
          ? 'Garrafa / Lote'
          : 'Coquetel autoral',
    ingredients,
    packagingCostBrl:
      rec.packagingCostBrl !== undefined && rec.packagingCostBrl !== null
        ? String(rec.packagingCostBrl)
        : '',
    packagingCostScope,
    yieldServings:
      rec.yieldServings !== undefined &&
      rec.yieldServings !== null &&
      String(rec.yieldServings) !== ''
        ? String(rec.yieldServings)
        : '1',
    yieldVolumeMl:
      rec.yieldVolumeMl !== undefined && rec.yieldVolumeMl !== null
        ? String(rec.yieldVolumeMl)
        : '',
    salePriceBrl:
      rec.salePriceBrl !== undefined && rec.salePriceBrl !== null ? String(rec.salePriceBrl) : '',
    targetCmvPercent:
      rec.targetCmvPercent !== undefined &&
      rec.targetCmvPercent !== null &&
      String(rec.targetCmvPercent) !== ''
        ? String(rec.targetCmvPercent)
        : getDefaultTargetCmv(mode),
    notes: typeof rec.notes === 'string' ? rec.notes : '',
  };
}

export function normalizeSavedCmvSheet(raw: unknown, fallbackId: string): SavedCmvSheet | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  if (!rec.form || typeof rec.form !== 'object') return null;

  const form = normalizeCmvRecipeForm(rec.form);
  const calc = calculateCmv(form);

  return {
    id: typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : fallbackId,
    savedAt: typeof rec.savedAt === 'string' ? rec.savedAt : new Date().toISOString(),
    form,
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
}
