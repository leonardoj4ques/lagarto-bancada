import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  BookmarkCheck,
  Check,
  ChevronDown,
  Coins,
  Copy,
  CopyPlus,
  Droplets,
  FlaskConical,
  FlaskRound,
  GlassWater,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Snowflake,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useDialogA11y } from '../hooks/useDialogA11y';
import type {
  BaseLiquidItem,
  PreBatchCalculationResult,
  PreBatchFormState,
  PreBatchIngredientEntry,
  PreBatchUnit,
  SavedBatch,
  SavedPreBatchRecipe,
} from '../types/infusion';
import { formatPtNumber, normalizeSearchText } from '../utils/infusionMath';
import {
  createPreBatchIngredient,
  formatPreBatchQuantity,
  formatPreBatchSheetText,
  PRE_BATCH_TEMPLATES,
} from '../utils/preBatchMath';
import { InfoTooltip } from './InfoTooltip';

interface PreBatchTabProps {
  form: PreBatchFormState;
  setForm: React.Dispatch<React.SetStateAction<PreBatchFormState>>;
  result: PreBatchCalculationResult;
  recipes: SavedPreBatchRecipe[];
  editingRecipeLabel: string | null;
  bases: BaseLiquidItem[];
  savedBatches: SavedBatch[];
  brandName: string;
  onSaveRecipe: () => void;
  onUpdateRecipe: () => void;
  onSaveRecipeAsCopy: () => void;
  onEditRecipe: (recipe: SavedPreBatchRecipe) => void;
  onDuplicateRecipe: (recipe: SavedPreBatchRecipe) => void;
  onDeleteRecipe: (id: string) => void;
  onExitEditMode: () => void;
  onClearForm: () => void;
  onSendToCmv: (form: PreBatchFormState) => void;
  onNotify: (message: string) => void;
  justSaved: boolean;
}

const METHOD_PRESETS = [
  'Batido com gelo',
  'Mexido com gelo',
  'Montado com gelo',
  'Direto do freezer',
] as const;

const BOTTLE_SIZE_PRESETS = ['500', '700', '750', '1000', '1500'] as const;

const DILUTION_PRESETS = [
  { pct: '0', label: '0%', sub: 'Vai no gelo' },
  { pct: '18', label: '18%', sub: 'Mexido pronto' },
  { pct: '22', label: '22%', sub: 'Batido pronto' },
] as const;

