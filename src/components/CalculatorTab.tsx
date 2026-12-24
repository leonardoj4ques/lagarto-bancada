import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookmarkCheck,
  Check,
  ChevronDown,
  ChevronUp,
  Coins,
  CopyPlus,
  Droplets,
  Pencil,
  Plus,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type {
  BaseLiquidItem,
  BatchFormState,
  BotanicalItem,
  CalculationResult,
  ExtractionModeId,
  FruitEntry,
  LiquidEntry,
} from '../types/infusion';
import {
  computeFruitWaterMl,
  formatPtNumber,
  formatPtShortDate,
  parseLocaleNumber,
} from '../utils/infusionMath';
import { BatchCodeInput } from './BatchCodeInput';
import { BenchHud } from './BenchHud';
import { CompleteSheetModal } from './CompleteSheetModal';
import { InfoTooltip } from './InfoTooltip';
import { IngredientPickerSheet } from './IngredientPickerSheet';
import { QuickBaseModal } from './QuickBaseModal';
import { QuickBotanicalModal } from './QuickBotanicalModal';
import { RecipeScalerBar } from './RecipeScalerBar';
import { ReverseAbvAccordion } from './ReverseAbvAccordion';
import { SheetPanel } from './SheetPanel';

interface CalculatorTabProps {
  form: BatchFormState;
  setForm: React.Dispatch<React.SetStateAction<BatchFormState>>;
  result: CalculationResult;
  library: BotanicalItem[];
  bases: BaseLiquidItem[];
  brandName: string;
  editingBatchLabel: string | null;
  mobileSheetOpen: boolean;
  onCloseMobileSheet: () => void;
  onExitEditMode: () => void;
  onCreateBotanical: (item: BotanicalItem) => void;
  onCreateBase: (item: BaseLiquidItem) => void;
  onApplyScale: (factor: number, description: string) => void;
  onSaveBatch: () => void;
  onUpdateBatch: () => void;
  onSaveAsCopy: () => void;
  onCalculateCmv: () => void;
  onPrintSheet: () => void;
  onNotify: (message: string) => void;
  justSaved: boolean;
}

const EXTRACTION_OPTIONS: { id: ExtractionModeId; label: string; factor: string }[] = [
  { id: 'longa_100', label: 'Cortada/amassada · longa (100%)', factor: '100' },
  { id: 'curta_80', label: 'Inteira / infusão curta (80%)', factor: '80' },
  { id: 'seco_0', label: 'Seco, casca ou especiaria (0%)', factor: '0' },
  { id: 'custom', label: 'Fator personalizado (%)', factor: '50' },
];

