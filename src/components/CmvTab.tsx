import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  BookmarkCheck,
  Check,
  Coins,
  Copy,
  CopyPlus,
  FlaskConical,
  GlassWater,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useDialogA11y } from '../hooks/useDialogA11y';
import type {
  BaseLiquidItem,
  BatchFormState,
  BotanicalItem,
  CalculationResult,
  CmvCalculationResult,
  CmvIngredientEntry,
  CmvIngredientUnit,
  CmvMode,
  CmvPackagingScope,
  CmvRecipeForm,
  SavedBatch,
  SavedCmvSheet,
} from '../types/infusion';
import {
  buildCmvFromInfusionBatch,
  formatBrl,
  formatCmvSheetText,
  getDefaultTargetCmv,
} from '../utils/cmvMath';
import {
  calculateInfusion,
  formatPtNumber,
  formatScaledInputValue,
  normalizeSearchText,
  parseLocaleNumber,
} from '../utils/infusionMath';
import { formatBrlInputFromNumber, parseBrlInput } from '../utils/inputMasks';
import { CurrencyInput } from './CurrencyInput';
import { InfoTooltip } from './InfoTooltip';

interface CmvTabProps {
  form: CmvRecipeForm;
  setForm: React.Dispatch<React.SetStateAction<CmvRecipeForm>>;
  result: CmvCalculationResult;
  sheets: SavedCmvSheet[];
  editingSheetLabel: string | null;
  activeInfusionForm: BatchFormState;
  activeInfusionResult: CalculationResult;
  savedBatches: SavedBatch[];
  bases: BaseLiquidItem[];
  library: BotanicalItem[];
  brandName: string;
  onSaveSheet: () => void;
  onUpdateSheet: () => void;
  onSaveSheetAsCopy: () => void;
  onEditSheet: (sheet: SavedCmvSheet) => void;
  onDuplicateSheet: (sheet: SavedCmvSheet) => void;
  onDeleteSheet: (id: string) => void;
  onExitEditMode: () => void;
  onClearForm: () => void;
  onNotify: (message: string) => void;
  justSaved: boolean;
}

const DRINK_CMV_PRESETS = [
  { pct: '20', mult: '5x' },
  { pct: '25', mult: '4x' },
  { pct: '30', mult: '3,3x' },
  { pct: '35', mult: '2,9x' },
] as const;

const BOTTLE_CMV_PRESETS = [
  { pct: '30', mult: '3,3x' },
  { pct: '40', mult: '2,5x' },
  { pct: '50', mult: '2x' },
  { pct: '60', mult: '1,7x' },
] as const;

const QUICK_ITEM_PRESETS: {
  name: string;
  unit: CmvIngredientUnit;
  quantity: string;
  packagePriceBrl: string;
  packageSize: string;
  forMode?: CmvMode;
}[] = [
  { name: 'Garrafa 500 ml', unit: 'un', quantity: '1', packagePriceBrl: '5,00', packageSize: '1', forMode: 'infusao' },
  { name: 'Rolha / tampa', unit: 'un', quantity: '1', packagePriceBrl: '1,50', packageSize: '1', forMode: 'infusao' },
  { name: 'Rótulo impresso', unit: 'un', quantity: '1', packagePriceBrl: '1,00', packageSize: '1', forMode: 'infusao' },
  { name: 'Gelo filtrado', unit: 'g', quantity: '150', packagePriceBrl: '12,00', packageSize: '5000', forMode: 'drinque' },
  { name: 'Limão / guarnição', unit: 'un', quantity: '1', packagePriceBrl: '1,20', packageSize: '1', forMode: 'drinque' },
  { name: 'Água tônica', unit: 'ml', quantity: '150', packagePriceBrl: '5,50', packageSize: '350', forMode: 'drinque' },
];

