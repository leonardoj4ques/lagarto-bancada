export type BotanicalCategory = 'fruta_fresca' | 'raiz_fresco' | 'seco_especiaria';

export interface BotanicalItem {
  id: string;
  name: string;
  category: BotanicalCategory;
  defaultMoisture: number; // 0 to 100 (%)
  defaultUsablePulp: number; // 0 to 100 (%), default 100
  purchasePriceBrl?: number; // optional purchase price in BRL
  purchasePackageSize?: number; // optional package weight in grams
  notes?: string;
  isFactory?: boolean;
}

export type BaseLiquidCategory = 'destilado' | 'xarope' | 'agua_suco';

export interface BaseLiquidItem {
  id: string;
  name: string;
  category: BaseLiquidCategory;
  defaultAbv: number; // 0 to 100 (% v/v)
  defaultSugarGPerMl: number; // >= 0 (g/ml)
  purchasePriceBrl?: number; // optional purchase price in BRL
  purchasePackageSize?: number; // optional bottle/package volume in ml
  notes?: string;
  isFactory?: boolean;
}

export type ExtractionModeId = 'longa_100' | 'curta_80' | 'seco_0' | 'custom';

export interface LiquidEntry {
  id: string;
  baseId?: string;
  name: string;
  volumeMl: string;
  abvPercent: string;
  sugarGPerMl: string;
}

export interface FruitEntry {
  id: string;
  botanicalId: string;
  name: string;
  weightG: string;
  usablePulpPercent: string;
  moisturePercent: string;
  extractionMode: ExtractionModeId;
  extractionFactorPercent: string;
}

export interface BenchPreferences {
  brandName: string;
  defaultBottleVolumeMl: string;
  defaultBaseId: string; // BaseLiquidItem.id or '' for "Começar vazio"
}

export type BatchStatus = 'macerando' | 'filtrado' | 'envasado';

export interface BatchFormState {
  recipeName: string;
  batchCode: string;
  origin: string;
  startDate: string; // YYYY-MM-DD
  macerationDays: string;
  bottleVolumeMl: string;
  benchNotes: string;
  liquids: LiquidEntry[];
  fruits: FruitEntry[];
  sugarGrams: string;
  recoveredVolumeMl: string;
}

export interface ValidationIssue {
  field: string;
  message: string;
  severity: 'error' | 'warning';
}

export interface YieldCalculation {
  recoveredVolumeMl: number;
  pomaceLossMl: number;
  pomaceLossPercent: number;
  exceedsTheoretical: boolean;
  bottleVolumeMl: number;
  fullBottles: number;
  remainderMl: number;
}

export type SweetnessProfileLabel =
  | 'Seco'
  | 'Levemente adocicado'
  | 'Doce / Infusão adocicada'
  | 'Perfil licor';

export interface CalculationResult {
  pureAlcoholMl: number;
  baseLiquidsMl: number;
  fruitWaterMl: number;
  sugarVolumeMl: number;
  theoreticalTotalMl: number;
  estimatedAbv: number;
  roundedAbv: number;
  hasValidVolume: boolean;
  syrupSugarGrams: number;
  solidSugarGrams: number;
  totalAddedSugarGrams: number;
  addedSweetnessGPerL: number;
  sweetnessProfile: SweetnessProfileLabel;
  predictedFilterDateIso: string | null;
  yieldStats: YieldCalculation | null;
  issues: ValidationIssue[];
}

export interface ReverseAbvAdjustment {
  mode: 'none' | 'dilute' | 'fortify' | 'invalid';
  volumeToAddMl: number;
  message?: string;
}

export interface SavedBatch {
  id: string;
  savedAt: string; // ISO string
  status: BatchStatus;
  predictedFilterDateIso: string | null;
  benchNotes: string;
  form: BatchFormState;
  summary: {
    estimatedAbv: number;
    roundedAbv: number;
    theoreticalTotalMl: number;
    addedSweetnessGPerL: number;
    sweetnessProfile: SweetnessProfileLabel;
    recoveredVolumeMl: number | null;
    fullBottles: number | null;
    remainderMl: number | null;
    fruitsLabel: string;
  };
}

export type CmvMode = 'drinque' | 'infusao';
export type CmvIngredientUnit = 'ml' | 'g' | 'un';
export type CmvHealthLabel = 'Ótimo' | 'Saudável' | 'Atenção';

export interface CmvIngredientEntry {
  id: string;
  name: string;
  sourceKind: 'base' | 'fruit' | 'batch' | 'custom';
  sourceId?: string;
  quantity: string;
  unit: CmvIngredientUnit;
  packagePriceBrl: string;
  packageSize: string;
  lossPercent: string;
}

export type CmvPackagingScope = 'per_unit' | 'total';