export const CalculatorTab: React.FC<CalculatorTabProps> = ({
  form,
  setForm,
  result,
  library,
  bases,
  brandName,
  editingBatchLabel,
  mobileSheetOpen,
  onCloseMobileSheet,
  onExitEditMode,
  onCreateBotanical,
  onCreateBase,
  onApplyScale,
  onSaveBatch,
  onUpdateBatch,
  onSaveAsCopy,
  onCalculateCmv,
  onPrintSheet,
  onNotify,
  justSaved,
}) => {
  const [metaExpanded, setMetaExpanded] = useState(false);
  const [filtrationOpen, setFiltrationOpen] = useState(false);

  const [pickerKind, setPickerKind] = useState<'base' | 'fruit' | null>(null);
  const [quickBaseOpen, setQuickBaseOpen] = useState(false);
  const [quickBaseInitialName, setQuickBaseInitialName] = useState('');
  const [quickFruitOpen, setQuickFruitOpen] = useState(false);
  const [quickFruitInitialName, setQuickFruitInitialName] = useState('');

  const [expandedLiquidIds, setExpandedLiquidIds] = useState<Record<string, boolean>>({});
  const [expandedFruitIds, setExpandedFruitIds] = useState<Record<string, boolean>>({});

  const [pendingFocusId, setPendingFocusId] = useState<string | null>(null);
  const quantityInputRefs = useRef<Map<string, HTMLInputElement>>(new Map());

  useEffect(() => {
    if (!pendingFocusId) return;
    const timer = window.setTimeout(() => {
      const el = quantityInputRefs.current.get(pendingFocusId);
      if (el) {
        el.focus();
        el.select();
      }
      setPendingFocusId(null);
    }, 40);
    return () => window.clearTimeout(timer);
  }, [pendingFocusId, form.liquids.length, form.fruits.length]);

  const registerQuantityRef = (id: string) => (el: HTMLInputElement | null) => {
    if (el) {
      quantityInputRefs.current.set(id, el);
    } else {
      quantityInputRefs.current.delete(id);
    }
  };

  const hasErrors = result.issues.some((i) => i.severity === 'error');
  const canSave = result.hasValidVolume && !hasErrors;
  const isEditing = editingBatchLabel !== null;

  const metadataSummaryText = useMemo(() => {
    const startShort = formatPtShortDate(form.startDate);
    const daysParsed = parseLocaleNumber(form.macerationDays);
    const daysPart =
      daysParsed !== null && !Number.isNaN(daysParsed) && daysParsed >= 0
        ? `${formatPtNumber(daysParsed, 0)}d${
            result.predictedFilterDateIso
              ? ` (coar\u00A0${formatPtShortDate(result.predictedFilterDateIso)})`
              : ''
          }`
        : 'sem\u00A0prazo';

    const bottleParsed = parseLocaleNumber(form.bottleVolumeMl);
    const bottlePart =
      bottleParsed !== null && !Number.isNaN(bottleParsed) && bottleParsed > 0
        ? `${formatPtNumber(bottleParsed, 0)}\u00A0ml`
        : 'frasco\u00A0-';

    const notesPart = form.benchNotes.trim() ? 'Notas' : '+\u00A0Notas';
    return `${startShort} · ${daysPart} · ${bottlePart} · ${notesPart}`;
  }, [
    form.startDate,
    form.macerationDays,
    form.bottleVolumeMl,
    form.benchNotes,
    result.predictedFilterDateIso,
  ]);

  const filtrationClosedSummary = useMemo(() => {
    if (!result.yieldStats) return 'Após coar';
    const y = result.yieldStats;
    const volText = `${formatPtNumber(y.recoveredVolumeMl, 0)} ml`;
    const potesText =
      y.bottleVolumeMl > 0
        ? ` · ${y.fullBottles} ${y.fullBottles === 1 ? 'pote' : 'potes'}`
        : '';
    const lossText = ` · perda ${formatPtNumber(y.pomaceLossPercent, 1)}%`;
    return `${volText}${potesText}${lossText}`;
  }, [result.yieldStats]);

  const handleSelectBaseFromPicker = (base: BaseLiquidItem) => {
    const newId = `liq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nextEntry: LiquidEntry = {
      id: newId,
      baseId: base.id,
      name: base.name,
      volumeMl: '',
      abvPercent: String(base.defaultAbv).replace('.', ','),
      sugarGPerMl: String(base.defaultSugarGPerMl).replace('.', ','),
    };
    setForm((prev) => ({
      ...prev,
      liquids: [...prev.liquids, nextEntry],
    }));
    setPickerKind(null);
    setPendingFocusId(newId);
  };

  const handleQuickBaseSaved = (newBase: BaseLiquidItem) => {
    onCreateBase(newBase);
    handleSelectBaseFromPicker(newBase);
  };

  const handleUpdateLiquid = (id: string, patch: Partial<LiquidEntry>) => {
    setForm((prev) => ({
      ...prev,
      liquids: prev.liquids.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    }));
  };

  const handleRemoveLiquid = (id: string) => {
    setForm((prev) => ({
      ...prev,
      liquids: prev.liquids.filter((l) => l.id !== id),
    }));
    setExpandedLiquidIds((prev) => {
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });
  };

  const handleApplyReverseAdjustment = (liquid: Omit<LiquidEntry, 'id'>) => {
    const newId = `liq-adj-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    setForm((prev) => ({
      ...prev,
      liquids: [...prev.liquids, { id: newId, ...liquid }],
    }));
  };

  const handleSelectFruitFromPicker = (item: BotanicalItem) => {
    const newId = `fruit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const isDry = item.category === 'seco_especiaria' || item.defaultMoisture === 0;
    const nextFruit: FruitEntry = {
      id: newId,
      botanicalId: item.id,
      name: item.name,
      weightG: '',
      usablePulpPercent: String(item.defaultUsablePulp ?? 100),
      moisturePercent: String(item.defaultMoisture).replace('.', ','),
      extractionMode: isDry ? 'seco_0' : 'longa_100',
      extractionFactorPercent: isDry ? '0' : '100',
    };
    setForm((prev) => ({
      ...prev,
      fruits: [...prev.fruits, nextFruit],
    }));
    setPickerKind(null);
    setPendingFocusId(newId);
  };

  const handleQuickFruitSaved = (newItem: BotanicalItem) => {
    onCreateBotanical(newItem);
    handleSelectFruitFromPicker(newItem);
  };

  const handleUpdateFruit = (id: string, patch: Partial<FruitEntry>) => {
    setForm((prev) => ({
      ...prev,
      fruits: prev.fruits.map((f) => (f.id === id ? { ...f, ...patch } : f)),
    }));
  };

  const handleExtractionModeChange = (id: string, mode: ExtractionModeId) => {
    const opt = EXTRACTION_OPTIONS.find((o) => o.id === mode);
    setForm((prev) => ({
      ...prev,
      fruits: prev.fruits.map((f) => {
        if (f.id !== id) return f;
        if (mode === 'custom') {
          return { ...f, extractionMode: 'custom' };
        }
        return {
          ...f,
          extractionMode: mode,
          extractionFactorPercent: opt ? opt.factor : '100',
        };
      }),
    }));
  };

  const handleRemoveFruit = (id: string) => {
    setForm((prev) => ({
      ...prev,
      fruits: prev.fruits.filter((f) => f.id !== id),
    }));
    setExpandedFruitIds((prev) => {
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });
  };

  return (
    <div>
      <div className="mt-4 lg:mt-0 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-start">
        {/* LEFT COLUMN: Bench Recipe Instrument */}
        <div className="lg:col-span-7 lagarto-adaptive-stack">
          {/* Edit Mode Banner */}
          {isEditing && (
            <div
              data-testid="edit-mode-banner"
              className="px-4 py-2.5 rounded-xl bg-accent-soft border border-accent/35 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2 min-w-0 text-xs font-mono text-ink">
                <Pencil className="w-3.5 h-3.5 text-accent shrink-0" aria-hidden="true" />
                <span className="truncate">
                  Editando <strong>{editingBatchLabel || 'lote sem código'}</strong>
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

          {/* 01. BATCH IDENTIFICATION */}
          <section aria-label="Identificação do lote" className="lagarto-card lagarto-adaptive-pad space-y-3">
            <div>
              <label
                htmlFor="batch-recipe-name"
                className="block text-xs font-semibold text-muted mb-1"
              >
                Nome da receita
              </label>
              <input
                id="batch-recipe-name"
                type="text"
                value={form.recipeName}
                onChange={(e) => setForm((p) => ({ ...p, recipeName: e.target.value }))}
                placeholder="Ex.: Butiá com Gengibre"
                className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline text-base font-medium text-ink placeholder:text-muted/65 placeholder:font-normal focus:outline-none focus:border-accent"
              />
            </div>

            <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center gap-1 mb-1">
                  <label htmlFor="batch-code" className="block text-xs font-semibold text-muted">
                    Lote
                  </label>
                  <InfoTooltip
                    label="Código do lote (nº / ano)"
                    content="Digite o número da leva (ex.: 01) e o ano (ex.: 26). A barra / já fica ativa automaticamente."
                  />
                </div>
                <BatchCodeInput
                  id="batch-code"
                  value={form.batchCode}
                  onChange={(nextCode) => setForm((p) => ({ ...p, batchCode: nextCode }))}
                />
              </div>

              <div>
                <label
                  htmlFor="batch-origin"
                  className="block text-xs font-semibold text-muted mb-1"
                >
                  Procedência
                </label>
                <input
                  id="batch-origin"
                  type="text"
                  value={form.origin}
                  onChange={(e) => setForm((p) => ({ ...p, origin: e.target.value }))}
                  placeholder="Ex.: Feira ou quintal"
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline text-base text-ink placeholder:text-muted/65 focus:outline-none focus:border-accent"
                />
              </div>
            </div>

            {/* Single Clickable Monospaced Metadata Strip */}
            <div className="pt-1">
              <button
                type="button"
                data-testid="metadata-summary-strip"
                onClick={() => setMetaExpanded((prev) => !prev)}
                aria-expanded={metaExpanded}
                className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-subtle/60 border border-hairline/80 flex items-center justify-between gap-3 text-left hover:border-strong transition-colors duration-150 cursor-pointer"
              >
                <span className="font-mono text-[11px] sm:text-xs tabular-nums text-ink leading-relaxed whitespace-normal break-words">
                  {metadataSummaryText}
                </span>
                <span className="text-[11px] sm:text-xs font-mono text-accent font-semibold shrink-0">
                  {metaExpanded ? 'Fechar' : 'Editar'}
                </span>
              </button>

              {metaExpanded && (
                <div className="mt-3 pt-3 border-t border-hairline space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label
                        htmlFor="batch-start-date"
                        className="block text-xs font-semibold text-muted mb-1"
                      >
                        Data de início
                      </label>
                      <input
                        id="batch-start-date"
                        type="date"
                        value={form.startDate}
                        onChange={(e) => setForm((p) => ({ ...p, startDate: e.target.value }))}
                        className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline font-mono text-base text-ink focus:outline-none focus:border-accent"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="batch-maceration-days"
                        className="block text-xs font-semibold text-muted mb-1"
                      >
                        Maceração (dias)
                      </label>
                      <input
                        id="batch-maceration-days"
                        type="text"
                        inputMode="decimal"
                        value={form.macerationDays}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, macerationDays: e.target.value }))
                        }
                        placeholder="20"
                        className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline font-mono tabular-nums text-base text-ink focus:outline-none focus:border-accent"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="batch-bottle-vol"
                        className="block text-xs font-semibold text-muted mb-1"
                      >
                        Frasco útil (ml)
                      </label>
                      <input
                        id="batch-bottle-vol"
                        type="text"
                        inputMode="decimal"
                        value={form.bottleVolumeMl}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, bottleVolumeMl: e.target.value }))
                        }
                        placeholder="270"
                        className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline font-mono tabular-nums text-base text-ink focus:outline-none focus:border-accent"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="batch-bench-notes"
                      className="block text-xs font-semibold text-muted mb-1"
                    >
                      Notas de bancada (opcional)
                    </label>
                    <textarea
                      id="batch-bench-notes"
                      rows={2}
                      value={form.benchNotes}
                      onChange={(e) => setForm((p) => ({ ...p, benchNotes: e.target.value }))}
                      placeholder="Ex.: Cor âmbar viva, coar em voal duplo, fruta bem madura..."
                      className="w-full px-3 py-2 rounded-lg bg-elevated border border-hairline text-base text-ink placeholder:text-muted/65 focus:outline-none focus:border-accent resize-y"
                    />
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* 02. MAIN RECIPE SHEET */}
          <section
            aria-label="Receita da infusão"
            className="lagarto-card divide-y divide-hairline overflow-hidden"
          >
            {/* BLOCK A: LÍQUIDOS */}
            <div className="lagarto-adaptive-pad space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-xl font-bold uppercase tracking-[0.04em] text-ink leading-none flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-accent shrink-0" aria-hidden="true" />
                  Líquidos
                </h2>
                <button
                  type="button"
                  onClick={() => setPickerKind('base')}
                  className="min-h-[44px] px-3.5 py-2 rounded-lg border border-accent/40 bg-accent-soft text-accent text-xs font-mono font-bold flex items-center gap-1.5 hover:bg-accent hover:text-accent-ink transition-colors duration-150 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Base
                </button>
              </div>

              {form.liquids.length === 0 ? (
                <p className="py-3 text-sm text-muted">
                  Nenhum líquido na leva. Toque em <strong>+ Base</strong> para adicionar.
                </p>
              ) : (
                <ul className="divide-y divide-hairline/70">
                  {form.liquids.map((liq, idx) => {
                    const isAdjusted = Boolean(expandedLiquidIds[liq.id]);
                    const abvVal = parseLocaleNumber(liq.abvPercent);
                    const sugVal = parseLocaleNumber(liq.sugarGPerMl ?? '0');
                    const volVal = parseLocaleNumber(liq.volumeMl);
                    const safeAbv = abvVal !== null && !Number.isNaN(abvVal) ? abvVal : 0;
                    const hasSugar = sugVal !== null && !Number.isNaN(sugVal) && sugVal > 0;
                    const syrupSugarG =
                      hasSugar && volVal !== null && !Number.isNaN(volVal) && volVal > 0
                        ? volVal * sugVal
                        : 0;
                    const displayName = liq.name.trim() || `Líquido ${idx + 1}`;

                    return (
                      <li key={liq.id} className="py-3 first:pt-1 last:pb-1 space-y-2">
                        <div className="flex items-center gap-2 sm:gap-3">
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-ink leading-snug break-words">
                              {displayName}
                            </p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-xs text-muted tabular-nums">
                              <span>
                                {formatPtNumber(safeAbv, safeAbv % 1 === 0 ? 0 : 1)}% vol.
                              </span>
                              {hasSugar && (
                                <span>
                                  · {formatPtNumber(sugVal, 2)} g/ml
                                  {syrupSugarG > 0
                                    ? ` (+${formatPtNumber(syrupSugarG, 0)} g)`
                                    : ''}
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedLiquidIds((prev) => ({
                                    ...prev,
                                    [liq.id]: !prev[liq.id],
                                  }))
                                }
                                aria-expanded={isAdjusted}
                                aria-label={`Ajustar parâmetros de ${displayName}`}
                                className="min-h-[44px] min-w-[44px] -my-3 -mx-1.5 px-1.5 inline-flex items-center justify-center gap-1 underline underline-offset-4 text-muted hover:text-accent cursor-pointer touch-manipulation"
                              >
                                <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
                                {isAdjusted ? 'Ocultar' : 'Ajustar'}
                              </button>
                            </div>
                          </div>

                          <div className="w-28 sm:w-32 shrink-0 relative">
                            <label htmlFor={`liquid-vol-${liq.id}`} className="sr-only">
                              Volume em ml de {displayName}
                            </label>
                            <input
                              ref={registerQuantityRef(liq.id)}
                              id={`liquid-vol-${liq.id}`}
                              type="text"
                              inputMode="decimal"
                              value={liq.volumeMl}
                              onChange={(e) =>
                                handleUpdateLiquid(liq.id, { volumeMl: e.target.value })
                              }
                              placeholder="0"
                              className="w-full min-h-[44px] pl-3 pr-9 py-2 rounded-lg bg-elevated border border-hairline font-mono tabular-nums text-base font-bold text-right text-ink focus:outline-none focus:border-accent"
                            />
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 font-mono text-xs text-muted"
                            >
                              ml
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleRemoveLiquid(liq.id)}
                            aria-label={`Remover ${displayName}`}
                            className="min-h-[44px] min-w-[44px] -mr-2 rounded-lg flex items-center justify-center text-muted hover:text-danger hover:bg-danger-soft/50 transition-colors cursor-pointer shrink-0"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        {isAdjusted && (
                          <div className="pt-2.5 pb-1 pl-3 border-l-2 border-accent/40 grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label
                                htmlFor={`liquid-name-${liq.id}`}
                                className="block text-xs text-muted mb-1"
                              >
                                Nome
                              </label>
                              <input
                                id={`liquid-name-${liq.id}`}
                                type="text"
                                value={liq.name}
                                onChange={(e) =>
                                  handleUpdateLiquid(liq.id, { name: e.target.value })
                                }
                                className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline text-base text-ink focus:outline-none focus:border-accent"
                              />
                            </div>
                            <div>
                              <label
                                htmlFor={`liquid-abv-${liq.id}`}
                                className="block text-xs text-muted mb-1"
                              >
                                Teor (% v/v)
                              </label>
                              <input
                                id={`liquid-abv-${liq.id}`}
                                type="text"
                                inputMode="decimal"
                                value={liq.abvPercent}
                                onChange={(e) =>
                                  handleUpdateLiquid(liq.id, { abvPercent: e.target.value })
                                }
                                className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline font-mono tabular-nums text-base text-ink focus:outline-none focus:border-accent"
                              />
                            </div>
                            <div>
                              <label
                                htmlFor={`liquid-sugar-${liq.id}`}
                                className="block text-xs text-muted mb-1"
                              >
                                Açúcar (g/ml)
                              </label>
                              <input
                                id={`liquid-sugar-${liq.id}`}
                                type="text"
                                inputMode="decimal"
                                value={liq.sugarGPerMl}
                                onChange={(e) =>
                                  handleUpdateLiquid(liq.id, { sugarGPerMl: e.target.value })
                                }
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
            </div>

            {/* BLOCK B: FRUTAS E BOTÂNICOS */}
            <div className="lagarto-adaptive-pad space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-xl font-bold uppercase tracking-[0.04em] text-ink leading-none flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-botanic shrink-0" aria-hidden="true" />
                  Frutas e Botânicos
                </h2>
                <button
                  type="button"
                  onClick={() => setPickerKind('fruit')}
                  className="min-h-[44px] px-3.5 py-2 rounded-lg border border-botanic/40 bg-botanic-soft text-botanic text-xs font-mono font-bold flex items-center gap-1.5 hover:bg-botanic hover:text-accent-ink transition-colors duration-150 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Fruta
                </button>
              </div>

              {form.fruits.length === 0 ? (
                <p className="py-2 text-sm text-muted">
                  Nenhuma fruta ou botânico adicionado ainda.
                </p>
              ) : (
                <ul className="divide-y divide-hairline/70">
                  {form.fruits.map((fruit, idx) => {
                    const isAdjusted = Boolean(expandedFruitIds[fruit.id]);
                    const displayName = fruit.name.trim() || `Botânico ${idx + 1}`;
                    const waterMl = computeFruitWaterMl(fruit);
                    const moist = parseLocaleNumber(fruit.moisturePercent) ?? 0;
                    const pulp =
                      fruit.usablePulpPercent === ''
                        ? 100
                        : parseLocaleNumber(fruit.usablePulpPercent) ?? 100;
                    const ext = parseLocaleNumber(fruit.extractionFactorPercent) ?? 0;

                    return (
                      <li key={fruit.id} className="py-3 first:pt-1 last:pb-1 space-y-2">
                        <div className="flex items-center gap-2 sm:gap-3">
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-ink leading-snug break-words">
                              {displayName}
                            </p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono text-xs text-muted tabular-nums">
                              <span>
                                {formatPtNumber(moist, moist % 1 === 0 ? 0 : 1)}% umid. ·{' '}
                                {formatPtNumber(pulp, pulp % 1 === 0 ? 0 : 1)}% polpa ·{' '}
                                {formatPtNumber(ext, ext % 1 === 0 ? 0 : 1)}% extr. · ~
                                {formatPtNumber(waterMl, 0)} ml água
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedFruitIds((prev) => ({
                                    ...prev,
                                    [fruit.id]: !prev[fruit.id],
                                  }))
                                }
                                aria-expanded={isAdjusted}
                                aria-label={`Ajustar parâmetros de ${displayName}`}
                                className="min-h-[44px] min-w-[44px] -my-3 -mx-1.5 px-1.5 inline-flex items-center justify-center gap-1 underline underline-offset-4 text-muted hover:text-botanic cursor-pointer touch-manipulation"
                              >
                                <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
                                {isAdjusted ? 'Ocultar' : 'Ajustar'}
                              </button>
                            </div>
                          </div>

                          <div className="w-28 sm:w-32 shrink-0 relative">
                            <label htmlFor={`fruit-weight-${fruit.id}`} className="sr-only">
                              Peso em gramas de {displayName}
                            </label>
                            <input
                              ref={registerQuantityRef(fruit.id)}
                              id={`fruit-weight-${fruit.id}`}
                              type="text"
                              inputMode="decimal"
                              value={fruit.weightG}
                              onChange={(e) =>
                                handleUpdateFruit(fruit.id, { weightG: e.target.value })
                              }
                              placeholder="0"
                              className="w-full min-h-[44px] pl-3 pr-8 py-2 rounded-lg bg-elevated border border-hairline font-mono tabular-nums text-base font-bold text-right text-ink focus:outline-none focus:border-accent"
                            />
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 font-mono text-xs text-muted"
                            >
                              g
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleRemoveFruit(fruit.id)}
                            aria-label={`Remover ${displayName}`}
                            className="min-h-[44px] min-w-[44px] -mr-2 rounded-lg flex items-center justify-center text-muted hover:text-danger hover:bg-danger-soft/50 transition-colors cursor-pointer shrink-0"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        {isAdjusted && (
                          <div className="pt-2.5 pb-1 pl-3 border-l-2 border-botanic/40 space-y-3">
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                              <div>
                                <label
                                  htmlFor={`fruit-pulp-${fruit.id}`}
                                  className="block text-xs text-muted mb-1"
                                >
                                  Polpa útil (%)
                                </label>
                                <input
                                  id={`fruit-pulp-${fruit.id}`}
                                  type="text"
                                  inputMode="decimal"
                                  value={fruit.usablePulpPercent}
                                  onChange={(e) =>
                                    handleUpdateFruit(fruit.id, {
                                      usablePulpPercent: e.target.value,
                                    })
                                  }
                                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline font-mono tabular-nums text-base text-ink focus:outline-none focus:border-accent"
                                />
                              </div>

                              <div>
                                <label
                                  htmlFor={`fruit-moisture-${fruit.id}`}
                                  className="block text-xs text-muted mb-1"
                                >
                                  Umidade (%)
                                </label>
                                <input
                                  id={`fruit-moisture-${fruit.id}`}
                                  type="text"
                                  inputMode="decimal"
                                  value={fruit.moisturePercent}
                                  onChange={(e) =>
                                    handleUpdateFruit(fruit.id, {
                                      moisturePercent: e.target.value,
                                    })
                                  }
                                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline font-mono tabular-nums text-base text-ink focus:outline-none focus:border-accent"
                                />
                              </div>

                              <div className="col-span-2 sm:col-span-1">
                                <label
                                  htmlFor={`fruit-ext-factor-${fruit.id}`}
                                  className="block text-xs text-muted mb-1"
                                >
                                  Extração (%)
                                </label>
                                <input
                                  id={`fruit-ext-factor-${fruit.id}`}
                                  type="text"
                                  inputMode="decimal"
                                  value={fruit.extractionFactorPercent}
                                  onChange={(e) =>
                                    handleUpdateFruit(fruit.id, {
                                      extractionMode: 'custom',
                                      extractionFactorPercent: e.target.value,
                                    })
                                  }
                                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline font-mono tabular-nums text-base text-ink focus:outline-none focus:border-accent"
                                />
                              </div>
                            </div>

                            <div>
                              <label
                                htmlFor={`fruit-mode-${fruit.id}`}
                                className="block text-xs text-muted mb-1"
                              >
                                Modo de extração
                              </label>
                              <select
                                id={`fruit-mode-${fruit.id}`}
                                value={fruit.extractionMode}
                                onChange={(e) =>
                                  handleExtractionModeChange(
                                    fruit.id,
                                    e.target.value as ExtractionModeId
                                  )
                                }
                                className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline text-base text-ink focus:outline-none focus:border-accent"
                              >
                                {EXTRACTION_OPTIONS.map((opt) => (
                                  <option key={opt.id} value={opt.id}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* BLOCK C: AÇÚCAR SÓLIDO */}
            <div className="lagarto-adaptive-pad flex items-center justify-between gap-4">
              <div className="min-w-0">
                <label
                  htmlFor="solid-sugar-grams"
                  className="flex items-center gap-2 font-display text-xl font-bold uppercase tracking-[0.04em] text-ink leading-none"
                >
                  <span className="w-2 h-2 rounded-full bg-warn shrink-0" aria-hidden="true" />
                  <span>
                    Açúcar sólido{' '}
                    <span className="font-sans text-xs font-normal normal-case tracking-normal text-muted">
                      (opcional)
                    </span>
                  </span>
                </label>
                <p className="mt-1 font-mono text-xs tabular-nums text-muted">
                  {result.solidSugarGrams > 0
                    ? `+${formatPtNumber(result.sugarVolumeMl, 1)} ml · 0,62 ml/g`
                    : 'Deslocamento 0,62 ml/g'}
                </p>
              </div>

              <div className="w-28 sm:w-32 shrink-0 relative">
                <input
                  id="solid-sugar-grams"
                  type="text"
                  inputMode="decimal"
                  value={form.sugarGrams}
                  onChange={(e) => setForm((p) => ({ ...p, sugarGrams: e.target.value }))}
                  placeholder="0"
                  className="w-full min-h-[44px] pl-3 pr-8 py-2 rounded-lg bg-elevated border border-hairline font-mono tabular-nums text-base font-bold text-right text-ink focus:outline-none focus:border-accent"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 font-mono text-xs text-muted"
                >
                  g
                </span>
              </div>
            </div>
          </section>

          {/* 03. THREE COLLAPSED SECONDARY ACCORDIONS */}
          <section
            aria-label="Ferramentas secundárias de bancada"
            className="lagarto-card divide-y divide-hairline overflow-hidden"
          >
            <RecipeScalerBar
              theoreticalTotalMl={result.theoreticalTotalMl}
              bottleVolumeMlRaw={form.bottleVolumeMl}
              onApplyScale={onApplyScale}
            />

            <ReverseAbvAccordion
              result={result}
              bases={bases}
              onApplyLiquidAdjustment={handleApplyReverseAdjustment}
              onNotify={onNotify}
            />

            <div>
              <button
                type="button"
                onClick={() => setFiltrationOpen((prev) => !prev)}
                aria-expanded={filtrationOpen}
                className="w-full min-h-[54px] px-4 sm:px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-subtle/50 transition-colors duration-150 cursor-pointer"
              >
                <span className="flex items-start gap-2.5 min-w-0">
                  <Droplets className="w-4 h-4 text-accent shrink-0 mt-1" aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block font-display text-lg font-bold uppercase tracking-[0.04em] text-ink leading-tight">
                      Filtragem real e rendimento
                    </span>
                    {!filtrationOpen && (
                      <span
                        data-testid="filtration-closed-summary"
                        className="mt-0.5 block font-mono text-xs tabular-nums text-muted leading-snug"
                      >
                        {filtrationClosedSummary}
                      </span>
                    )}
                  </span>
                </span>
                <span className="shrink-0 text-muted">
                  {filtrationOpen ? (
                    <ChevronUp className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-4 h-4" aria-hidden="true" />
                  )}
                </span>
              </button>

              {filtrationOpen && (
                <div className="px-4 sm:px-5 pb-5 pt-3 border-t border-hairline space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <label
                        htmlFor="recovered-volume-ml"
                        className="block text-sm font-medium text-ink"
                      >
                        Volume recuperado após coar
                      </label>
                      <p className="text-xs text-muted mt-0.5">
                        Teórico atual: {formatPtNumber(result.theoreticalTotalMl, 1)} ml
                      </p>
                    </div>

                    <div className="w-32 shrink-0 relative">
                      <input
                        id="recovered-volume-ml"
                        type="text"
                        inputMode="decimal"
                        value={form.recoveredVolumeMl}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, recoveredVolumeMl: e.target.value }))
                        }
                        placeholder="0"
                        className="w-full min-h-[44px] pl-3 pr-9 py-2 rounded-lg bg-elevated border border-hairline font-mono tabular-nums text-base font-bold text-right text-ink focus:outline-none focus:border-accent"
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 font-mono text-xs text-muted"
                      >
                        ml
                      </span>
                    </div>
                  </div>

                  {result.yieldStats && (
                    <div className="pt-3 border-t border-dashed border-hairline font-mono text-xs tabular-nums space-y-1.5">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-muted">Perda retida no bagaço</span>
                        <span className="font-bold text-ink">
                          {formatPtNumber(result.yieldStats.pomaceLossMl, 1)} ml (
                          {formatPtNumber(result.yieldStats.pomaceLossPercent, 1)}%)
                        </span>
                      </div>
                      {result.yieldStats.bottleVolumeMl > 0 && (
                        <>
                          <div className="flex items-baseline justify-between gap-3">
                            <span className="text-muted">
                              Frascos completos (
                              {formatPtNumber(result.yieldStats.bottleVolumeMl, 0)} ml)
                            </span>
                            <span className="font-bold text-ink">
                              {result.yieldStats.fullBottles}{' '}
                              {result.yieldStats.fullBottles === 1 ? 'frasco' : 'frascos'}
                            </span>
                          </div>
                          <div className="flex items-baseline justify-between gap-3">
                            <span className="text-muted">Sobra após envase</span>
                            <span className="text-ink">
                              {formatPtNumber(result.yieldStats.remainderMl, 1)} ml
                            </span>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* VALIDATION ISSUES */}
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

          {/* PRIMARY FOOTER ACTIONS */}
          <div className="pt-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            {isEditing ? (
              <>
                <button
                  type="button"
                  onClick={onUpdateBatch}
                  disabled={!canSave}
                  className="flex-1 min-h-[48px] px-5 py-3 rounded-xl bg-accent text-accent-ink text-sm font-semibold flex items-center justify-center gap-2 hover:bg-accent-hover disabled:opacity-45 disabled:cursor-not-allowed transition-colors duration-150 cursor-pointer"
                >
                  {justSaved ? (
                    <>
                      <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                      Lote atualizado
                    </>
                  ) : (
                    <>
                      <BookmarkCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                      Atualizar Lote
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onSaveAsCopy}
                  disabled={!canSave}
                  className="min-h-[48px] px-4 py-3 rounded-xl border border-hairline bg-card text-ink text-sm font-medium flex items-center justify-center gap-2 hover:border-strong disabled:opacity-45 disabled:cursor-not-allowed transition-colors duration-150 whitespace-nowrap cursor-pointer"
                >
                  <CopyPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Salvar cópia
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onSaveBatch}
                disabled={!canSave}
                className="flex-1 min-h-[48px] px-5 py-3 rounded-xl bg-accent text-accent-ink text-sm font-semibold flex items-center justify-center gap-2 hover:bg-accent-hover disabled:opacity-45 disabled:cursor-not-allowed transition-colors duration-150 cursor-pointer"
              >
                {justSaved ? (
                  <>
                    <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                    Lote salvo no histórico
                  </>
                ) : (
                  <>
                    <BookmarkCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                    Salvar Lote
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onCalculateCmv}
              disabled={!result.hasValidVolume}
              className="min-h-[48px] px-4 py-3 rounded-xl border border-hairline bg-card text-ink text-sm font-medium flex items-center justify-center gap-2 hover:border-accent hover:text-accent disabled:opacity-45 disabled:cursor-not-allowed transition-colors duration-150 whitespace-nowrap cursor-pointer"
            >
              <Coins className="w-4 h-4 shrink-0 text-accent" aria-hidden="true" />
              Calcular CMV
            </button>
          </div>
        </div>

        {/* RIGHT COLUMN (DESKTOP >= 1024px): Sticky Live 3-Indicator HUD + Permanent Sheet */}
        <aside
          aria-label="Indicadores ao vivo e ficha técnica"
          className="hidden lg:block lg:col-span-5 lg:sticky lagarto-desktop-hud-panel lagarto-card p-6 space-y-5"
        >
          <BenchHud result={result} variant="desktop" />
          <SheetPanel
            form={form}
            result={result}
            brandName={brandName}
            onPrint={onPrintSheet}
            onNotify={onNotify}
          />
        </aside>
      </div>

      {/* MOBILE BOTTOM SHEET: Ficha Completa / Rótulo Físico */}
      <CompleteSheetModal
        open={mobileSheetOpen}
        onClose={onCloseMobileSheet}
        form={form}
        result={result}
        brandName={brandName}
        onPrint={onPrintSheet}
        onNotify={onNotify}
        title="Ficha e Rótulo"
      />

      {/* ON-DEMAND INGREDIENT PICKER SHEETS */}
      {pickerKind === 'base' && (
        <IngredientPickerSheet
          open={true}
          kind="base"
          items={bases}
          onSelect={handleSelectBaseFromPicker}
          onRequestCreate={(initial) => {
            setPickerKind(null);
            setQuickBaseInitialName(initial);
            setQuickBaseOpen(true);
          }}
          onClose={() => setPickerKind(null)}
        />
      )}

      {pickerKind === 'fruit' && (
        <IngredientPickerSheet
          open={true}
          kind="fruit"
          items={library}
          onSelect={handleSelectFruitFromPicker}
          onRequestCreate={(initial) => {
            setPickerKind(null);
            setQuickFruitInitialName(initial);
            setQuickFruitOpen(true);
          }}
          onClose={() => setPickerKind(null)}
        />
      )}

      {/* INLINE QUICK-CREATE MODALS */}
      <QuickBaseModal
        open={quickBaseOpen}
        onClose={() => setQuickBaseOpen(false)}
        onSave={handleQuickBaseSaved}
        initialName={quickBaseInitialName}
      />

      <QuickBotanicalModal
        open={quickFruitOpen}
        onClose={() => setQuickFruitOpen(false)}
        onSave={handleQuickFruitSaved}
        initialName={quickFruitInitialName}
      />
    </div>
  );
};