const QUICK_ADD_ITEMS: {
  label: string;
  name: string;
  quantity: string;
  unit: PreBatchUnit;
  inPreBatch: boolean;
  abvPercent: string;
}[] = [
  { label: '+ Limão fresco (na hora)', name: 'Suco de limão fresco', quantity: '25', unit: 'ml', inPreBatch: false, abvPercent: '0' },
  { label: '+ Clara / aquafaba (na hora)', name: 'Clara / aquafaba', quantity: '15', unit: 'ml', inPreBatch: false, abvPercent: '0' },
  { label: '+ Tônica / gás (na hora)', name: 'Água tônica gelada', quantity: '150', unit: 'ml', inPreBatch: false, abvPercent: '0' },
  { label: '+ Xarope 1:1 (garrafa)', name: 'Xarope simples (1:1)', quantity: '20', unit: 'ml', inPreBatch: true, abvPercent: '0' },
  { label: '+ Angostura (garrafa)', name: 'Angostura Bitters', quantity: '2', unit: 'dash', inPreBatch: true, abvPercent: '44.7' },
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

export const PreBatchTab: React.FC<PreBatchTabProps> = ({
  form,
  setForm,
  result,
  recipes,
  editingRecipeLabel,
  bases,
  savedBatches,
  brandName,
  onSaveRecipe,
  onUpdateRecipe,
  onSaveRecipeAsCopy,
  onEditRecipe,
  onDuplicateRecipe,
  onDeleteRecipe,
  onExitEditMode,
  onClearForm,
  onSendToCmv,
  onNotify,
  justSaved,
}) => {
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerTab, setPickerTab] = useState<'bases' | 'lotes'>('bases');
  const [pickerQuery, setPickerQuery] = useState('');
  const [savedSearch, setSavedSearch] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const pickerDialogRef = useDialogA11y(pickerOpen, () => setPickerOpen(false));

  const hasErrors = result.issues.some((i) => i.severity === 'error');
  const canSave = (form.name.trim().length > 0 || form.ingredients.length > 0) && !hasErrors;

  const inBatchCount = form.ingredients.filter((i) => i.inPreBatch).length;
  const freshCount = form.ingredients.filter((i) => !i.inPreBatch).length;

  const updateIngredient = (id: string, patch: Partial<PreBatchIngredientEntry>) => {
    setForm((prev) => ({
      ...prev,
      ingredients: prev.ingredients.map((item) =>
        item.id === id ? { ...item, ...patch } : item
      ),
    }));
  };

  const removeIngredient = (id: string) => {
    setForm((prev) => ({
      ...prev,
      ingredients: prev.ingredients.filter((item) => item.id !== id),
    }));
  };

  const addBlankIngredient = (inPreBatch: boolean) => {
    setForm((prev) => ({
      ...prev,
      ingredients: [
        ...prev.ingredients,
        createPreBatchIngredient({
          name: '',
          quantity: '',
          unit: 'ml',
          inPreBatch,
          abvPercent: '',
        }),
      ],
    }));
  };

  const addQuickPreset = (preset: (typeof QUICK_ADD_ITEMS)[number]) => {
    setForm((prev) => ({
      ...prev,
      ingredients: [
        ...prev.ingredients,
        createPreBatchIngredient({
          name: preset.name,
          quantity: preset.quantity,
          unit: preset.unit,
          inPreBatch: preset.inPreBatch,
          abvPercent: preset.abvPercent,
        }),
      ],
    }));
    onNotify(`"${preset.name}" adicionado (${preset.inPreBatch ? 'na garrafa' : 'na hora'}).`);
  };

  const addFromBase = (base: BaseLiquidItem) => {
    setForm((prev) => ({
      ...prev,
      ingredients: [
        ...prev.ingredients,
        createPreBatchIngredient({
          name: base.name,
          quantity: base.category === 'destilado' ? '50' : base.category === 'xarope' ? '20' : '30',
          unit: 'ml',
          inPreBatch: base.category !== 'agua_suco',
          abvPercent: String(base.defaultAbv).replace('.', ','),
          sourceKind: 'base',
          sourceId: base.id,
        }),
      ],
    }));
    setPickerOpen(false);
    onNotify(`"${base.name}" adicionado à receita.`);
  };

  const addFromSavedBatch = (batch: SavedBatch) => {
    const label =
      (batch.form.recipeName ?? '').trim() ||
      (batch.form.batchCode.trim() ? `Infusão ${batch.form.batchCode.trim()}` : 'Infusão da casa');
    setForm((prev) => ({
      ...prev,
      ingredients: [
        ...prev.ingredients,
        createPreBatchIngredient({
          name: label,
          quantity: '50',
          unit: 'ml',
          inPreBatch: true,
          abvPercent: formatPtNumber(batch.summary.estimatedAbv, 1),
          sourceKind: 'batch',
          sourceId: batch.id,
        }),
      ],
    }));
    setPickerOpen(false);
    onNotify(`Infusão "${label}" adicionada à receita.`);
  };

  const applyTemplate = (templateId: string) => {
    const found = PRE_BATCH_TEMPLATES.find((t) => t.id === templateId);
    if (!found) return;
    setForm(found.build());
    setTemplatesOpen(false);
    onNotify(`Modelo "${found.label}" carregado. Ajuste as medidas como preferir.`);
  };

  const handleCopySheet = async () => {
    const text = formatPreBatchSheetText(form, result, { brandName });
    const ok = await copyText(text);
    if (ok) {
      setCopiedKey('sheet');
      window.setTimeout(() => setCopiedKey(null), 2000);
      onNotify('Ficha de Pré-Batch e serviço copiada!');
    } else {
      onNotify('Não foi possível copiar automaticamente.');
    }
  };

  const filteredBases = useMemo(() => {
    const q = normalizeSearchText(pickerQuery);
    if (!q) return bases;
    return bases.filter((b) => normalizeSearchText(b.name).includes(q));
  }, [bases, pickerQuery]);

  const filteredBatches = useMemo(() => {
    const q = normalizeSearchText(pickerQuery);
    if (!q) return savedBatches;
    return savedBatches.filter((b) => {
      const hay = normalizeSearchText(
        `${b.form.recipeName ?? ''} ${b.form.batchCode} ${b.summary.fruitsLabel}`
      );
      return hay.includes(q);
    });
  }, [savedBatches, pickerQuery]);

  const filteredSavedRecipes = useMemo(() => {
    const q = normalizeSearchText(savedSearch);
    if (!q) return recipes;
    return recipes.filter((r) => {
      const hay = normalizeSearchText(
        `${r.form.name} ${r.form.method} ${r.form.ingredients.map((i) => i.name).join(' ')}`
      );
      return hay.includes(q);
    });
  }, [recipes, savedSearch]);

  const servingsFormatted =
    Math.abs(result.servingsCount - Math.round(result.servingsCount)) < 0.05
      ? formatPtNumber(result.servingsCount, 0)
      : formatPtNumber(result.servingsCount, 1);

  const freezerBadge =
    result.freezerStatus === 'freezer_safe'
      ? {
          text: 'Seguro p/ freezer',
          classes: 'bg-botanic-soft text-botanic border-botanic/25',
        }
      : result.freezerStatus === 'slush_risk'
        ? {
            text: 'Pode cristalizar no freezer',
            classes: 'bg-accent-soft text-accent border-accent/25',
          }
        : result.freezerStatus === 'fridge_only'
          ? {
              text: 'Manter na geladeira',
              classes: 'bg-danger-soft text-danger border-danger/25',
            }
          : null;

  return (
    <div className="pt-4 lg:pt-0 pb-6 space-y-6">
      {/* Page Title Row */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-[0.04em] text-ink leading-none">
            Calculadora de Pré-Batch
          </h2>
          <p className="mt-1.5 text-sm text-muted max-w-2xl">
            Monte a receita de 1 drinque, escolha o que entra na garrafa e o que fica separado para a hora do serviço, e calcule o envase exato.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTemplatesOpen((prev) => !prev)}
            aria-expanded={templatesOpen}
            aria-controls="prebatch-templates-drawer"
            className={`min-h-[44px] px-3 py-2 rounded-lg border text-xs font-mono flex items-center gap-1.5 transition-colors cursor-pointer ${
              templatesOpen
                ? 'border-accent bg-accent-soft text-accent font-semibold'
                : 'border-hairline bg-card text-muted hover:border-strong hover:text-ink'
            }`}
          >
            <span>Modelos prontos</span>
            <ChevronDown
              className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
                templatesOpen ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            onClick={onClearForm}
            className="min-h-[44px] px-3 py-2 rounded-lg border border-hairline bg-card text-muted hover:border-strong hover:text-ink text-xs font-mono flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            Limpar ficha
          </button>
        </div>
      </div>

      {/* Collapsible Templates Drawer (hidden by default until requested) */}
      {templatesOpen && (
        <div
          id="prebatch-templates-drawer"
          className="rounded-2xl bg-card border border-accent/35 p-4 space-y-3 animate-fade-in"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="block text-xs font-bold text-ink">
                Modelos clássicos prontos
              </span>
              <span className="block text-[11px] text-muted">
                Escolha um exemplo abaixo para preencher a ficha automaticamente.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setTemplatesOpen(false)}
              aria-label="Fechar modelos prontos"
              className="min-h-[44px] min-w-[44px] -mr-2 rounded-lg flex items-center justify-center text-muted hover:text-ink cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {PRE_BATCH_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => applyTemplate(tpl.id)}
                className="min-h-[44px] px-3 py-2 rounded-xl border border-hairline bg-elevated hover:border-accent/50 hover:bg-accent-soft/45 text-left transition-colors cursor-pointer"
              >
                <span className="block text-xs font-semibold text-ink leading-tight">
                  {tpl.label}
                </span>
                <span className="block text-[11px] text-muted leading-tight mt-0.5">
                  {tpl.subtitle}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Editing Banner */}
      {editingRecipeLabel && (
        <div className="rounded-xl bg-accent-soft border border-accent/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-mono text-ink">
            Editando pré-batch salvo: <strong className="font-bold">{editingRecipeLabel}</strong>
          </div>
          <button
            type="button"
            onClick={onExitEditMode}
            className="min-h-[44px] px-3 py-1.5 rounded-lg bg-card border border-hairline text-xs font-mono text-muted hover:text-ink transition-colors cursor-pointer"
          >
            Sair da edição
          </button>
        </div>
      )}

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Guided 3-Step Builder */}
        <div className="lg:col-span-7 space-y-5">
          {/* PASSO 1: Coquetel e serviço */}
          <section className="rounded-2xl bg-card border border-hairline p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-full bg-accent text-accent-ink text-xs font-mono font-bold flex items-center justify-center shrink-0">
                  1
                </span>
                <div>
                  <h2 className="text-base font-bold text-ink leading-tight">
                    Qual coquetel você vai preparar?
                  </h2>
                  <p className="text-xs text-muted">
                    Informe o nome do drinque e como ele é finalizado no balcão.
                  </p>
                </div>
              </div>
              <InfoTooltip
                label="Como funciona o Pré-Batch"
                content="Você informa a receita de 1 drinque e separa os ingredientes estáveis (destilados, licores, xaropes, bitters) dos ingredientes frescos ou gaseificados (limão, clara, tônica). O app calcula quanto vai na garrafa e qual dose puxar no balcão."
                align="right"
              />
            </div>

            {/* Cocktail Name */}
            <div>
              <label
                htmlFor="prebatch-name"
                className="block text-xs font-medium text-ink mb-1.5"
              >
                Nome do drinque / coquetel
              </label>
              <input
                id="prebatch-name"
                type="text"
                value={form.name}
                onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="Ex.: Whiskey Sour, Negroni, Fitzgerald"
                className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline text-base text-ink placeholder:text-muted/70 focus:outline-none focus:border-accent"
              />
            </div>

            {/* Separate Glass, Ice, and Garnish fields */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="prebatch-glass"
                  className="block text-xs font-medium text-ink mb-1.5"
                >
                  Copo / taça (opcional)
                </label>
                <input
                  id="prebatch-glass"
                  type="text"
                  value={form.glass}
                  onChange={(e) => setForm((prev) => ({ ...prev, glass: e.target.value }))}
                  placeholder="Ex.: Copo baixo, Taça Coupe"
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline text-base text-ink placeholder:text-muted/70 focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <label
                  htmlFor="prebatch-ice"
                  className="block text-xs font-medium text-ink mb-1.5"
                >
                  Gelo (opcional)
                </label>
                <input
                  id="prebatch-ice"
                  type="text"
                  value={form.ice}
                  onChange={(e) => setForm((prev) => ({ ...prev, ice: e.target.value }))}
                  placeholder="Ex.: Gelo grande, Sem gelo"
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline text-base text-ink placeholder:text-muted/70 focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <label
                  htmlFor="prebatch-garnish"
                  className="block text-xs font-medium text-ink mb-1.5"
                >
                  Guarnição (opcional)
                </label>
                <input
                  id="prebatch-garnish"
                  type="text"
                  value={form.garnish}
                  onChange={(e) => setForm((prev) => ({ ...prev, garnish: e.target.value }))}
                  placeholder="Ex.: Twist de laranja, Limão"
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline text-base text-ink placeholder:text-muted/70 focus:outline-none focus:border-accent"
                />
              </div>
            </div>

            {/* Preparation Method */}
            <div>
              <label
                htmlFor="prebatch-method"
                className="block text-xs font-medium text-ink mb-1.5"
              >
                Finalização no balcão (na hora de servir)
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {METHOD_PRESETS.map((m) => {
                  const active = form.method === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, method: m }))}
                      aria-pressed={active}
                      className={`min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                        active
                          ? 'bg-accent text-accent-ink border-accent font-semibold'
                          : 'bg-elevated text-muted border-hairline hover:text-ink hover:border-strong'
                      }`}
                    >
                      {m}
                    </button>
                  );
                })}
              </div>
              <input
                id="prebatch-method"
                type="text"
                value={form.method}
                onChange={(e) => setForm((prev) => ({ ...prev, method: e.target.value }))}
                placeholder="Ou digite o método de preparo..."
                className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline text-base text-ink placeholder:text-muted/70 focus:outline-none focus:border-accent"
              />
            </div>
          </section>

          {/* PASSO 2: Ingredientes de 1 drinque (Na garrafa vs Na hora) */}
          <section className="rounded-2xl bg-card border border-hairline p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-full bg-accent text-accent-ink text-xs font-mono font-bold flex items-center justify-center shrink-0">
                  2
                </span>
                <div>
                  <h2 className="text-base font-bold text-ink leading-tight flex items-center gap-1">
                    <span>Receita de 1 drinque</span>
                    <InfoTooltip
                      label="Na garrafa vs Na hora"
                      content="Ingredientes marcados em 'Na garrafa (Pré-Batch)' são multiplicados para encher a garrafa. Ingredientes marcados em 'Na hora (Separado)' ficam de fora do envase e aparecem destacados na ficha de serviço (ideal para suco cítrico fresco, clara, espuma ou tônica)."
                    />
                  </h2>
                  <p className="text-xs text-muted">
                    {inBatchCount} na garrafa · {freshCount} separado{freshCount === 1 ? '' : 's'} na hora
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPickerQuery('');
                    setPickerOpen(true);
                  }}
                  className="min-h-[44px] px-3 py-2 rounded-lg border border-accent/40 bg-accent-soft text-accent text-xs font-mono font-bold flex items-center gap-1.5 hover:bg-accent hover:text-accent-ink transition-colors cursor-pointer"
                >
                  <FlaskConical className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Da Biblioteca / Lotes
                </button>
                <button
                  type="button"
                  onClick={() => addBlankIngredient(true)}
                  className="min-h-[44px] px-3 py-2 rounded-lg border border-hairline bg-elevated text-ink text-xs font-mono font-semibold flex items-center gap-1.5 hover:border-strong transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Novo item
                </button>
              </div>
            </div>

            {/* Quick Add Chips */}
            <div className="flex flex-wrap gap-1.5">
              {QUICK_ADD_ITEMS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => addQuickPreset(item)}
                  className={`min-h-[44px] px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    item.inPreBatch
                      ? 'border-hairline bg-elevated text-muted hover:text-ink hover:border-strong'
                      : 'border-botanic/30 bg-botanic-soft/60 text-botanic hover:bg-botanic-soft'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Ingredient Rows */}
            {form.ingredients.length === 0 ? (
              <div className="rounded-xl border border-dashed border-strong p-6 text-center space-y-2">
                <p className="text-sm font-medium text-ink">Nenhum ingrediente na receita ainda.</p>
                <p className="text-xs text-muted">
                  Adicione itens da Biblioteca, use um atalho acima ou clique em &quot;Novo item&quot;.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {form.ingredients.map((ing, index) => {
                  const calcItem =
                    (ing.inPreBatch ? result.batchIngredients : result.freshIngredients).find(
                      (c) => c.id === ing.id
                    );

                  return (
                    <div
                      key={ing.id}
                      data-testid={`prebatch-ingredient-${index}`}
                      className={`rounded-xl border p-3.5 space-y-3 transition-colors ${
                        ing.inPreBatch
                          ? 'bg-elevated/70 border-hairline'
                          : 'bg-botanic-soft/35 border-botanic/35'
                      }`}
                    >
                      {/* Top row: Name + Remove */}
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={ing.name}
                          onChange={(e) => updateIngredient(ing.id, { name: e.target.value })}
                          placeholder={`Ingrediente ${index + 1} (ex.: Gin, Limão, Xarope)`}
                          aria-label={`Nome do ingrediente ${index + 1}`}
                          className="flex-1 min-w-0 min-h-[44px] px-3 py-2 rounded-lg bg-card border border-hairline text-base font-medium text-ink placeholder:text-muted/70 focus:outline-none focus:border-accent"
                        />
                        <button
                          type="button"
                          onClick={() => removeIngredient(ing.id)}
                          aria-label={`Remover ${ing.name || `ingrediente ${index + 1}`}`}
                          className="min-h-[44px] min-w-[44px] rounded-lg border border-hairline bg-card text-muted hover:text-danger hover:border-danger/40 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>

                      {/* Destination Toggle: Na garrafa vs Na hora */}
                      <div
                        role="group"
                        aria-label={`Destino de ${ing.name || `ingrediente ${index + 1}`}`}
                        className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-card border border-hairline"
                      >
                        <button
                          type="button"
                          onClick={() => updateIngredient(ing.id, { inPreBatch: true })}
                          aria-pressed={ing.inPreBatch}
                          className={`min-h-[44px] px-2.5 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                            ing.inPreBatch
                              ? 'bg-accent text-accent-ink shadow-xs'
                              : 'text-muted hover:text-ink'
                          }`}
                        >
                          <FlaskRound className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>Na garrafa (Pré-Batch)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => updateIngredient(ing.id, { inPreBatch: false })}
                          aria-pressed={!ing.inPreBatch}
                          className={`min-h-[44px] px-2.5 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                            !ing.inPreBatch
                              ? 'bg-botanic text-white shadow-xs'
                              : 'text-muted hover:text-ink'
                          }`}
                        >
                          <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>Na hora (Separado)</span>
                        </button>
                      </div>

                      {/* Measure + Unit + Optional ABV */}
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-medium text-muted mb-1">
                            Medida (1 drinque)
                          </label>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={ing.quantity}
                            onChange={(e) => updateIngredient(ing.id, { quantity: e.target.value })}
                            placeholder="50"
                            className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-card border border-hairline text-base font-mono tabular-nums text-ink focus:outline-none focus:border-accent"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-muted mb-1">
                            Unidade
                          </label>
                          <select
                            value={ing.unit}
                            onChange={(e) =>
                              updateIngredient(ing.id, { unit: e.target.value as PreBatchUnit })
                            }
                            className="w-full min-h-[44px] px-2.5 py-2 rounded-lg bg-card border border-hairline text-base text-ink focus:outline-none focus:border-accent"
                          >
                            <option value="ml">ml</option>
                            <option value="dash">dash (~0,8 ml)</option>
                            <option value="gota">gota (~0,05 ml)</option>
                            <option value="g">g (gramas)</option>
                            <option value="un">un (unidade)</option>
                          </select>
                        </div>

                        {ing.inPreBatch ? (
                          <div className="col-span-2 sm:col-span-1">
                            <label className="block text-[11px] font-medium text-muted mb-1">
                              ABV % (opcional)
                            </label>
                            <input
                              type="text"
                              inputMode="decimal"
                              value={ing.abvPercent ?? ''}
                              onChange={(e) =>
                                updateIngredient(ing.id, { abvPercent: e.target.value })
                              }
                              placeholder="0"
                              className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-card border border-hairline text-base font-mono tabular-nums text-ink focus:outline-none focus:border-accent"
                            />
                          </div>
                        ) : (
                          <div className="col-span-2 sm:col-span-1 flex items-end">
                            <div className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-botanic-soft/60 border border-botanic/25 flex items-center text-xs text-botanic font-medium">
                              Fica de fora do lote
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Live micro-preview of what this item becomes in the bottle */}
                      {ing.inPreBatch && calcItem && result.hasValidBatch && calcItem.batchQty > 0 && (
                        <div className="text-xs font-mono text-muted flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-hairline/70">
                          <span>
                            No lote ({servingsFormatted} drinques):{' '}
                            <strong className="text-ink">
                              {formatPreBatchQuantity(calcItem.batchQty, calcItem.unit)}
                            </strong>
                            {(calcItem.unit === 'dash' || calcItem.unit === 'gota') &&
                              calcItem.batchVolumeMl > 0 && (
                                <span className="text-muted">
                                  {' '}
                                  (~{formatPtNumber(calcItem.batchVolumeMl, 1)} ml)
                                </span>
                              )}
                          </span>
                          {calcItem.sharePercent > 0 && (
                            <span className="text-[11px] text-accent font-semibold">
                              {formatPtNumber(calcItem.sharePercent, 0)}% da garrafa
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => addBlankIngredient(true)}
                className="min-h-[44px] px-3 py-2 rounded-lg border border-dashed border-strong bg-elevated/60 hover:border-accent text-xs font-medium text-ink flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
                Adicionar item na garrafa
              </button>
              <button
                type="button"
                onClick={() => addBlankIngredient(false)}
                className="min-h-[44px] px-3 py-2 rounded-lg border border-dashed border-botanic/45 bg-botanic-soft/30 hover:bg-botanic-soft/60 text-xs font-medium text-botanic flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Adicionar item para a hora
              </button>
            </div>
          </section>

          {/* PASSO 3: Tamanho da garrafa e pré-diluição */}
          <section className="rounded-2xl bg-card border border-hairline p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-full bg-accent text-accent-ink text-xs font-mono font-bold flex items-center justify-center shrink-0">
                  3
                </span>
                <div>
                  <h2 className="text-base font-bold text-ink leading-tight">
                    Tamanho da garrafa e diluição
                  </h2>
                  <p className="text-xs text-muted">
                    Defina o volume que deseja atingir ou quantos drinques quer render.
                  </p>
                </div>
              </div>
            </div>

            {/* Target Mode Toggle */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-elevated border border-hairline">
              <button
                type="button"
                onClick={() => setForm((prev) => ({ ...prev, targetMode: 'bottle' }))}
                aria-pressed={form.targetMode === 'bottle'}
                className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  form.targetMode === 'bottle'
                    ? 'bg-card text-ink shadow-xs border border-hairline'
                    : 'text-muted hover:text-ink'
                }`}
              >
                Por tamanho da garrafa
              </button>
              <button
                type="button"
                onClick={() => setForm((prev) => ({ ...prev, targetMode: 'servings' }))}
                aria-pressed={form.targetMode === 'servings'}
                className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  form.targetMode === 'servings'
                    ? 'bg-card text-ink shadow-xs border border-hairline'
                    : 'text-muted hover:text-ink'
                }`}
              >
                Por nº de drinques
              </button>
            </div>

            {form.targetMode === 'bottle' ? (
              <div className="space-y-3">
                {/* Bottle Size Presets */}
                <div>
                  <span className="block text-xs font-medium text-ink mb-1.5">
                    Tamanho da garrafa alvo
                  </span>
                  <div className="flex flex-wrap gap-1.5 mb-2.5">
                    {BOTTLE_SIZE_PRESETS.map((size) => {
                      const active = form.bottleVolumeMl.trim() === size;
                      return (
                        <button
                          key={size}
                          type="button"
                          onClick={() => setForm((prev) => ({ ...prev, bottleVolumeMl: size }))}
                          aria-pressed={active}
                          className={`min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-mono font-semibold border transition-colors cursor-pointer ${
                            active
                              ? 'bg-accent text-accent-ink border-accent'
                              : 'bg-elevated text-ink border-hairline hover:border-strong'
                          }`}
                        >
                          {formatPtNumber(Number(size), 0)} ml
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="prebatch-bottle-vol"
                        className="block text-[11px] font-medium text-muted mb-1"
                      >
                        Volume por garrafa (ml)
                      </label>
                      <input
                        id="prebatch-bottle-vol"
                        type="text"
                        inputMode="decimal"
                        value={form.bottleVolumeMl}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, bottleVolumeMl: e.target.value }))
                        }
                        placeholder="750"
                        className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline text-base font-mono tabular-nums text-ink focus:outline-none focus:border-accent"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="prebatch-bottle-count"
                        className="block text-[11px] font-medium text-muted mb-1"
                      >
                        Quantidade de garrafas
                      </label>
                      <input
                        id="prebatch-bottle-count"
                        type="text"
                        inputMode="numeric"
                        value={form.bottleCount}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, bottleCount: e.target.value }))
                        }
                        placeholder="1"
                        className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline text-base font-mono tabular-nums text-ink focus:outline-none focus:border-accent"
                      />
                    </div>
                  </div>
                </div>

                {/* Rounding mode: Whole servings vs Exact bottle */}
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1">
                    <span className="text-xs font-medium text-ink">
                      Como preencher a garrafa?
                    </span>
                    <InfoTooltip
                      label="Doses inteiras vs Garrafa exata"
                      content="Em 'Doses inteiras', o app arredonda para um número fechado de drinques, evitando sobra de meia dose no fim da garrafa e deixando espaço livre para fechar ou agitar. Em 'Encher garrafa exata', escala até atingir o volume exato da garrafa."
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({ ...prev, roundingMode: 'whole_servings' }))
                      }
                      aria-pressed={form.roundingMode === 'whole_servings'}
                      className={`min-h-[44px] p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        form.roundingMode === 'whole_servings'
                          ? 'border-accent bg-accent-soft/60 text-ink'
                          : 'border-hairline bg-elevated text-muted hover:text-ink'
                      }`}
                    >
                      <span className="block text-xs font-bold text-ink">
                        Doses inteiras (com folga)
                      </span>
                      <span className="block text-[11px] text-muted mt-0.5">
                        Não sobra meia dose e deixa espaço para fechar.
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({ ...prev, roundingMode: 'exact_bottle' }))
                      }
                      aria-pressed={form.roundingMode === 'exact_bottle'}
                      className={`min-h-[44px] p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        form.roundingMode === 'exact_bottle'
                          ? 'border-accent bg-accent-soft/60 text-ink'
                          : 'border-hairline bg-elevated text-muted hover:text-ink'
                      }`}
                    >
                      <span className="block text-xs font-bold text-ink">
                        Encher garrafa exata
                      </span>
                      <span className="block text-[11px] text-muted mt-0.5">
                        Calcula a proporção exata até {formatPtNumber(result.targetCapacityMl, 0)} ml.
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="prebatch-target-servings"
                    className="block text-xs font-medium text-ink mb-1.5"
                  >
                    Quantos drinques deseja render?
                  </label>
                  <input
                    id="prebatch-target-servings"
                    type="text"
                    inputMode="decimal"
                    value={form.targetServings}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, targetServings: e.target.value }))
                    }
                    placeholder="15"
                    className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline text-base font-mono tabular-nums text-ink focus:outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label
                    htmlFor="prebatch-ref-bottle"
                    className="block text-xs font-medium text-ink mb-1.5"
                  >
                    Garrafa de referência (ml)
                  </label>
                  <input
                    id="prebatch-ref-bottle"
                    type="text"
                    inputMode="decimal"
                    value={form.bottleVolumeMl}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, bottleVolumeMl: e.target.value }))
                    }
                    placeholder="750"
                    className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline text-base font-mono tabular-nums text-ink focus:outline-none focus:border-accent"
                  />
                </div>
              </div>
            )}

            {/* Pre-dilution (Optional) */}
            <div className="pt-3 border-t border-hairline space-y-2.5">
              <div className="flex items-center gap-1">
                <Droplets className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
                <span className="text-xs font-semibold text-ink">
                  Pré-diluição com água filtrada (opcional)
                </span>
                <InfoTooltip
                  label="Quando usar pré-diluição?"
                  content="Deixe em 0% se o bartender ainda vai bater ou mexer com gelo na hora do pedido. Use 18% a 22% se o coquetel for servido direto da garrafa gelada/freezer para o copo (ex.: Negroni ou Martini engarrafado)."
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {DILUTION_PRESETS.map((preset) => {
                  const active = form.dilutionPercent.trim() === preset.pct;
                  return (
                    <button
                      key={preset.pct}
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({ ...prev, dilutionPercent: preset.pct }))
                      }
                      aria-pressed={active}
                      className={`min-h-[44px] px-3 py-1.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-accent text-accent-ink border-accent'
                          : 'bg-elevated text-ink border-hairline hover:border-strong'
                      }`}
                    >
                      <span className="block text-xs font-mono font-bold leading-tight">
                        {preset.label}
                      </span>
                      <span
                        className={`block text-[10px] leading-tight mt-0.5 ${
                          active ? 'text-accent-ink/85' : 'text-muted'
                        }`}
                      >
                        {preset.sub}
                      </span>
                    </button>
                  );
                })}

                <div className="flex items-center gap-1.5 ml-auto">
                  <label htmlFor="prebatch-dilution" className="text-xs text-muted">
                    Outro %:
                  </label>
                  <input
                    id="prebatch-dilution"
                    type="text"
                    inputMode="decimal"
                    value={form.dilutionPercent}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, dilutionPercent: e.target.value }))
                    }
                    className="w-20 min-h-[44px] px-2.5 py-1.5 rounded-lg bg-elevated border border-hairline text-base font-mono tabular-nums text-ink text-center focus:outline-none focus:border-accent"
                  />
                </div>
              </div>
            </div>

            {/* Notes */}
            <div>
              <label
                htmlFor="prebatch-notes"
                className="block text-xs font-medium text-ink mb-1.5"
              >
                Observações de validade ou serviço (opcional)
              </label>
              <textarea
                id="prebatch-notes"
                rows={2}
                value={form.notes}
                onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
                placeholder="Ex.: Validade 30 dias refrigerado · agitar levemente antes de servir"
                className="w-full px-3 py-2 rounded-lg bg-elevated border border-hairline text-base text-ink placeholder:text-muted/70 focus:outline-none focus:border-accent"
              />
            </div>
          </section>
        </div>

        {/* Right Column: Live Production + Service Summary */}
        <aside className="lg:col-span-5 lg:sticky lg:top-[84px] space-y-4">
          {/* Validation Issues */}
          {result.issues.length > 0 && (
            <div className="space-y-2">
              {result.issues.map((issue, idx) => (
                <div
                  key={`${issue.field}-${idx}`}
                  role="alert"
                  className={`rounded-xl px-3.5 py-2.5 text-xs flex items-start gap-2 border ${
                    issue.severity === 'error'
                      ? 'bg-danger-soft text-danger border-danger/30'
                      : 'bg-accent-soft text-ink border-accent/30'
                  }`}
                >
                  {issue.severity === 'error' ? (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-accent shrink-0 mt-0.5" aria-hidden="true" />
                  )}
                  <span>{issue.message}</span>
                </div>
              ))}
            </div>
          )}

          {/* CARD A: Montagem do Pré-Batch (Envase) */}
          <div className="rounded-2xl bg-card border border-hairline p-4 sm:p-5 space-y-4 shadow-xs">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[11px] font-mono uppercase tracking-[0.08em] text-accent font-bold">
                  Montagem do Pré-Batch
                </span>
                <h2 className="font-display text-xl font-bold uppercase tracking-[0.03em] text-ink leading-tight mt-0.5">
                  {form.name.trim() || 'Receita na Garrafa'}
                </h2>
              </div>
              {freezerBadge && result.estimatedPreBatchAbv !== null && (
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-mono font-semibold shrink-0 ${freezerBadge.classes}`}
                >
                  <Snowflake className="w-3 h-3 shrink-0" aria-hidden="true" />
                  ~{formatPtNumber(result.estimatedPreBatchAbv, 1)}% · {freezerBadge.text}
                </span>
              )}
            </div>

            {/* Key KPIs */}
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-elevated border border-hairline p-2.5">
                <span className="block text-[10px] font-mono uppercase text-muted">
                  Na garrafa
                </span>
                <span
                  data-testid="prebatch-total-ml"
                  className="block font-mono tabular-nums text-lg font-bold text-ink mt-0.5"
                >
                  {result.hasValidBatch
                    ? `${formatPtNumber(result.totalPreBatchVolumeMl, 0)} ml`
                    : '-'}
                </span>
              </div>
              <div className="rounded-xl bg-elevated border border-hairline p-2.5">
                <span className="block text-[10px] font-mono uppercase text-muted">
                  Rendimento
                </span>
                <span
                  data-testid="prebatch-servings-count"
                  className="block font-mono tabular-nums text-lg font-bold text-accent mt-0.5"
                >
                  {result.hasValidBatch ? `${servingsFormatted} dr.` : '-'}
                </span>
              </div>
              <div className="rounded-xl bg-elevated border border-hairline p-2.5">
                <span className="block text-[10px] font-mono uppercase text-muted">
                  {form.targetMode === 'bottle' ? 'Folga livre' : 'Garrafas'}
                </span>
                <span className="block font-mono tabular-nums text-lg font-bold text-ink mt-0.5">
                  {!result.hasValidBatch
                    ? '-'
                    : form.targetMode === 'bottle'
                      ? `${formatPtNumber(result.headspaceMl, 0)} ml`
                      : result.bottlesNeededExact !== null
                        ? `${formatPtNumber(result.bottlesNeededExact, 1)}x`
                        : '-'}
                </span>
              </div>
            </div>

            {form.targetMode === 'servings' &&
              result.hasValidBatch &&
              result.bottleVolumeMl > 0 && (
                <p className="text-xs font-mono text-muted">
                  Em garrafas de {formatPtNumber(result.bottleVolumeMl, 0)} ml:{' '}
                  <strong className="text-ink">
                    {result.fullBottles}{' '}
                    {result.fullBottles === 1 ? 'garrafa cheia' : 'garrafas cheias'}
                    {result.remainderMl >= 1
                      ? ` + ${formatPtNumber(result.remainderMl, 0)} ml`
                      : ''}
                  </strong>
                  .
                </p>
              )}

            {/* Scaled Bottle Recipe List */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-[0.06em] text-muted">
                <span>Colocar na garrafa (Envase)</span>
                <span>Medida total</span>
              </div>

              {!result.hasValidBatch ? (
                <p className="text-xs text-muted py-3 text-center rounded-xl bg-elevated border border-hairline">
                  Preencha ao menos 1 ingrediente líquido em &quot;Na garrafa&quot; para ver as medidas escaladas.
                </p>
              ) : (
                <ul className="divide-y divide-hairline rounded-xl border border-hairline bg-elevated/55 overflow-hidden">
                  {result.batchIngredients.map((item) => (
                    <li
                      key={item.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <span className="block text-sm font-medium text-ink truncate">
                          {item.name}
                        </span>
                        <span className="block text-[11px] font-mono text-muted">
                          {formatPreBatchQuantity(item.perDrinkQty, item.unit)} / drinque
                          {item.sharePercent > 0
                            ? ` · ${formatPtNumber(item.sharePercent, 0)}%`
                            : ''}
                        </span>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="block font-mono tabular-nums text-sm font-bold text-ink">
                          {formatPreBatchQuantity(item.batchQty, item.unit)}
                        </span>
                        {(item.unit === 'dash' || item.unit === 'gota') &&
                          item.batchVolumeMl > 0 && (
                            <span className="block font-mono text-[11px] text-accent">
                              ~{formatPtNumber(item.batchVolumeMl, 1)} ml
                            </span>
                          )}
                      </div>
                    </li>
                  ))}

                  {result.totalDilutionWaterMl > 0 && (
                    <li className="px-3.5 py-2.5 flex items-center justify-between gap-3 bg-accent-soft/35">
                      <div className="min-w-0">
                        <span className="block text-sm font-medium text-ink">
                          Água filtrada (pré-diluição {formatPtNumber(result.dilutionPercent, 0)}%)
                        </span>
                        <span className="block text-[11px] font-mono text-muted">
                          {formatPtNumber(result.dilutionPerDrinkMl, 1)} ml / drinque
                        </span>
                      </div>
                      <span className="font-mono tabular-nums text-sm font-bold text-accent shrink-0">
                        {formatPtNumber(result.totalDilutionWaterMl, 1)} ml
                      </span>
                    </li>
                  )}
                </ul>
              )}
            </div>
          </div>

          {/* CARD B: Serviço no Balcão (Como fazer 1 drinque) */}
          <div className="rounded-2xl bg-card border-2 border-accent/35 p-4 sm:p-5 space-y-3.5 shadow-xs">
            <div className="flex items-center gap-2">
              <GlassWater className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
              <span className="text-[11px] font-mono uppercase tracking-[0.08em] text-accent font-bold">
                Na hora de servir (1 drinque no balcão)
              </span>
            </div>

            {/* Pour Dose Callout */}
            <div className="rounded-xl bg-accent-soft border border-accent/30 px-4 py-3 flex items-center justify-between gap-3">
              <div>
                <span className="block text-xs font-semibold text-ink">
                  1. Servir da garrafa de Pré-Batch
                </span>
                <span className="block text-[11px] text-muted mt-0.5">
                  {result.dilutionPercent > 0
                    ? `Já inclui ${formatPtNumber(result.dilutionPerDrinkMl, 1)} ml de pré-diluição`
                    : 'Base concentrada pronta para ir ao gelo'}
                </span>
              </div>
              <span
                data-testid="prebatch-pour-dose"
                className="font-mono tabular-nums text-2xl font-extrabold text-accent shrink-0"
              >
                {result.preBatchPourPerDrinkMl > 0
                  ? `${formatPtNumber(
                      result.preBatchPourPerDrinkMl,
                      result.preBatchPourPerDrinkMl % 1 === 0 ? 0 : 1
                    )} ml`
                  : '-'}
              </span>
            </div>

            {/* Fresh Ingredients Added Separately */}
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-ink">
                2. Adicionar separado na hora (fora do pré-batch)
              </span>

              {result.freshIngredients.length === 0 ? (
                <div className="rounded-xl bg-elevated border border-hairline px-3.5 py-2.5 text-xs text-muted">
                  Nenhum item separado. Todos os ingredientes desta receita entram na garrafa.
                </div>
              ) : (
                <ul
                  data-testid="prebatch-fresh-list"
                  className="rounded-xl border border-botanic/30 bg-botanic-soft/45 divide-y divide-botanic/15 overflow-hidden"
                >
                  {result.freshIngredients.map((item) => (
                    <li
                      key={item.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                    >
                      <span className="text-sm font-medium text-ink">{item.name}</span>
                      <span className="font-mono tabular-nums text-sm font-bold text-botanic shrink-0">
                        + {formatPreBatchQuantity(item.perDrinkQty, item.unit)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Finishing info */}
            {(form.method.trim() ||
              form.glass.trim() ||
              form.ice.trim() ||
              form.garnish.trim() ||
              result.totalDrinkVolumeMl > 0) && (
              <div className="rounded-xl bg-elevated border border-hairline px-3.5 py-2.5 text-xs text-muted space-y-1">
                {form.method.trim() && (
                  <p>
                    <strong className="text-ink">Preparo:</strong> {form.method.trim()}
                  </p>
                )}
                {form.glass.trim() && (
                  <p>
                    <strong className="text-ink">Copo:</strong> {form.glass.trim()}
                  </p>
                )}
                {form.ice.trim() && (
                  <p>
                    <strong className="text-ink">Gelo:</strong> {form.ice.trim()}
                  </p>
                )}
                {form.garnish.trim() && (
                  <p>
                    <strong className="text-ink">Guarnição:</strong> {form.garnish.trim()}
                  </p>
                )}
                {result.totalDrinkVolumeMl > 0 && (
                  <p className="font-mono">
                    Volume líquido total do drinque:{' '}
                    <strong className="text-ink">
                      {formatPtNumber(
                        result.totalDrinkVolumeMl,
                        result.totalDrinkVolumeMl % 1 === 0 ? 0 : 1
                      )}{' '}
                      ml
                    </strong>
                  </p>
                )}
              </div>
            )}

            {/* Action Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              {editingRecipeLabel ? (
                <>
                  <button
                    type="button"
                    onClick={onUpdateRecipe}
                    disabled={!canSave}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl bg-accent text-accent-ink hover:bg-accent-hover disabled:opacity-45 text-xs font-mono font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    {justSaved ? (
                      <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <BookmarkCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                    )}
                    {justSaved ? 'Atualizado!' : 'Atualizar receita'}
                  </button>
                  <button
                    type="button"
                    onClick={onSaveRecipeAsCopy}
                    disabled={!canSave}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl border border-hairline bg-elevated text-ink hover:border-strong disabled:opacity-45 text-xs font-mono font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <CopyPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                    Salvar cópia
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={onSaveRecipe}
                  disabled={!canSave}
                  className="sm:col-span-2 min-h-[44px] px-4 py-2.5 rounded-xl bg-accent text-accent-ink hover:bg-accent-hover disabled:opacity-45 text-xs font-mono font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {justSaved ? (
                    <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <BookmarkCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                  {justSaved ? 'Pré-Batch salvo!' : 'Salvar Pré-Batch'}
                </button>
              )}

              <button
                type="button"
                onClick={handleCopySheet}
                disabled={!result.hasValidBatch}
                className="min-h-[44px] px-3 py-2.5 rounded-xl border border-hairline bg-elevated text-ink hover:border-strong disabled:opacity-45 text-xs font-mono font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                {copiedKey === 'sheet' ? (
                  <Check className="w-4 h-4 text-botanic shrink-0" aria-hidden="true" />
                ) : (
                  <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                {copiedKey === 'sheet' ? 'Copiado!' : 'Copiar ficha'}
              </button>

              <button
                type="button"
                onClick={() => onSendToCmv(form)}
                disabled={form.ingredients.length === 0}
                className="min-h-[44px] px-3 py-2.5 rounded-xl border border-accent/35 bg-accent-soft text-accent hover:bg-accent hover:text-accent-ink disabled:opacity-45 text-xs font-mono font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Coins className="w-4 h-4 shrink-0" aria-hidden="true" />
                Calcular CMV
              </button>
            </div>
          </div>
        </aside>
      </div>

      {/* Saved Pre-Batch Recipes */}
      <section className="rounded-2xl bg-card border border-hairline p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold uppercase tracking-[0.04em] text-ink">
              Pré-Batches Salvos ({recipes.length})
            </h2>
            <p className="text-xs text-muted">
              Suas receitas de balcão ficam salvas localmente e entram no backup JSON.
            </p>
          </div>

          {recipes.length > 0 && (
            <div className="relative w-full sm:w-64">
              <Search
                className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={savedSearch}
                onChange={(e) => setSavedSearch(e.target.value)}
                placeholder="Buscar pré-batch..."
                className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-lg bg-elevated border border-hairline text-base text-ink placeholder:text-muted/70 focus:outline-none focus:border-accent"
              />
            </div>
          )}
        </div>

        {recipes.length === 0 ? (
          <div className="rounded-xl bg-elevated/60 border border-dashed border-strong p-6 text-center text-xs text-muted">
            Nenhuma receita de pré-batch salva ainda. Monte sua primeira garrafa acima e clique em &quot;Salvar Pré-Batch&quot;.
          </div>
        ) : filteredSavedRecipes.length === 0 ? (
          <p className="text-xs text-muted py-4 text-center">
            Nenhuma receita encontrada para &quot;{savedSearch}&quot;.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {filteredSavedRecipes.map((rec) => {
              const recServings =
                Math.abs(rec.summary.servingsCount - Math.round(rec.summary.servingsCount)) < 0.05
                  ? formatPtNumber(rec.summary.servingsCount, 0)
                  : formatPtNumber(rec.summary.servingsCount, 1);
              return (
                <div
                  key={rec.id}
                  className="rounded-xl bg-elevated border border-hairline p-3.5 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-ink leading-snug">
                        {rec.form.name.trim() || 'Coquetel sem nome'}
                      </h3>
                      <span className="font-mono text-xs font-bold text-accent whitespace-nowrap shrink-0">
                        {formatPtNumber(rec.summary.preBatchPourPerDrinkMl, 0)} ml/dr.
                      </span>
                    </div>
                    <p className="text-xs font-mono text-muted">
                      Garrafa {formatPtNumber(rec.summary.totalPreBatchVolumeMl, 0)} ml ·{' '}
                      {recServings} drinques
                      {rec.summary.freshCount > 0
                        ? ` · +${rec.summary.freshCount} na hora`
                        : ' · 100% na garrafa'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-hairline">
                    <button
                      type="button"
                      onClick={() => onEditRecipe(rec)}
                      className="min-h-[44px] px-2.5 py-1.5 rounded-lg bg-card border border-hairline text-xs font-mono text-ink hover:border-accent flex items-center gap-1 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      Abrir
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateRecipe(rec)}
                      className="min-h-[44px] px-2.5 py-1.5 rounded-lg bg-card border border-hairline text-xs font-mono text-muted hover:text-ink flex items-center gap-1 cursor-pointer"
                    >
                      <CopyPlus className="w-3.5 h-3.5" aria-hidden="true" />
                      Duplicar
                    </button>
                    <button
                      type="button"
                      onClick={() => onSendToCmv(rec.form)}
                      className="min-h-[44px] px-2.5 py-1.5 rounded-lg bg-accent-soft border border-accent/25 text-xs font-mono font-semibold text-accent hover:bg-accent hover:text-accent-ink flex items-center gap-1 cursor-pointer"
                    >
                      <Coins className="w-3.5 h-3.5" aria-hidden="true" />
                      CMV
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteRecipe(rec.id)}
                      aria-label={`Excluir ${rec.form.name || 'receita'}`}
                      className="min-h-[44px] min-w-[44px] ml-auto rounded-lg bg-card border border-hairline text-muted hover:text-danger hover:border-danger/40 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Library & Saved Batches Picker Modal */}
      {pickerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setPickerOpen(false)}
        >
          <div
            ref={pickerDialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="Escolher ingrediente da Biblioteca ou Lotes"
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg max-h-[85dvh] rounded-t-2xl sm:rounded-2xl bg-card border border-hairline shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-hairline flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-ink">
                Adicionar da Biblioteca ou Lotes
              </h3>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                aria-label="Fechar seletor"
                className="min-h-[44px] min-w-[44px] -mr-2 rounded-lg flex items-center justify-center text-muted hover:text-ink cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 border-b border-hairline space-y-2.5">
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-elevated border border-hairline">
                <button
                  type="button"
                  onClick={() => setPickerTab('bases')}
                  className={`min-h-[44px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    pickerTab === 'bases'
                      ? 'bg-card text-ink shadow-xs'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  Bases ({bases.length})
                </button>
                <button
                  type="button"
                  onClick={() => setPickerTab('lotes')}
                  className={`min-h-[44px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    pickerTab === 'lotes'
                      ? 'bg-card text-ink shadow-xs'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                  Lotes Salvos ({savedBatches.length})
                </button>
              </div>

              <div className="relative">
                <Search
                  className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={pickerQuery}
                  onChange={(e) => setPickerQuery(e.target.value)}
                  placeholder="Filtrar por nome..."
                  className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-lg bg-elevated border border-hairline text-base text-ink placeholder:text-muted/70 focus:outline-none focus:border-accent"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {pickerTab === 'bases' ? (
                filteredBases.length === 0 ? (
                  <p className="text-xs text-muted text-center py-6">
                    Nenhuma base encontrada.
                  </p>
                ) : (
                  filteredBases.map((base) => (
                    <button
                      key={base.id}
                      type="button"
                      onClick={() => addFromBase(base)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-elevated hover:bg-accent-soft/50 border border-hairline hover:border-accent/40 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <span className="block text-sm font-medium text-ink truncate">
                          {base.name}
                        </span>
                        <span className="block text-[11px] font-mono text-muted">
                          {formatPtNumber(base.defaultAbv, 1)}% vol.
                          {base.category === 'agua_suco'
                            ? ' · sugere adicionar na hora'
                            : ' · sugere na garrafa'}
                        </span>
                      </div>
                      <Plus className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
                    </button>
                  ))
                )
              ) : filteredBatches.length === 0 ? (
                <p className="text-xs text-muted text-center py-6">
                  Nenhum lote de infusão salvo encontrado.
                </p>
              ) : (
                filteredBatches.map((batch) => {
                  const title =
                    (batch.form.recipeName ?? '').trim() ||
                    (batch.form.batchCode.trim()
                      ? `Lote ${batch.form.batchCode.trim()}`
                      : 'Infusão sem nome');
                  return (
                    <button
                      key={batch.id}
                      type="button"
                      onClick={() => addFromSavedBatch(batch)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-elevated hover:bg-accent-soft/50 border border-hairline hover:border-accent/40 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <span className="block text-sm font-medium text-ink truncate">
                          {title}
                        </span>
                        <span className="block text-[11px] font-mono text-muted truncate">
                          ~{formatPtNumber(batch.summary.estimatedAbv, 1)}% vol. ·{' '}
                          {batch.summary.fruitsLabel}
                        </span>
                      </div>
                      <Plus className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
