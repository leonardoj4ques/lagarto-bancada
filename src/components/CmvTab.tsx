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
  CmvRecipeForm,
  SavedBatch,
  SavedCmvSheet,
} from '../types/infusion';
import {
  buildCmvFromInfusionBatch,
  formatBrl,
  formatCmvSheetText,
} from '../utils/cmvMath';
import {
  calculateInfusion,
  formatPtNumber,
  formatScaledInputValue,
  normalizeSearchText,
} from '../utils/infusionMath';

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

const TARGET_CMV_PRESETS = ['18', '22', '25', '30'] as const;

const BAR_PRESETS: {
  name: string;
  unit: CmvIngredientUnit;
  quantity: string;
  packagePriceBrl: string;
  packageSize: string;
}[] = [
  { name: 'Gelo filtrado', unit: 'g', quantity: '150', packagePriceBrl: '12,00', packageSize: '5000' },
  { name: 'Limão / guarnição', unit: 'un', quantity: '1', packagePriceBrl: '1,20', packageSize: '1' },
  { name: 'Água tônica', unit: 'ml', quantity: '150', packagePriceBrl: '5,50', packageSize: '350' },
  { name: 'Frasco + tampa + rótulo', unit: 'un', quantity: '1', packagePriceBrl: '6,50', packageSize: '1' },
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

  const handleModeChange = (mode: CmvMode) => {
    setForm((prev) => ({
      ...prev,
      mode,
      category:
        prev.category === 'Garrafa / Lote' || prev.category === 'Coquetel autoral' || !prev.category
          ? mode === 'infusao'
            ? 'Garrafa / Lote'
            : 'Coquetel autoral'
          : prev.category,
      targetCmvPercent:
        prev.targetCmvPercent === '22' || prev.targetCmvPercent === '25'
          ? mode === 'infusao'
            ? '25'
            : '22'
          : prev.targetCmvPercent,
    }));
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
        label: 'Embalagem / guarnição',
        cost: result.packagingCostBrl,
        share: (result.packagingCostBrl / result.totalBatchCostBrl) * 100,
      });
    }
    return items.sort((a, b) => b.cost - a.cost);
  }, [result]);

  const renderSummaryCard = () => (
    <div className="space-y-4">
      {/* Main Telemetry Grid */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-xl bg-accent-soft/75 border border-accent/20 p-3.5">
          <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-accent">
            Custo por {form.mode === 'infusao' ? 'frasco' : 'dose'}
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
              ? `Lucro: ${formatBrl(result.grossProfitBrl)}`
              : 'Informe preço de venda'}
          </span>
        </div>
      </div>

      {/* Suggested Price Banner */}
      <div className="rounded-xl bg-subtle/50 border border-hairline p-3.5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <span className="block text-[11px] text-muted">
            Preço sugerido (CMV alvo {formatPtNumber(result.targetCmvPercent || 22, 0)}%)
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
                salePriceBrl: formatPtNumber(result.suggestedPriceBrl ?? 0, 2),
              }))
            }
            className="min-h-[44px] px-3 py-1.5 rounded-lg border border-accent/40 bg-accent-soft text-accent text-xs font-mono font-bold hover:bg-accent hover:text-accent-ink transition-colors whitespace-nowrap cursor-pointer"
          >
            Aplicar preço
          </button>
        )}
      </div>

      {/* Volume-based metrics (Cost/L and Cost/50ml dose) */}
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
            Composição do custo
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
        Referência de bar: CMV até 22% (Ótimo), 22% a 30% (Saudável), acima de 30% (Atenção).
      </p>
    </div>
  );

  return (
    <div className="space-y-8">
      <div className="mt-4 lg:mt-0 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-start">
        {/* LEFT COLUMN: CMV Builder */}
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

          {/* Mode Switcher + Infusion Import Bridge */}
          <section aria-label="Tipo de ficha e importação" className="lagarto-card lagarto-adaptive-pad space-y-3.5">
            <div
              role="tablist"
              aria-label="Tipo de bebida para CMV"
              className="grid grid-cols-2 bg-subtle p-1 rounded-xl border border-hairline"
            >
              <button
                type="button"
                role="tab"
                aria-selected={form.mode === 'drinque'}
                onClick={() => handleModeChange('drinque')}
                className={`min-h-[44px] px-3 py-2 rounded-lg text-xs sm:text-sm font-mono flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  form.mode === 'drinque'
                    ? 'bg-elevated text-ink font-bold shadow-xs'
                    : 'text-muted hover:text-ink'
                }`}
              >
                <GlassWater className="w-4 h-4 shrink-0 text-accent" aria-hidden="true" />
                <span>Drinque / Dose</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={form.mode === 'infusao'}
                onClick={() => handleModeChange('infusao')}
                className={`min-h-[44px] px-3 py-2 rounded-lg text-xs sm:text-sm font-mono flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  form.mode === 'infusao'
                    ? 'bg-elevated text-ink font-bold shadow-xs'
                    : 'text-muted hover:text-ink'
                }`}
              >
                <FlaskConical className="w-4 h-4 shrink-0 text-botanic" aria-hidden="true" />
                <span>Lote / Garrafa</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleImportFromActiveBench}
                disabled={!activeInfusionResult.hasValidVolume}
                className="min-h-[44px] flex-1 px-3 py-2 rounded-lg border border-hairline bg-elevated text-ink text-xs font-mono flex items-center justify-center gap-1.5 hover:border-accent hover:text-accent disabled:opacity-45 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 text-accent shrink-0" aria-hidden="true" />
                Importar bancada atual
              </button>
              <button
                type="button"
                onClick={() => setBatchImportOpen(true)}
                disabled={savedBatches.length === 0}
                className="min-h-[44px] flex-1 px-3 py-2 rounded-lg border border-hairline bg-elevated text-ink text-xs font-mono flex items-center justify-center gap-1.5 hover:border-accent hover:text-accent disabled:opacity-45 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Archive className="w-3.5 h-3.5 text-botanic shrink-0" aria-hidden="true" />
                Importar lote salvo ({savedBatches.length})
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
                    form.mode === 'infusao'
                      ? 'Ex.: Infusão de Butiá 270 ml'
                      : 'Ex.: Rabo de Galo Lagarto'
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
                  placeholder="Ex.: Autoral, Clássico"
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline text-base text-ink placeholder:text-muted/65 focus:outline-none focus:border-accent"
                />
              </div>
            </div>
          </section>

          {/* Ingredients & Costs Section */}
          <section
            aria-label="Insumos da receita para CMV"
            className="lagarto-card lagarto-adaptive-pad space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl font-bold uppercase tracking-[0.04em] text-ink leading-none">
                Insumos e custos
              </h2>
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

            {/* Quick Bar Item Presets */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-mono text-muted mr-1">Atalhos:</span>
              {BAR_PRESETS.map((preset) => (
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
              <p className="py-4 text-sm text-muted text-center border border-dashed border-hairline rounded-xl px-4">
                Adicione ingredientes da <strong>Biblioteca</strong>, importe uma infusão pronta ou
                use um <strong>item livre</strong> para calcular o CMV.
              </p>
            ) : (
              <ul className="divide-y divide-hairline">
                {form.ingredients.map((item, idx) => {
                  const rowBreakdown = result.breakdown.find((b) => b.id === item.id);
                  const lineCost = rowBreakdown?.lineCostBrl ?? 0;
                  const share = rowBreakdown?.sharePercent ?? 0;
                  const isAdjusted = Boolean(expandedIds[item.id]);
                  const label = item.name.trim() || `Insumo ${idx + 1}`;

                  return (
                    <li key={item.id} className="py-3.5 first:pt-1 last:pb-1 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          {item.name.trim() ? (
                            <p className="text-sm font-semibold text-ink break-words">{label}</p>
                          ) : (
                            <input
                              type="text"
                              value={item.name}
                              onChange={(e) =>
                                handleUpdateIngredient(item.id, { name: e.target.value })
                              }
                              placeholder={`Nome do insumo ${idx + 1}`}
                              aria-label={`Nome do insumo ${idx + 1}`}
                              className="w-full min-h-[44px] px-2.5 py-1.5 rounded-lg bg-elevated border border-hairline text-base text-ink focus:outline-none focus:border-accent"
                            />
                          )}
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-xs text-muted tabular-nums">
                            <span className="font-bold text-accent">{formatBrl(lineCost)}</span>
                            {share > 0 && <span>({formatPtNumber(share, 0)}%)</span>}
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
                              {isAdjusted ? 'Ocultar' : 'Ajustar'}
                            </button>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRemoveIngredient(item.id)}
                          aria-label={`Remover ${label}`}
                          className="min-h-[44px] min-w-[44px] -mr-2 -mt-1 rounded-lg flex items-center justify-center text-muted hover:text-danger hover:bg-danger-soft/50 transition-colors cursor-pointer shrink-0"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      {/* 3 core numeric fields: Qty used, Package Price, Package Size */}
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label
                            htmlFor={`cmv-qty-${item.id}`}
                            className="block text-[11px] text-muted mb-1"
                          >
                            Qtd ({item.unit})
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
                            className="w-full min-h-[44px] px-2.5 py-2 rounded-lg bg-elevated border border-hairline font-mono tabular-nums text-base font-bold text-right text-ink focus:outline-none focus:border-accent"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`cmv-price-${item.id}`}
                            className="block text-[11px] text-muted mb-1"
                          >
                            Compra (R$)
                          </label>
                          <input
                            id={`cmv-price-${item.id}`}
                            type="text"
                            inputMode="decimal"
                            value={item.packagePriceBrl}
                            onChange={(e) =>
                              handleUpdateIngredient(item.id, { packagePriceBrl: e.target.value })
                            }
                            placeholder="0,00"
                            className="w-full min-h-[44px] px-2.5 py-2 rounded-lg bg-elevated border border-hairline font-mono tabular-nums text-base text-right text-ink focus:outline-none focus:border-accent"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`cmv-size-${item.id}`}
                            className="block text-[11px] text-muted mb-1"
                          >
                            Emb. ({item.unit})
                          </label>
                          <input
                            id={`cmv-size-${item.id}`}
                            type="text"
                            inputMode="decimal"
                            value={item.packageSize}
                            onChange={(e) =>
                              handleUpdateIngredient(item.id, { packageSize: e.target.value })
                            }
                            placeholder="1000"
                            className="w-full min-h-[44px] px-2.5 py-2 rounded-lg bg-elevated border border-hairline font-mono tabular-nums text-base text-right text-ink focus:outline-none focus:border-accent"
                          />
                        </div>
                      </div>

                      {isAdjusted && (
                        <div className="pt-2 pb-1 pl-3 border-l-2 border-accent/40 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div>
                            <label
                              htmlFor={`cmv-ing-name-${item.id}`}
                              className="block text-xs text-muted mb-1"
                            >
                              Nome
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
                            <label
                              htmlFor={`cmv-ing-loss-${item.id}`}
                              className="block text-xs text-muted mb-1"
                            >
                              Perda / quebra (%)
                            </label>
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

          {/* Packaging, Yield & Pricing */}
          <section
            aria-label="Rendimento e precificação"
            className="lagarto-card lagarto-adaptive-pad space-y-4"
          >
            <h2 className="font-display text-xl font-bold uppercase tracking-[0.04em] text-ink leading-none">
              Rendimento e venda
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="cmv-packaging" className="block text-xs font-semibold text-muted mb-1">
                  Embalagem / guarnição (R$)
                </label>
                <input
                  id="cmv-packaging"
                  type="text"
                  inputMode="decimal"
                  value={form.packagingCostBrl}
                  onChange={(e) => setForm((p) => ({ ...p, packagingCostBrl: e.target.value }))}
                  placeholder="0,00"
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline font-mono tabular-nums text-base text-ink focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <label htmlFor="cmv-servings" className="block text-xs font-semibold text-muted mb-1">
                  Rendimento ({form.mode === 'infusao' ? 'frascos' : 'doses'})
                </label>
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
                <label htmlFor="cmv-volume-ml" className="block text-xs font-semibold text-muted mb-1">
                  Volume útil (ml, opcional)
                </label>
                <input
                  id="cmv-volume-ml"
                  type="text"
                  inputMode="decimal"
                  value={form.yieldVolumeMl}
                  onChange={(e) => setForm((p) => ({ ...p, yieldVolumeMl: e.target.value }))}
                  placeholder={form.mode === 'infusao' ? '1000' : '120'}
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline font-mono tabular-nums text-base text-ink focus:outline-none focus:border-accent"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-hairline grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="cmv-sale-price" className="block text-xs font-semibold text-muted mb-1">
                  Preço de venda por {form.mode === 'infusao' ? 'frasco' : 'dose'} (R$)
                </label>
                <input
                  id="cmv-sale-price"
                  type="text"
                  inputMode="decimal"
                  value={form.salePriceBrl}
                  onChange={(e) => setForm((p) => ({ ...p, salePriceBrl: e.target.value }))}
                  placeholder="Ex.: 34,00"
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline font-mono tabular-nums text-base font-bold text-ink focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <label htmlFor="cmv-target" className="block text-xs font-semibold text-muted mb-1">
                  Meta de CMV (%)
                </label>
                <input
                  id="cmv-target"
                  type="text"
                  inputMode="decimal"
                  value={form.targetCmvPercent}
                  onChange={(e) => setForm((p) => ({ ...p, targetCmvPercent: e.target.value }))}
                  placeholder="22"
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline font-mono tabular-nums text-base text-ink focus:outline-none focus:border-accent"
                />
              </div>
            </div>

            <div role="group" aria-label="Atalhos de meta de CMV" className="flex flex-wrap gap-1.5">
              {TARGET_CMV_PRESETS.map((pct) => {
                const active = form.targetCmvPercent.trim() === pct;
                return (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, targetCmvPercent: pct }))}
                    aria-pressed={active}
                    className={`min-h-[44px] px-3.5 py-1.5 rounded-lg border font-mono text-xs transition-colors cursor-pointer ${
                      active
                        ? 'bg-accent-soft border-accent text-accent font-bold'
                        : 'bg-elevated border-hairline text-muted hover:border-strong hover:text-ink'
                    }`}
                  >
                    Meta {pct}%
                  </button>
                );
              })}
            </div>

            <div>
              <label htmlFor="cmv-notes" className="block text-xs font-semibold text-muted mb-1">
                Observações de custo / fornecedor (opcional)
              </label>
              <textarea
                id="cmv-notes"
                rows={2}
                value={form.notes}
                onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                placeholder="Ex.: Preço atualizado da feira, copo baixo com gelo translúcido..."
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

          {/* Mobile Summary Panel (below form on < 1024px) */}
          <section
            aria-label="Resumo financeiro de CMV"
            className="lg:hidden lagarto-card lagarto-adaptive-pad"
          >
            {renderSummaryCard()}
          </section>

          {/* Footer Save / Update / Clear Actions */}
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
              Salve fichas de lotes de infusão para reaproveitar o custo por ml dentro dos seus
              drinques e coquetéis.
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
                          {sheet.form.mode === 'infusao' ? 'Infusão' : 'Drinque'}
                        </span>
                      </div>
                      <p className="font-mono text-xs text-muted tabular-nums">
                        Custo: <strong className="text-ink">{formatBrl(sheet.summary.costPerServingBrl)}</strong>
                        {sheet.summary.salePriceBrl > 0
                          ? ` · Venda: ${formatBrl(sheet.summary.salePriceBrl)}`
                          : ''}
                        {sheet.summary.costPerLiterBrl !== null
                          ? ` · ${formatBrl(sheet.summary.costPerLiterBrl)}/L`
                          : ''}
                      </p>
                      {sheet.summary.grossProfitBrl !== null && (
                        <p className="font-mono text-xs text-muted tabular-nums">
                          Lucro bruto: <strong className="text-botanic">{formatBrl(sheet.summary.grossProfitBrl)}</strong>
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
                        <span className="text-xs text-muted">Sem venda</span>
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
                            packagePriceBrl:
                              item.purchasePriceBrl !== undefined
                                ? formatPtNumber(item.purchasePriceBrl, 2)
                                : '',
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
                            packagePriceBrl:
                              item.purchasePriceBrl !== undefined
                                ? formatPtNumber(item.purchasePriceBrl, 2)
                                : '',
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

              {pickerTab === 'infusoes' && (
                filteredPickerInfusions.length === 0 ? (
                  <p className="px-6 py-10 text-center text-sm text-muted">
                    Salve primeiro uma ficha CMV do tipo <strong>Lote / Garrafa</strong> com volume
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
                              packagePriceBrl: formatPtNumber(sheet.summary.totalBatchCostBrl, 2),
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
                )
              )}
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