async function copyText(text: string): Promise<boolean> {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback
    }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export const CmvTab: React.FC<CmvTabProps> = ({
  form,
  setForm,
  result,
  sheets,
  editingSheetLabel,
  activeInfusionForm,
  activeInfusionResult,
  savedBatches,
  bases,
  library,
  brandName,
  onSaveSheet,
  onUpdateSheet,
  onSaveSheetAsCopy,
  onEditSheet,
  onDuplicateSheet,
  onDeleteSheet,
  onExitEditMode,
  onClearForm,
  onNotify,
  justSaved,
}) => {
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerTab, setPickerTab] = useState<'bases' | 'frutas' | 'infusoes'>('bases');
  const [pickerQuery, setPickerQuery] = useState('');
  const [batchImportOpen, setBatchImportOpen] = useState(false);
  const [sheetSearch, setSheetSearch] = useState('');
  const [sheetModeFilter, setSheetModeFilter] = useState<'all' | CmvMode>('all');
  const [copied, setCopied] = useState(false);

  const pickerDialogRef = useDialogA11y(pickerOpen, () => setPickerOpen(false));
  const batchDialogRef = useDialogA11y(batchImportOpen, () => setBatchImportOpen(false));

  const hasErrors = result.issues.some((i) => i.severity === 'error');
  const canSave = (form.name.trim().length > 0 || form.ingredients.length > 0) && !hasErrors;
  const isEditing = editingSheetLabel !== null;
  const isBottleMode = form.mode === 'infusao';
  const unitNoun = isBottleMode ? 'frasco' : 'dose';
  const packagingScope: CmvPackagingScope = form.packagingCostScope ?? 'per_unit';

  const cmvPresets = isBottleMode ? BOTTLE_CMV_PRESETS : DRINK_CMV_PRESETS;
  const visibleQuickPresets = useMemo(
    () =>
      QUICK_ITEM_PRESETS.filter((p) => !p.forMode || p.forMode === form.mode),
    [form.mode]
  );

  const sliderTargetValue = useMemo(() => {
    const parsed = parseLocaleNumber(form.targetCmvPercent);
    if (parsed === null || Number.isNaN(parsed)) return isBottleMode ? 40 : 25;
    return Math.max(15, Math.min(70, Math.round(parsed)));
  }, [form.targetCmvPercent, isBottleMode]);

  const infusionCmvSheets = useMemo(
    () => sheets.filter((s) => s.form.mode === 'infusao' && s.summary.yieldVolumeMl > 0),
    [sheets]
  );

  const filteredPickerBases = useMemo(() => {
    const q = normalizeSearchText(pickerQuery);
    return bases.filter((b) => !q || normalizeSearchText(b.name).includes(q));
  }, [bases, pickerQuery]);

  const filteredPickerFruits = useMemo(() => {
    const q = normalizeSearchText(pickerQuery);
    return library.filter((f) => !q || normalizeSearchText(f.name).includes(q));
  }, [library, pickerQuery]);

  const filteredPickerInfusions = useMemo(() => {
    const q = normalizeSearchText(pickerQuery);
    return infusionCmvSheets.filter(
      (s) => !q || normalizeSearchText(`${s.form.name} ${s.form.category}`).includes(q)
    );
  }, [infusionCmvSheets, pickerQuery]);

  const filteredSavedSheets = useMemo(() => {
    const q = normalizeSearchText(sheetSearch);
    return sheets.filter((s) => {
      if (sheetModeFilter !== 'all' && s.form.mode !== sheetModeFilter) return false;
      if (!q) return true;
      const hay = normalizeSearchText(
        `${s.form.name} ${s.form.category} ${s.form.notes} ${s.form.ingredients.map((i) => i.name).join(' ')}`
      );
      return hay.includes(q);
    });
  }, [sheets, sheetSearch, sheetModeFilter]);

  const handleModeChange = (nextMode: CmvMode) => {
    setForm((prev) => {
      const prevDefaultTarget = getDefaultTargetCmv(prev.mode);
      const isStillDefaultTarget =
        prev.targetCmvPercent.trim() === '' ||
        prev.targetCmvPercent.trim() === prevDefaultTarget ||
        prev.targetCmvPercent.trim() === '22' ||
        prev.targetCmvPercent.trim() === '25';

      return {
        ...prev,
        mode: nextMode,
        category:
          prev.category === 'Garrafa / Lote' ||
          prev.category === 'Coquetel autoral' ||
          !prev.category
            ? nextMode === 'infusao'
              ? 'Garrafa / Lote'
              : 'Coquetel autoral'
            : prev.category,
        targetCmvPercent: isStillDefaultTarget
          ? getDefaultTargetCmv(nextMode)
          : prev.targetCmvPercent,
      };
    });
  };

  const handleAddIngredient = (entry: Omit<CmvIngredientEntry, 'id'>) => {
    const id = `cmv-ing-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setForm((prev) => ({
      ...prev,
      ingredients: [...prev.ingredients, { id, ...entry }],
    }));
  };

  const handleUpdateIngredient = (id: string, patch: Partial<CmvIngredientEntry>) => {
    setForm((prev) => ({
      ...prev,
      ingredients: prev.ingredients.map((item) =>
        item.id === id ? { ...item, ...patch } : item
      ),
    }));
  };

  const handleRemoveIngredient = (id: string) => {
    setForm((prev) => ({
      ...prev,
      ingredients: prev.ingredients.filter((item) => item.id !== id),
    }));
    setExpandedIds((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const handleImportFromActiveBench = () => {
    const imported = buildCmvFromInfusionBatch(
      activeInfusionForm,
      activeInfusionResult,
      bases,
      library
    );
    setForm(imported);
    onNotify('Receita da bancada importada para CMV.');
  };

  const handleImportFromSavedBatch = (batch: SavedBatch) => {
    const calc = calculateInfusion(batch.form);
    const imported = buildCmvFromInfusionBatch(batch.form, calc, bases, library);
    setForm(imported);
    setBatchImportOpen(false);
    onNotify(`Lote "${imported.name}" importado para CMV.`);
  };

  const handleCopyCurrent = async () => {
    const text = formatCmvSheetText(form, result, { brandName });
    const ok = await copyText(text);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
      onNotify('Ficha de CMV copiada.');
    }
  };

  const handleShareCurrent = async () => {
    const text = formatCmvSheetText(form, result, { brandName });
    const title = `${brandName} | CMV ${form.name.trim() || 'Bebida'}`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }
    const ok = await copyText(text);
    if (ok) onNotify('Texto da ficha CMV copiado para compartilhar.');
  };

  const healthBadgeClass =
    result.healthLabel === 'Ótimo'
      ? 'bg-botanic-soft text-botanic border-botanic/35'
      : result.healthLabel === 'Saudável'
        ? 'bg-accent-soft text-accent border-accent/35'
        : result.healthLabel === 'Atenção'
          ? 'bg-danger-soft text-danger border-danger/35'
          : 'bg-subtle text-muted border-hairline';

  const sortedBreakdown = useMemo(() => {
    const items = result.breakdown
      .filter((b) => b.lineCostBrl > 0)
      .map((b) => ({
        id: b.id,
        label: b.name,
        cost: b.lineCostBrl,
        share: b.sharePercent,
      }));
    if (result.packagingCostBrl > 0 && result.totalBatchCostBrl > 0) {
      items.push({
        id: '__packaging__',
        label: isBottleMode ? 'Embalagem e rótulos' : 'Guarnição e copo',
        cost: result.packagingCostBrl,
        share: (result.packagingCostBrl / result.totalBatchCostBrl) * 100,
      });
    }
    return items.sort((a, b) => b.cost - a.cost);
  }, [result, isBottleMode]);

  const renderSummaryCard = () => (
    <div className="space-y-4">
      {/* Main Telemetry Grid */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-xl bg-accent-soft/75 border border-accent/20 p-3.5">
          <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-accent">
            Custo por {unitNoun}
          </span>
          <span
            data-testid="cmv-summary-unit-cost"
            className="mt-1 block font-mono tabular-nums text-xl font-bold text-ink leading-none"
          >
            {result.hasValidCost ? formatBrl(result.costPerServingBrl) : '-'}
          </span>
          <span className="mt-1.5 block font-mono text-[11px] text-muted tabular-nums">
            Total receita: {formatBrl(result.totalBatchCostBrl)}
          </span>
        </div>

        <div className="rounded-xl bg-subtle/60 border border-hairline p-3.5">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-muted">
              CMV real
            </span>
            {result.healthLabel && (
              <span
                className={`px-2 py-0.5 rounded-full border font-mono text-[10px] font-bold ${healthBadgeClass}`}
              >
                {result.healthLabel}
              </span>
            )}
          </div>
          <span
            data-testid="cmv-summary-percent"
            className="mt-1 block font-mono tabular-nums text-xl font-bold text-ink leading-none"
          >
            {result.cmvPercent !== null ? `${formatPtNumber(result.cmvPercent, 1)}%` : '-'}
          </span>
          <span className="mt-1.5 block font-mono text-[11px] text-muted tabular-nums">
            {result.grossProfitBrl !== null
              ? `Lucro: ${formatBrl(result.grossProfitBrl)}${
                  result.realMarkupMultiplier
                    ? ` (${formatPtNumber(result.realMarkupMultiplier, 1)}x)`
                    : ''
                }`
              : 'Defina preço no passo 4'}
          </span>
        </div>
      </div>

      {/* Suggested Price Card */}
      <div className="rounded-xl bg-subtle/50 border border-hairline p-3.5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <span className="block text-[11px] text-muted">
            Preço sugerido (CMV {formatPtNumber(result.targetCmvPercent || (isBottleMode ? 40 : 25), 0)}%
            {result.targetMarkupMultiplier
              ? ` · ${formatPtNumber(result.targetMarkupMultiplier, 1)}x`
              : ''}
            )
          </span>
          <span
            data-testid="cmv-summary-suggested"
            className="font-mono tabular-nums text-lg font-bold text-accent"
          >
            {result.suggestedPriceBrl !== null ? formatBrl(result.suggestedPriceBrl) : '-'}
          </span>
        </div>
        {result.suggestedPriceBrl !== null && (
          <button
            type="button"
            onClick={() =>
              setForm((prev) => ({
                ...prev,
                salePriceBrl: formatBrlInputFromNumber(result.suggestedPriceBrl),
              }))
            }
            className="min-h-[44px] px-3 py-1.5 rounded-lg border border-accent/40 bg-accent-soft text-accent text-xs font-mono font-bold hover:bg-accent hover:text-accent-ink transition-colors whitespace-nowrap cursor-pointer"
          >
            Usar preço
          </button>
        )}
      </div>

      {/* Volume-based metrics */}
      {(result.costPerLiterBrl !== null || result.costPer50mlDoseBrl !== null) && (
        <div className="grid grid-cols-2 gap-2.5 font-mono text-xs tabular-nums">
          <div className="rounded-lg bg-elevated border border-hairline px-3 py-2">
            <span className="block text-[10px] text-muted">Custo por litro</span>
            <span className="font-bold text-ink">
              {result.costPerLiterBrl !== null ? `${formatBrl(result.costPerLiterBrl)}/L` : '-'}
            </span>
          </div>
          <div className="rounded-lg bg-elevated border border-hairline px-3 py-2">
            <span className="block text-[10px] text-muted">Dose de 50 ml</span>
            <span className="font-bold text-ink">
              {result.costPer50mlDoseBrl !== null ? formatBrl(result.costPer50mlDoseBrl) : '-'}
            </span>
          </div>
        </div>
      )}

      {/* Ingredient Cost Share Breakdown */}
      {sortedBreakdown.length > 0 && (
        <div className="pt-3 border-t border-hairline space-y-2.5">
          <h3 className="font-display text-base font-bold uppercase tracking-[0.04em] text-ink">
            Onde vai o custo
          </h3>
          <ul className="space-y-2">
            {sortedBreakdown.map((item) => (
              <li key={item.id} className="space-y-1">
                <div className="flex items-baseline justify-between gap-2 font-mono text-xs tabular-nums">
                  <span className="text-ink truncate">{item.label}</span>
                  <span className="shrink-0 text-muted">
                    <strong className="text-ink">{formatBrl(item.cost)}</strong> (
                    {formatPtNumber(item.share, 0)}%)
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-subtle overflow-hidden">
                  <div
                    style={{ width: `${Math.min(100, item.share)}%` }}
                    className="h-full rounded-full bg-accent transition-all duration-200"
                  />
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Copy & Share Actions */}
      <div className="pt-3 border-t border-hairline flex items-center gap-2">
        <button
          type="button"
          onClick={handleCopyCurrent}
          className="flex-1 min-h-[44px] px-3 py-2 rounded-lg border border-hairline bg-elevated text-ink text-xs font-mono flex items-center justify-center gap-1.5 hover:border-strong transition-colors cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-botanic shrink-0" aria-hidden="true" />
              Copiado
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Copiar ficha
            </>
          )}
        </button>
        <button
          type="button"
          onClick={handleShareCurrent}
          className="flex-1 min-h-[44px] px-3 py-2 rounded-lg border border-hairline bg-elevated text-ink text-xs font-mono flex items-center justify-center gap-1.5 hover:border-strong transition-colors cursor-pointer"
        >
          <Share2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Compartilhar
        </button>
      </div>

      <p className="text-[11px] text-muted leading-relaxed">
        {isBottleMode
          ? 'Referência para garrafas fechadas: até 35% (Ótimo), 35% a 50% (Saudável), acima de 50% (Atenção).'
          : 'Referência para drinques no bar: até 25% (Ótimo), 25% a 35% (Saudável), acima de 35% (Atenção).'}
      </p>
    </div>
  );

  return (
    <div className="space-y-8">
      <div className="mt-4 lg:mt-0 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-start">
        {/* LEFT COLUMN: Guided 4-Step CMV Builder */}
        <div className="lg:col-span-7 lagarto-adaptive-stack">
          {/* Edit Mode Banner */}
          {isEditing && (
            <div className="px-4 py-2.5 rounded-xl bg-accent-soft border border-accent/35 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0 text-xs font-mono text-ink">
                <Pencil className="w-3.5 h-3.5 text-accent shrink-0" aria-hidden="true" />
                <span className="truncate">
                  Editando ficha <strong>{editingSheetLabel}</strong>
                </span>
              </div>
              <button
                type="button"
                onClick={onExitEditMode}
                className="min-h-[44px] px-3 py-1 rounded-lg border border-accent/40 bg-elevated text-ink text-xs font-mono hover:border-accent transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sair da edição
              </button>
            </div>
          )}

          {/* PASSO 1: O QUE VOCÊ VAI CALCULAR? */}
          <section
            aria-label="Passo 1: Tipo de bebida e identificação"
            className="lagarto-card lagarto-adaptive-pad space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-bold uppercase tracking-[0.04em] text-ink leading-none flex items-center gap-2">
                <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-accent-soft text-accent font-mono text-xs font-bold">
                  1
                </span>
                O que você vai precificar?
              </h2>
              <InfoTooltip
                align="right"
                label="Drinque vs Garrafa / Lote"
                content="Escolha 'Drinque / Dose' para precificar um coquetel servido no copo (CMV típico 20% a 35%) ou 'Garrafa / Lote' para precificar uma infusão engarrafada ou calcular o custo por litro dela (CMV típico 30% a 50%)."
              />
            </div>

            <div
              role="tablist"
              aria-label="Tipo de bebida para CMV"
              className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={!isBottleMode}
                onClick={() => handleModeChange('drinque')}
                className={`min-h-[60px] p-3 rounded-xl border text-left transition-colors cursor-pointer flex items-start gap-2.5 ${
                  !isBottleMode
                    ? 'bg-accent-soft/80 border-accent text-ink'
                    : 'bg-elevated border-hairline text-muted hover:border-strong hover:text-ink'
                }`}
              >
                <GlassWater className="w-4 h-4 shrink-0 text-accent mt-0.5" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block text-sm font-bold leading-tight">Drinque / Dose no bar</span>
                  <span className="block text-[11px] text-muted mt-0.5 leading-snug">
                    Custo por copo servido e margem de balcão
                  </span>
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={isBottleMode}
                onClick={() => handleModeChange('infusao')}
                className={`min-h-[60px] p-3 rounded-xl border text-left transition-colors cursor-pointer flex items-start gap-2.5 ${
                  isBottleMode
                    ? 'bg-botanic-soft/80 border-botanic text-ink'
                    : 'bg-elevated border-hairline text-muted hover:border-strong hover:text-ink'
                }`}
              >
                <FlaskConical className="w-4 h-4 shrink-0 text-botanic mt-0.5" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block text-sm font-bold leading-tight">Garrafa / Lote de Infusão</span>
                  <span className="block text-[11px] text-muted mt-0.5 leading-snug">
                    Custo por frasco, por litro e por dose 50 ml
                  </span>
                </span>
              </button>
            </div>

            {/* One-tap Infusion Import Bridge */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleImportFromActiveBench}
                disabled={!activeInfusionResult.hasValidVolume}
                className="min-h-[44px] flex-1 px-3 py-2 rounded-lg border border-hairline bg-elevated text-ink text-xs font-mono flex items-center justify-center gap-1.5 hover:border-accent hover:text-accent disabled:opacity-45 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 text-accent shrink-0" aria-hidden="true" />
                Puxar da bancada atual
              </button>
              <button
                type="button"
                onClick={() => setBatchImportOpen(true)}
                disabled={savedBatches.length === 0}
                className="min-h-[44px] flex-1 px-3 py-2 rounded-lg border border-hairline bg-elevated text-ink text-xs font-mono flex items-center justify-center gap-1.5 hover:border-accent hover:text-accent disabled:opacity-45 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Archive className="w-3.5 h-3.5 text-botanic shrink-0" aria-hidden="true" />
                Puxar lote salvo ({savedBatches.length})
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-1">
              <div className="sm:col-span-7">
                <label htmlFor="cmv-name" className="block text-xs font-semibold text-muted mb-1">
                  Nome da bebida ou lote
                </label>
                <input
                  id="cmv-name"
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder={
                    isBottleMode ? 'Ex.: Butiá com Gengibre 500 ml' : 'Ex.: Butiá Tonic'
                  }
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline text-base font-medium text-ink placeholder:text-muted/65 focus:outline-none focus:border-accent"
                />
              </div>
              <div className="sm:col-span-5">
                <label
                  htmlFor="cmv-category"
                  className="block text-xs font-semibold text-muted mb-1"
                >
                  Categoria
                </label>
                <input
                  id="cmv-category"
                  type="text"
                  value={form.category}
                  onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                  placeholder={isBottleMode ? 'Garrafa / Lote' : 'Autoral, Clássico'}
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline text-base text-ink placeholder:text-muted/65 focus:outline-none focus:border-accent"
                />
              </div>
            </div>
          </section>

          {/* PASSO 2: INGREDIENTES E CUSTOS */}
          <section
            aria-label="Passo 2: Ingredientes e custos"
            className="lagarto-card lagarto-adaptive-pad space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <h2 className="font-display text-xl font-bold uppercase tracking-[0.04em] text-ink leading-none flex items-center gap-2">
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-accent-soft text-accent font-mono text-xs font-bold">
                    2
                  </span>
                  Ingredientes da receita
                </h2>
                <InfoTooltip
                  label="Como lançar os ingredientes"
                  content="Para cada item, diga quanto vai nesta receita, quanto você pagou na compra (R$) e qual era o tamanho da embalagem comprada (ex.: 1000 ml, 1000 g ou 12 unidades). O app calcula a fração exata automaticamente."
                />
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setPickerQuery('');
                    setPickerOpen(true);
                  }}
                  className="min-h-[44px] px-3 py-2 rounded-lg border border-accent/40 bg-accent-soft text-accent text-xs font-mono font-bold flex items-center gap-1.5 hover:bg-accent hover:text-accent-ink transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Da Biblioteca
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleAddIngredient({
                      name: '',
                      sourceKind: 'custom',
                      quantity: '',
                      unit: 'ml',
                      packagePriceBrl: '',
                      packageSize: '1000',
                      lossPercent: '0',
                    })
                  }
                  className="min-h-[44px] px-3 py-2 rounded-lg border border-hairline bg-elevated text-ink text-xs font-mono flex items-center gap-1.5 hover:border-strong transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Item livre
                </button>
              </div>
            </div>

            {/* Context-aware Quick Presets */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-mono text-muted mr-1">Atalhos rápidos:</span>
              {visibleQuickPresets.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() =>
                    handleAddIngredient({
                      name: preset.name,
                      sourceKind: 'custom',
                      quantity: preset.quantity,
                      unit: preset.unit,
                      packagePriceBrl: preset.packagePriceBrl,
                      packageSize: preset.packageSize,
                      lossPercent: '0',
                    })
                  }
                  className="min-h-[44px] px-2.5 py-1 rounded-lg border border-hairline bg-subtle/60 text-muted text-[11px] font-mono hover:border-strong hover:text-ink transition-colors cursor-pointer"
                >
                  + {preset.name}
                </button>
              ))}
            </div>

            {form.ingredients.length === 0 ? (
              <p className="py-5 text-sm text-muted text-center border border-dashed border-hairline rounded-xl px-4">
                Toque em <strong>+ Da Biblioteca</strong> (para puxar bases, frutas ou infusões já
                precificadas) ou em <strong>+ Item livre</strong> para começar.
              </p>
            ) : (
              <ul className="space-y-3">
                {form.ingredients.map((item, idx) => {
                  const rowBreakdown = result.breakdown.find((b) => b.id === item.id);
                  const lineCost = rowBreakdown?.lineCostBrl ?? 0;
                  const share = rowBreakdown?.sharePercent ?? 0;
                  const isAdjusted = Boolean(expandedIds[item.id]);
                  const label = item.name.trim() || `Insumo ${idx + 1}`;
                  const parsedPkgPrice = parseBrlInput(item.packagePriceBrl);
                  const parsedPkgSize = parseLocaleNumber(item.packageSize);
                  const parsedQty = parseLocaleNumber(item.quantity);

                  return (
                    <li
                      key={item.id}
                      className="rounded-xl border border-hairline bg-subtle/30 p-3.5 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          {item.name.trim() ? (
                            <p className="text-sm font-bold text-ink break-words">{label}</p>
                          ) : (
                            <input
                              type="text"
                              value={item.name}
                              onChange={(e) =>
                                handleUpdateIngredient(item.id, { name: e.target.value })
                              }
                              placeholder={`Nome do insumo ${idx + 1} (ex.: Garrafa 500 ml)`}
                              aria-label={`Nome do insumo ${idx + 1}`}
                              className="w-full min-h-[44px] px-3 py-1.5 rounded-lg bg-elevated border border-hairline text-base text-ink focus:outline-none focus:border-accent"
                            />
                          )}
                          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono text-xs text-muted tabular-nums">
                            <span className="font-bold text-accent">{formatBrl(lineCost)}</span>
                            {share > 0 && <span>({formatPtNumber(share, 0)}% do custo)</span>}
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedIds((prev) => ({
                                  ...prev,
                                  [item.id]: !prev[item.id],
                                }))
                              }
                              aria-expanded={isAdjusted}
                              className="min-h-[44px] min-w-[44px] -my-3 -mx-1.5 px-1.5 inline-flex items-center justify-center gap-1 underline underline-offset-4 text-muted hover:text-accent cursor-pointer"
                            >
                              <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
                              {isAdjusted ? 'Ocultar ajustes' : 'Unidade / perda'}
                            </button>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRemoveIngredient(item.id)}
                          aria-label={`Remover ${label}`}
                          className="min-h-[44px] min-w-[44px] -mr-2 -mt-1.5 rounded-lg flex items-center justify-center text-muted hover:text-danger hover:bg-danger-soft/50 transition-colors cursor-pointer shrink-0"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      {/* 3 crystal-clear inputs */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div>
                          <label
                            htmlFor={`cmv-qty-${item.id}`}
                            className="block text-[11px] font-medium text-muted mb-1"
                          >
                            Usa na receita ({item.unit})
                          </label>
                          <input
                            id={`cmv-qty-${item.id}`}
                            type="text"
                            inputMode="decimal"
                            value={item.quantity}
                            onChange={(e) =>
                              handleUpdateIngredient(item.id, { quantity: e.target.value })
                            }
                            placeholder="0"
                            className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline font-mono tabular-nums text-base font-bold text-right text-ink focus:outline-none focus:border-accent"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`cmv-price-${item.id}`}
                            className="block text-[11px] font-medium text-muted mb-1"
                          >
                            Preço pago na compra
                          </label>
                          <CurrencyInput
                            id={`cmv-price-${item.id}`}
                            value={item.packagePriceBrl}
                            onChange={(masked) =>
                              handleUpdateIngredient(item.id, { packagePriceBrl: masked })
                            }
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`cmv-size-${item.id}`}
                            className="block text-[11px] font-medium text-muted mb-1"
                          >
                            Tamanho comprado ({item.unit})
                          </label>
                          <input
                            id={`cmv-size-${item.id}`}
                            type="text"
                            inputMode="decimal"
                            value={item.packageSize}
                            onChange={(e) =>
                              handleUpdateIngredient(item.id, { packageSize: e.target.value })
                            }
                            placeholder={item.unit === 'un' ? '1' : '1000'}
                            className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline font-mono tabular-nums text-base text-right text-ink focus:outline-none focus:border-accent"
                          />
                        </div>
                      </div>

                      {/* Human-readable calculation hint */}
                      {parsedPkgPrice !== null &&
                        !Number.isNaN(parsedPkgPrice) &&
                        parsedPkgPrice > 0 &&
                        parsedPkgSize !== null &&
                        !Number.isNaN(parsedPkgSize) &&
                        parsedPkgSize > 0 &&
                        parsedQty !== null &&
                        !Number.isNaN(parsedQty) &&
                        parsedQty > 0 && (
                          <p className="text-[11px] text-muted font-mono tabular-nums">
                            {formatBrl(parsedPkgPrice)} por {formatPtNumber(parsedPkgSize, 0)}{' '}
                            {item.unit} = {formatBrl(lineCost)} para{' '}
                            {formatPtNumber(parsedQty, parsedQty % 1 === 0 ? 0 : 1)} {item.unit}
                          </p>
                        )}

                      {isAdjusted && (
                        <div className="pt-2.5 border-t border-dashed border-hairline grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div>
                            <label
                              htmlFor={`cmv-ing-name-${item.id}`}
                              className="block text-xs text-muted mb-1"
                            >
                              Nome do insumo
                            </label>
                            <input
                              id={`cmv-ing-name-${item.id}`}
                              type="text"
                              value={item.name}
                              onChange={(e) =>
                                handleUpdateIngredient(item.id, { name: e.target.value })
                              }
                              className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline text-base text-ink focus:outline-none focus:border-accent"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor={`cmv-ing-unit-${item.id}`}
                              className="block text-xs text-muted mb-1"
                            >
                              Unidade
                            </label>
                            <select
                              id={`cmv-ing-unit-${item.id}`}
                              value={item.unit}
                              onChange={(e) =>
                                handleUpdateIngredient(item.id, {
                                  unit: e.target.value as CmvIngredientUnit,
                                })
                              }
                              className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline text-base text-ink focus:outline-none focus:border-accent"
                            >
                              <option value="ml">Mililitros (ml)</option>
                              <option value="g">Gramas (g)</option>
                              <option value="un">Unidade (un)</option>
                            </select>
                          </div>
                          <div>
                            <div className="flex items-center gap-1 mb-1">
                              <label
                                htmlFor={`cmv-ing-loss-${item.id}`}
                                className="block text-xs text-muted"
                              >
                                Perda / quebra (%)
                              </label>
                              <InfoTooltip
                                align="right"
                                label="Perda ou quebra (%)"
                                content="Use quando parte do insumo comprado não vai para a bebida (ex.: cascas de fruta, gelo que derrete ou perda na filtragem). Ex.: 10% aumenta o custo real do insumo em ~11%."
                              />
                            </div>
                            <input
                              id={`cmv-ing-loss-${item.id}`}
                              type="text"
                              inputMode="decimal"
                              value={item.lossPercent}
                              onChange={(e) =>
                                handleUpdateIngredient(item.id, { lossPercent: e.target.value })
                              }
                              placeholder="0"
                              className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline font-mono tabular-nums text-base text-ink focus:outline-none focus:border-accent"
                            />
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* PASSO 3: EMBALAGEM, RÓTULOS E RENDIMENTO */}
          <section
            aria-label="Passo 3: Embalagem e rendimento"
            className="lagarto-card lagarto-adaptive-pad space-y-4"
          >
            <h2 className="font-display text-xl font-bold uppercase tracking-[0.04em] text-ink leading-none flex items-center gap-2">
              <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-accent-soft text-accent font-mono text-xs font-bold">
                3
              </span>
              {isBottleMode ? 'Embalagem, rótulos e rendimento' : 'Guarnição e rendimento'}
            </h2>

            {/* Packaging / Garnish with explicit Per-Unit vs Total selector */}
            <div className="rounded-xl bg-subtle/40 border border-hairline p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink inline-flex items-center gap-1">
                  {isBottleMode
                    ? 'Custo de garrafa, tampa e rótulo (opcional)'
                    : 'Custo extra de guarnição / copo (opcional)'}
                  <InfoTooltip
                    label="Embalagem por unidade vs total"
                    content="Escolha 'Por unidade' para informar quanto custa 1 garrafa + tampa + rótulo (o app multiplica pela quantidade de frascos). Escolha 'Total do lote' se você já somou o custo de todas as embalagens juntas. Se já lançou garrafa e rótulo no passo 2, deixe aqui em branco."
                  />
                </span>

                <div
                  role="group"
                  aria-label="Escopo do custo de embalagem"
                  className="inline-flex rounded-lg bg-elevated border border-hairline p-0.5"
                >
                  <button
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, packagingCostScope: 'per_unit' }))}
                    aria-pressed={packagingScope === 'per_unit'}
                    className={`min-h-[44px] px-3 py-1 rounded-md text-[11px] font-mono transition-colors cursor-pointer ${
                      packagingScope === 'per_unit'
                        ? 'bg-accent-soft text-accent font-bold'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    Por {unitNoun}
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, packagingCostScope: 'total' }))}
                    aria-pressed={packagingScope === 'total'}
                    className={`min-h-[44px] px-3 py-1 rounded-md text-[11px] font-mono transition-colors cursor-pointer ${
                      packagingScope === 'total'
                        ? 'bg-accent-soft text-accent font-bold'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    Total do lote
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div>
                  <label htmlFor="cmv-packaging" className="block text-[11px] text-muted mb-1">
                    {packagingScope === 'per_unit'
                      ? `Valor por 1 ${unitNoun}`
                      : 'Valor somado da receita inteira'}
                  </label>
                  <CurrencyInput
                    id="cmv-packaging"
                    value={form.packagingCostBrl}
                    onChange={(masked) => setForm((p) => ({ ...p, packagingCostBrl: masked }))}
                  />
                </div>
                {result.packagingCostBrl > 0 && (
                  <p className="text-xs font-mono text-muted pb-2.5 tabular-nums">
                    Total na receita: <strong className="text-ink">{formatBrl(result.packagingCostBrl)}</strong>
                  </p>
                )}
              </div>
            </div>

            {/* Yield & Total Volume */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center gap-1 mb-1">
                  <label htmlFor="cmv-servings" className="block text-xs font-semibold text-muted">
                    Quantas {isBottleMode ? 'garrafas / frascos' : 'doses'} rende?
                  </label>
                  <InfoTooltip
                    label="Rendimento em unidades"
                    content="Divide o custo total para achar o custo de cada unidade vendida. Para 1.150 ml em frascos de 500 ml, use 2 (conservador, absorvendo a sobra) ou 2,3 (proporcional)."
                  />
                </div>
                <input
                  id="cmv-servings"
                  type="text"
                  inputMode="decimal"
                  value={form.yieldServings}
                  onChange={(e) => setForm((p) => ({ ...p, yieldServings: e.target.value }))}
                  placeholder="1"
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline font-mono tabular-nums text-base font-bold text-ink focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <div className="flex items-center gap-1 mb-1">
                  <label htmlFor="cmv-volume-ml" className="block text-xs font-semibold text-muted">
                    Volume útil total (ml, opcional)
                  </label>
                  <InfoTooltip
                    align="right"
                    label="Volume útil em ml"
                    content="Ao informar o volume final da receita (ex.: 1150 ml), o app calcula o Custo por Litro (R$/L) e por dose de 50 ml, permitindo puxar essa infusão como ingrediente dentro de um drinque."
                  />
                </div>
                <input
                  id="cmv-volume-ml"
                  type="text"
                  inputMode="decimal"
                  value={form.yieldVolumeMl}
                  onChange={(e) => setForm((p) => ({ ...p, yieldVolumeMl: e.target.value }))}
                  placeholder={isBottleMode ? '1000' : '120'}
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline font-mono tabular-nums text-base text-ink focus:outline-none focus:border-accent"
                />
              </div>
            </div>
          </section>

          {/* PASSO 4: PREÇO DE VENDA E META DE CMV EDITÁVEL */}
          <section
            aria-label="Passo 4: Preço de venda e meta de CMV"
            className="lagarto-card lagarto-adaptive-pad space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-bold uppercase tracking-[0.04em] text-ink leading-none flex items-center gap-2">
                <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-accent-soft text-accent font-mono text-xs font-bold">
                  4
                </span>
                Preço de venda e margem
              </h2>
              <InfoTooltip
                align="right"
                label="Como funciona o CMV (%)"
                content="CMV é a fatia do preço de venda gasta com ingredientes e embalagem. Exemplo: se o custo é R$ 20 e você vende por R$ 50, seu CMV é 40% (sobram 60% de margem bruta). Quanto MENOR o % de CMV, maior o preço sugerido."
              />
            </div>

            {/* Direct Sale Price Input */}
            <div>
              <div className="flex items-center gap-1 mb-1">
                <label htmlFor="cmv-sale-price" className="block text-xs font-semibold text-muted">
                  Quanto você quer cobrar por {unitNoun}? (opcional)
                </label>
                <InfoTooltip
                  label="Preço de venda"
                  content="Digite o valor que você pretende cobrar do cliente. Se esta infusão for usada apenas como base interna para drinques, deixe em branco."
                />
              </div>
              <CurrencyInput
                id="cmv-sale-price"
                bold
                value={form.salePriceBrl}
                onChange={(masked) => setForm((p) => ({ ...p, salePriceBrl: masked }))}
              />
            </div>

            {/* Fully Editable Target CMV Simulator */}
            <div className="rounded-xl bg-subtle/40 border border-hairline p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <label htmlFor="cmv-target" className="text-xs font-semibold text-ink">
                    Simulador de Meta de CMV (%)
                  </label>
                  <InfoTooltip
                    label="Meta de CMV editável"
                    content="Digite qualquer percentual entre 1% e 99% ou arraste a barra. Reduzir a meta exige um preço de venda mais alto (multiplicador maior). Aumentar a meta reduz o preço sugerido."
                  />
                </div>

                {/* Direct Editable % Box + Live Multiplier Pill */}
                <div className="flex items-center gap-2">
                  <div className="relative w-24">
                    <input
                      id="cmv-target"
                      type="text"
                      inputMode="decimal"
                      value={form.targetCmvPercent}
                      onChange={(e) => setForm((p) => ({ ...p, targetCmvPercent: e.target.value }))}
                      placeholder={isBottleMode ? '40' : '25'}
                      aria-label="Meta de CMV editável em porcentagem"
                      className="w-full min-h-[44px] pl-3 pr-7 py-1.5 rounded-lg bg-elevated border border-hairline font-mono tabular-nums text-base font-bold text-right text-ink focus:outline-none focus:border-accent"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 font-mono text-xs font-bold text-muted"
                    >
                      %
                    </span>
                  </div>
                  {result.targetMarkupMultiplier !== null && (
                    <span className="px-2.5 py-1.5 rounded-lg bg-accent-soft border border-accent/25 font-mono text-xs font-bold text-accent tabular-nums whitespace-nowrap">
                      {formatPtNumber(result.targetMarkupMultiplier, 1)}x custo
                    </span>
                  )}
                </div>
              </div>

              {/* Interactive Range Slider */}
              <div className="space-y-1.5">
                <input
                  type="range"
                  min={15}
                  max={70}
                  step={1}
                  value={sliderTargetValue}
                  onChange={(e) => setForm((p) => ({ ...p, targetCmvPercent: e.target.value }))}
                  aria-label="Ajustar meta de CMV na barra deslizante"
                  className="w-full accent-accent cursor-pointer h-2"
                />
                <div className="flex items-center justify-between text-[10px] font-mono text-muted">
                  <span>15% · Margem alta (preço maior)</span>
                  <span>70% · Preço acessível</span>
                </div>
              </div>

              {/* Mode-appropriate Editable Quick Chips */}
              <div role="group" aria-label="Atalhos de meta de CMV" className="grid grid-cols-4 gap-1.5">
                {cmvPresets.map((preset) => {
                  const active = form.targetCmvPercent.trim() === preset.pct;
                  return (
                    <button
                      key={preset.pct}
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, targetCmvPercent: preset.pct }))}
                      aria-pressed={active}
                      className={`min-h-[44px] px-1.5 py-1.5 rounded-lg border font-mono text-center transition-colors cursor-pointer ${
                        active
                          ? 'bg-accent-soft border-accent text-accent font-bold'
                          : 'bg-elevated border-hairline text-muted hover:border-strong hover:text-ink'
                      }`}
                    >
                      <span className="block text-xs leading-tight">{preset.pct}%</span>
                      <span className="block text-[10px] opacity-80 leading-tight">
                        {preset.mult}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Plain-language Live Explanation */}
              {result.targetCmvPercent > 0 && result.targetMarkupMultiplier !== null && (
                <div className="rounded-lg bg-elevated border border-hairline px-3 py-2.5 text-xs text-muted leading-relaxed space-y-2">
                  <p>
                    Com meta de <strong className="text-ink">{formatPtNumber(result.targetCmvPercent, 0)}%</strong>,
                    os ingredientes + embalagem representam{' '}
                    <strong className="text-ink">{formatPtNumber(result.targetCmvPercent, 0)}%</strong>{' '}
                    do preço de venda (multiplicando o custo por{' '}
                    <strong className="text-accent">
                      {formatPtNumber(result.targetMarkupMultiplier, 1)}x
                    </strong>
                    ), deixando{' '}
                    <strong className="text-botanic">
                      {formatPtNumber(100 - result.targetCmvPercent, 0)}%
                    </strong>{' '}
                    de margem bruta.
                  </p>
                  {result.suggestedPriceBrl !== null && (
                    <div className="pt-1.5 border-t border-dashed border-hairline flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs text-ink">
                        Sugestão: <strong className="text-accent text-sm">{formatBrl(result.suggestedPriceBrl)}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            salePriceBrl: formatBrlInputFromNumber(result.suggestedPriceBrl),
                          }))
                        }
                        className="min-h-[44px] px-3 py-1 rounded-lg bg-accent-soft border border-accent/35 text-accent font-mono text-xs font-bold hover:bg-accent hover:text-accent-ink transition-colors cursor-pointer"
                      >
                        Usar este preço
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div>
              <label htmlFor="cmv-notes" className="block text-xs font-semibold text-muted mb-1">
                Observações de fornecedor ou serviço (opcional)
              </label>
              <textarea
                id="cmv-notes"
                rows={2}
                value={form.notes}
                onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                placeholder="Ex.: Fornecedor da garrafa 500 ml, rótulo vinil à prova d'água..."
                className="w-full px-3 py-2 rounded-lg bg-elevated border border-hairline text-base text-ink placeholder:text-muted/65 focus:outline-none focus:border-accent resize-y"
              />
            </div>
          </section>

          {/* Validation Issues */}
          {result.issues.length > 0 && (
            <div role="alert" className="space-y-2">
              {result.issues.map((issue) => (
                <div
                  key={`${issue.field}-${issue.message}`}
                  className={`flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl text-xs border ${
                    issue.severity === 'error'
                      ? 'bg-danger-soft border-danger/35 text-danger'
                      : 'bg-warn-soft border-warn/35 text-warn'
                  }`}
                >
                  {issue.severity === 'error' ? (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  )}
                  <span className="font-medium leading-relaxed">{issue.message}</span>
                </div>
              ))}
            </div>
          )}

          {/* Mobile Summary Panel */}
          <section
            aria-label="Resumo financeiro de CMV"
            className="lg:hidden lagarto-card lagarto-adaptive-pad"
          >
            {renderSummaryCard()}
          </section>

          {/* Footer Actions */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            {isEditing ? (
              <>
                <button
                  type="button"
                  onClick={onUpdateSheet}
                  disabled={!canSave}
                  className="flex-1 min-h-[48px] px-5 py-3 rounded-xl bg-accent text-accent-ink text-sm font-semibold flex items-center justify-center gap-2 hover:bg-accent-hover disabled:opacity-45 transition-colors cursor-pointer"
                >
                  {justSaved ? (
                    <>
                      <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                      Ficha atualizada
                    </>
                  ) : (
                    <>
                      <BookmarkCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                      Atualizar Ficha CMV
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onSaveSheetAsCopy}
                  disabled={!canSave}
                  className="min-h-[48px] px-4 py-3 rounded-xl border border-hairline bg-card text-ink text-sm font-medium flex items-center justify-center gap-2 hover:border-strong disabled:opacity-45 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <CopyPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Salvar cópia
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onSaveSheet}
                disabled={!canSave}
                className="flex-1 min-h-[48px] px-5 py-3 rounded-xl bg-accent text-accent-ink text-sm font-semibold flex items-center justify-center gap-2 hover:bg-accent-hover disabled:opacity-45 transition-colors cursor-pointer"
              >
                {justSaved ? (
                  <>
                    <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                    Ficha CMV salva
                  </>
                ) : (
                  <>
                    <BookmarkCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                    Salvar Ficha CMV
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onClearForm}
              className="min-h-[48px] px-4 py-3 rounded-xl border border-hairline bg-card text-muted text-sm font-medium flex items-center justify-center gap-2 hover:border-strong hover:text-ink transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
              Limpar
            </button>
          </div>
        </div>

        {/* RIGHT COLUMN (DESKTOP >= 1024px): Sticky Live CMV Telemetry */}
        <aside
          aria-label="Painel ao vivo de CMV"
          className="hidden lg:block lg:col-span-5 lg:sticky lagarto-desktop-hud-panel lagarto-card p-6"
        >
          <div className="pb-3 mb-4 border-b border-hairline flex items-center gap-2">
            <Coins className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
            <h2 className="font-display text-xl font-bold uppercase tracking-[0.04em] text-ink leading-none">
              Análise de CMV
            </h2>
          </div>
          {renderSummaryCard()}
        </aside>
      </div>

      {/* SAVED CMV SHEETS HISTORY */}
      <section aria-label="Fichas de CMV salvas" className="lagarto-card overflow-hidden">
        <div className="p-4 sm:p-6 border-b border-hairline space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-2xl font-bold uppercase tracking-[0.04em] text-ink leading-none">
              Fichas de CMV Salvas ({sheets.length})
            </h2>
            {sheets.length > 0 && (
              <div role="group" aria-label="Filtrar fichas CMV por tipo" className="flex gap-1.5">
                {(
                  [
                    ['all', 'Todos'],
                    ['drinque', 'Drinques'],
                    ['infusao', 'Infusões'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSheetModeFilter(key)}
                    aria-pressed={sheetModeFilter === key}
                    className={`min-h-[44px] px-3 py-1.5 rounded-lg border font-mono text-xs transition-colors cursor-pointer ${
                      sheetModeFilter === key
                        ? 'bg-accent-soft border-accent text-accent font-bold'
                        : 'bg-elevated border-hairline text-muted hover:border-strong hover:text-ink'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {sheets.length > 0 && (
            <div className="relative">
              <label htmlFor="cmv-saved-search" className="sr-only">
                Buscar fichas de CMV salvas
              </label>
              <Search
                className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="cmv-saved-search"
                type="search"
                value={sheetSearch}
                onChange={(e) => setSheetSearch(e.target.value)}
                placeholder="Buscar por nome, categoria ou ingrediente..."
                className="w-full min-h-[44px] pl-9 pr-10 py-2 rounded-lg bg-elevated border border-hairline text-base text-ink placeholder:text-muted/65 focus:outline-none focus:border-accent"
              />
              {sheetSearch && (
                <button
                  type="button"
                  onClick={() => setSheetSearch('')}
                  aria-label="Limpar busca de CMV"
                  className="absolute right-0 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center text-muted hover:text-ink cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          )}
        </div>

        {sheets.length === 0 ? (
          <div className="px-6 py-10 text-center space-y-1.5">
            <p className="text-sm font-medium text-ink">Nenhuma ficha de CMV salva ainda.</p>
            <p className="text-xs text-muted max-w-md mx-auto">
              Salve fichas de garrafas ou lotes de infusão com volume útil em ml para reaproveitar o
              custo por dose diretamente nos seus drinques.
            </p>
          </div>
        ) : filteredSavedSheets.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <p className="text-sm text-muted">Nenhuma ficha encontrada para este filtro.</p>
          </div>
        ) : (
          <ul className="grid grid-cols-1 lg:grid-cols-2 bg-hairline gap-px">
            {filteredSavedSheets.map((sheet) => {
              const title = sheet.form.name.trim() || 'Ficha sem nome';
              const badgeClass =
                sheet.summary.healthLabel === 'Ótimo'
                  ? 'bg-botanic-soft text-botanic border-botanic/35'
                  : sheet.summary.healthLabel === 'Saudável'
                    ? 'bg-accent-soft text-accent border-accent/35'
                    : sheet.summary.healthLabel === 'Atenção'
                      ? 'bg-danger-soft text-danger border-danger/35'
                      : 'bg-subtle text-muted border-hairline';

              return (
                <li
                  key={sheet.id}
                  className="bg-card lagarto-adaptive-pad flex flex-col justify-between gap-3.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-xl font-bold uppercase tracking-[0.03em] text-ink leading-tight break-words">
                          {title}
                        </h3>
                        <span className="px-2 py-0.5 rounded-full bg-subtle font-mono text-[10px] text-muted">
                          {sheet.form.mode === 'infusao' ? 'Garrafa / Lote' : 'Drinque'}
                        </span>
                      </div>
                      <p className="font-mono text-xs text-muted tabular-nums">
                        Custo:{' '}
                        <strong className="text-ink">
                          {formatBrl(sheet.summary.costPerServingBrl)}
                        </strong>
                        {sheet.summary.salePriceBrl > 0
                          ? ` · Venda: ${formatBrl(sheet.summary.salePriceBrl)}`
                          : ''}
                        {sheet.summary.costPerLiterBrl !== null
                          ? ` · ${formatBrl(sheet.summary.costPerLiterBrl)}/L`
                          : ''}
                      </p>
                      {sheet.summary.grossProfitBrl !== null && (
                        <p className="font-mono text-xs text-muted tabular-nums">
                          Lucro bruto:{' '}
                          <strong className="text-botanic">
                            {formatBrl(sheet.summary.grossProfitBrl)}
                          </strong>
                        </p>
                      )}
                    </div>

                    <div className="text-right shrink-0 font-mono tabular-nums">
                      {sheet.summary.cmvPercent !== null ? (
                        <>
                          <span className="block text-xl font-bold text-ink leading-none">
                            {formatPtNumber(sheet.summary.cmvPercent, 1)}%
                          </span>
                          {sheet.summary.healthLabel && (
                            <span
                              className={`mt-1 inline-block px-2 py-0.5 rounded-full border text-[10px] font-bold ${badgeClass}`}
                            >
                              {sheet.summary.healthLabel}
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="text-xs text-muted">Base interna</span>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-hairline flex flex-wrap items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => onEditSheet(sheet)}
                      className="min-h-[44px] px-3 py-1.5 rounded-lg border border-hairline bg-elevated text-ink text-xs font-mono flex items-center gap-1.5 hover:border-accent hover:text-accent transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateSheet(sheet)}
                      className="min-h-[44px] px-3 py-1.5 rounded-lg border border-hairline bg-elevated text-muted text-xs font-mono flex items-center gap-1.5 hover:border-strong hover:text-ink transition-colors cursor-pointer"
                    >
                      <CopyPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      Duplicar
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSheet(sheet.id)}
                      aria-label={`Excluir ficha CMV ${title}`}
                      className="min-h-[44px] min-w-[44px] px-2.5 py-1.5 rounded-lg border border-hairline bg-elevated text-muted text-xs font-mono flex items-center justify-center gap-1.5 hover:border-danger hover:text-danger transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="sr-only sm:not-sr-only">Excluir</span>
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* UNIFIED LIBRARY + SAVED INFUSIONS PICKER MODAL */}
      {pickerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cmv-picker-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPickerOpen(false);
          }}
          className="no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[1px] p-0 sm:p-4 animate-fade-in"
        >
          <div
            ref={pickerDialogRef}
            tabIndex={-1}
            className="w-full sm:max-w-lg bg-card border-t sm:border border-hairline rounded-t-2xl sm:rounded-2xl max-h-[86dvh] flex flex-col shadow-2xl animate-sheet-up focus:outline-none"
          >
            <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0" aria-hidden="true">
              <div className="w-10 h-1 rounded-full bg-strong/50" />
            </div>

            <div className="px-4 sm:px-6 pt-3 pb-3 border-b border-hairline space-y-3 shrink-0">
              <div className="flex items-center justify-between gap-3">
                <h2
                  id="cmv-picker-title"
                  className="font-display text-2xl font-bold uppercase tracking-[0.04em] text-ink leading-none"
                >
                  Adicionar insumo ao CMV
                </h2>
                <button
                  type="button"
                  onClick={() => setPickerOpen(false)}
                  aria-label="Fechar seletor de insumo"
                  className="min-h-[44px] min-w-[44px] -mr-2 rounded-lg flex items-center justify-center text-muted hover:text-ink hover:bg-subtle/60 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-3 bg-subtle p-1 rounded-xl border border-hairline">
                {(
                  [
                    ['bases', `Bases (${bases.length})`],
                    ['frutas', `Frutas (${library.length})`],
                    ['infusoes', `Infusões (${infusionCmvSheets.length})`],
                  ] as const
                ).map(([tabKey, label]) => (
                  <button
                    key={tabKey}
                    type="button"
                    onClick={() => setPickerTab(tabKey)}
                    className={`min-h-[44px] px-2 py-1.5 rounded-lg text-xs font-mono transition-colors cursor-pointer ${
                      pickerTab === tabKey
                        ? 'bg-elevated text-ink font-bold shadow-xs'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search
                  className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={pickerQuery}
                  onChange={(e) => setPickerQuery(e.target.value)}
                  placeholder="Filtrar por nome..."
                  className="w-full min-h-[44px] pl-9 pr-9 py-2 rounded-lg bg-elevated border border-hairline text-base text-ink focus:outline-none focus:border-accent"
                />
              </div>
            </div>

            <div className="overflow-y-auto flex-1 pb-safe-sheet">
              {pickerTab === 'bases' && (
                <ul className="divide-y divide-hairline/70">
                  {filteredPickerBases.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => {
                          handleAddIngredient({
                            name: item.name,
                            sourceKind: 'base',
                            sourceId: item.id,
                            quantity: form.mode === 'drinque' ? '50' : '1000',
                            unit: 'ml',
                            packagePriceBrl: formatBrlInputFromNumber(item.purchasePriceBrl),
                            packageSize:
                              item.purchasePackageSize !== undefined
                                ? formatScaledInputValue(item.purchasePackageSize)
                                : '1000',
                            lossPercent: '0',
                          });
                          setPickerOpen(false);
                        }}
                        className="w-full min-h-[54px] px-4 sm:px-6 py-3 flex items-center justify-between gap-3 text-left hover:bg-subtle/60 transition-colors cursor-pointer"
                      >
                        <span className="text-sm font-semibold text-ink truncate">{item.name}</span>
                        <span className="font-mono text-xs text-muted shrink-0 tabular-nums">
                          {item.purchasePriceBrl !== undefined && item.purchasePackageSize
                            ? `${formatBrl(item.purchasePriceBrl)} / ${item.purchasePackageSize} ml`
                            : 'Definir preço'}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {pickerTab === 'frutas' && (
                <ul className="divide-y divide-hairline/70">
                  {filteredPickerFruits.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => {
                          handleAddIngredient({
                            name: item.name,
                            sourceKind: 'fruit',
                            sourceId: item.id,
                            quantity: form.mode === 'drinque' ? '30' : '250',
                            unit: 'g',
                            packagePriceBrl: formatBrlInputFromNumber(item.purchasePriceBrl),
                            packageSize:
                              item.purchasePackageSize !== undefined
                                ? formatScaledInputValue(item.purchasePackageSize)
                                : '1000',
                            lossPercent: '0',
                          });
                          setPickerOpen(false);
                        }}
                        className="w-full min-h-[54px] px-4 sm:px-6 py-3 flex items-center justify-between gap-3 text-left hover:bg-subtle/60 transition-colors cursor-pointer"
                      >
                        <span className="text-sm font-semibold text-ink truncate">{item.name}</span>
                        <span className="font-mono text-xs text-muted shrink-0 tabular-nums">
                          {item.purchasePriceBrl !== undefined && item.purchasePackageSize
                            ? `${formatBrl(item.purchasePriceBrl)} / ${item.purchasePackageSize} g`
                            : 'Definir preço'}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {pickerTab === 'infusoes' &&
                (filteredPickerInfusions.length === 0 ? (
                  <p className="px-6 py-10 text-center text-sm text-muted">
                    Salve primeiro uma ficha CMV do tipo <strong>Garrafa / Lote</strong> com volume
                    útil em ml para usá-la como insumo nos seus drinques.
                  </p>
                ) : (
                  <ul className="divide-y divide-hairline/70">
                    {filteredPickerInfusions.map((sheet) => (
                      <li key={sheet.id}>
                        <button
                          type="button"
                          onClick={() => {
                            handleAddIngredient({
                              name: sheet.form.name.trim() || 'Infusão salva',
                              sourceKind: 'batch',
                              sourceId: sheet.id,
                              quantity: '50',
                              unit: 'ml',
                              packagePriceBrl: formatBrlInputFromNumber(
                                sheet.summary.totalBatchCostBrl
                              ),
                              packageSize: formatScaledInputValue(sheet.summary.yieldVolumeMl),
                              lossPercent: '0',
                            });
                            setPickerOpen(false);
                          }}
                          className="w-full min-h-[54px] px-4 sm:px-6 py-3 flex items-center justify-between gap-3 text-left hover:bg-subtle/60 transition-colors cursor-pointer"
                        >
                          <div className="min-w-0">
                            <span className="block text-sm font-semibold text-ink truncate">
                              {sheet.form.name.trim() || 'Infusão salva'}
                            </span>
                            <span className="block font-mono text-[11px] text-muted">
                              {formatBrl(sheet.summary.totalBatchCostBrl)} /{' '}
                              {formatPtNumber(sheet.summary.yieldVolumeMl, 0)} ml
                            </span>
                          </div>
                          {sheet.summary.costPerLiterBrl !== null && (
                            <span className="font-mono text-xs font-bold text-botanic shrink-0 tabular-nums">
                              {formatBrl(sheet.summary.costPerLiterBrl)}/L
                            </span>
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* IMPORT SAVED INFUSION BATCH MODAL */}
      {batchImportOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cmv-batch-import-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setBatchImportOpen(false);
          }}
          className="no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[1px] p-0 sm:p-4 animate-fade-in"
        >
          <div
            ref={batchDialogRef}
            tabIndex={-1}
            className="w-full sm:max-w-lg bg-card border-t sm:border border-hairline rounded-t-2xl sm:rounded-2xl max-h-[82dvh] flex flex-col shadow-2xl animate-sheet-up focus:outline-none"
          >
            <div className="px-5 py-4 border-b border-hairline flex items-center justify-between gap-3 shrink-0">
              <h2
                id="cmv-batch-import-title"
                className="font-display text-2xl font-bold uppercase tracking-[0.04em] text-ink leading-none"
              >
                Importar Lote Salvo
              </h2>
              <button
                type="button"
                onClick={() => setBatchImportOpen(false)}
                aria-label="Fechar importação de lote"
                className="min-h-[44px] min-w-[44px] -mr-2 rounded-lg flex items-center justify-center text-muted hover:text-ink hover:bg-subtle/60 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-y-auto flex-1 pb-safe-sheet">
              <ul className="divide-y divide-hairline/70">
                {savedBatches.map((batch) => {
                  const title =
                    batch.form.recipeName.trim() ||
                    (batch.form.batchCode.trim()
                      ? `Lote ${batch.form.batchCode.trim()}`
                      : 'Lote sem nome');
                  return (
                    <li key={batch.id}>
                      <button
                        type="button"
                        onClick={() => handleImportFromSavedBatch(batch)}
                        className="w-full min-h-[58px] px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-subtle/60 transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <span className="block text-sm font-semibold text-ink truncate">
                            {title}
                          </span>
                          <span className="block font-mono text-xs text-muted truncate">
                            {batch.summary.fruitsLabel}
                          </span>
                        </div>
                        <span className="font-mono text-xs font-bold text-accent shrink-0 tabular-nums">
                          {formatPtNumber(
                            batch.summary.recoveredVolumeMl ?? batch.summary.theoreticalTotalMl,
                            0
                          )}{' '}
                          ml
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