export interface CmvRecipeForm {
  mode: CmvMode;
  name: string;
  category: string;
  ingredients: CmvIngredientEntry[];
  packagingCostBrl: string;
  packagingCostScope?: CmvPackagingScope;
  yieldServings: string;
  yieldVolumeMl: string;
  salePriceBrl: string;
  targetCmvPercent: string;
  notes: string;
}

export interface CmvIngredientBreakdown {
  id: string;
  name: string;
  unit: CmvIngredientUnit;
  quantity: number;
  effectiveQuantity: number;
  unitCostBrl: number;
  lineCostBrl: number;
  sharePercent: number;
}

export interface CmvCalculationResult {
  ingredientsCostBrl: number;
  packagingCostBrl: number;
  totalBatchCostBrl: number;
  yieldServings: number;
  costPerServingBrl: number;
  yieldVolumeMl: number;
  costPerLiterBrl: number | null;
  costPer50mlDoseBrl: number | null;
  salePriceBrl: number;
  cmvPercent: number | null;
  grossProfitBrl: number | null;
  grossMarginPercent: number | null;
  targetCmvPercent: number;
  targetMarkupMultiplier: number | null;
  realMarkupMultiplier: number | null;
  suggestedPriceBrl: number | null;
  healthLabel: CmvHealthLabel | null;
  hasValidCost: boolean;
  breakdown: CmvIngredientBreakdown[];
  issues: ValidationIssue[];
}

export interface SavedCmvSheet {
  id: string;
  savedAt: string;
  form: CmvRecipeForm;
  summary: {
    totalBatchCostBrl: number;
    costPerServingBrl: number;
    salePriceBrl: number;
    cmvPercent: number | null;
    grossProfitBrl: number | null;
    suggestedPriceBrl: number | null;
    healthLabel: CmvHealthLabel | null;
    yieldVolumeMl: number;
    costPerLiterBrl: number | null;
  };
}

export type PreBatchUnit = 'ml' | 'dash' | 'gota' | 'g' | 'un';
export type PreBatchTargetMode = 'bottle' | 'servings';
export type PreBatchRoundingMode = 'exact_bottle' | 'whole_servings';

export interface PreBatchIngredientEntry {
  id: string;
  name: string;
  quantity: string;
  unit: PreBatchUnit;
  inPreBatch: boolean;
  abvPercent?: string;
  sourceKind?: 'base' | 'batch' | 'custom';
  sourceId?: string;
}

export interface PreBatchFormState {
  name: string;
  method: string;
  glass: string;
  ice: string;
  garnish: string;
  ingredients: PreBatchIngredientEntry[];
  targetMode: PreBatchTargetMode;
  bottleVolumeMl: string;
  bottleCount: string;
  roundingMode: PreBatchRoundingMode;
  targetServings: string;
  dilutionPercent: string;
  notes: string;
}

export interface PreBatchCalculatedIngredient {
  id: string;
  name: string;
  unit: PreBatchUnit;
  inPreBatch: boolean;
  perDrinkQty: number;
  perDrinkVolumeMl: number;
  batchQty: number;
  batchVolumeMl: number;
  sharePercent: number;
}

export type PreBatchFreezerStatus = 'freezer_safe' | 'slush_risk' | 'fridge_only';

export interface PreBatchCalculationResult {
  hasValidBatch: boolean;
  preBatchDoseBaseMl: number;
  dilutionPercent: number;
  dilutionPerDrinkMl: number;
  preBatchPourPerDrinkMl: number;
  freshLiquidsPerDrinkMl: number;
  totalDrinkVolumeMl: number;
  bottleVolumeMl: number;
  bottleCount: number;
  targetCapacityMl: number;
  servingsCount: number;
  totalPreBatchVolumeMl: number;
  totalDilutionWaterMl: number;
  headspaceMl: number;
  bottlesNeededExact: number | null;
  fullBottles: number;
  remainderMl: number;
  estimatedPreBatchAbv: number | null;
  freezerStatus: PreBatchFreezerStatus | null;
  batchIngredients: PreBatchCalculatedIngredient[];
  freshIngredients: PreBatchCalculatedIngredient[];
  issues: ValidationIssue[];
}

export interface SavedPreBatchRecipe {
  id: string;
  savedAt: string;
  form: PreBatchFormState;
  summary: {
    totalPreBatchVolumeMl: number;
    servingsCount: number;
    preBatchPourPerDrinkMl: number;
    bottleVolumeMl: number;
    freshCount: number;
    estimatedPreBatchAbv: number | null;
  };
}

export interface BackupPayload {
  version: number;
  app: 'LAGARTO';
  exportedAt: string;
  library: BotanicalItem[];
  bases: BaseLiquidItem[];
  batches: SavedBatch[];
  preferences?: BenchPreferences;
  cmvSheets?: SavedCmvSheet[];
  preBatchRecipes?: SavedPreBatchRecipe[];
}

export type AppTab = 'calculadora' | 'prebatch' | 'cmv' | 'biblioteca' | 'lotes';
export type LibrarySubTab = 'frutas' | 'bases';
