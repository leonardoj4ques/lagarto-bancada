import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import { BASE_CATEGORY_LABELS } from '../data/defaultBases';
import { CATEGORY_LABELS } from '../data/defaultBotanicals';
import { useDialogA11y } from '../hooks/useDialogA11y';
import type {
  BaseLiquidCategory,
  BaseLiquidItem,
  BotanicalCategory,
  BotanicalItem,
} from '../types/infusion';
import { formatBrl } from '../utils/cmvMath';
import { formatPtNumber, normalizeSearchText } from '../utils/infusionMath';

type IngredientPickerSheetProps =
  | {
      open: boolean;
      kind: 'base';
      items: BaseLiquidItem[];
      onSelect: (item: BaseLiquidItem) => void;
      onRequestCreate: (initialName: string) => void;
      onClose: () => void;
    }
  | {
      open: boolean;
      kind: 'fruit';
      items: BotanicalItem[];
      onSelect: (item: BotanicalItem) => void;
      onRequestCreate: (initialName: string) => void;
      onClose: () => void;
    };

export const IngredientPickerSheet: React.FC<IngredientPickerSheetProps> = (props) => {
  const { open, kind, onRequestCreate, onClose } = props;
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const searchRef = useRef<HTMLInputElement | null>(null);
  const dialogRef = useDialogA11y(open, onClose, { autoFocusContainer: false });

  useEffect(() => {
    if (!open) {
      setQuery('');
      setCategoryFilter('all');
      return;
    }
    setCategoryFilter('all');
    const timer = window.setTimeout(() => {
      searchRef.current?.focus();
    }, 50);

    return () => {
      window.clearTimeout(timer);
    };
  }, [open, kind]);

  const filteredBases = useMemo(() => {
    if (props.kind !== 'base') return [];
    const q = normalizeSearchText(query);
    return props.items.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (!q) return true;
      const hay = normalizeSearchText(
        `${item.name} ${BASE_CATEGORY_LABELS[item.category]} ${item.notes ?? ''}`
      );
      return hay.includes(q);
    });
  }, [props, query, categoryFilter]);

  const filteredFruits = useMemo(() => {
    if (props.kind !== 'fruit') return [];
    const q = normalizeSearchText(query);
    return props.items.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (!q) return true;
      const hay = normalizeSearchText(
        `${item.name} ${CATEGORY_LABELS[item.category]} ${item.notes ?? ''}`
      );
      return hay.includes(q);
    });
  }, [props, query, categoryFilter]);

  if (!open) return null;

  const isBase = kind === 'base';
  const title = isBase ? 'Adicionar Base ou Líquido' : 'Adicionar Fruta ou Botânico';
  const searchPlaceholder = isBase
    ? 'Buscar cachaça, xarope, água...'
    : 'Buscar butiá, pitanga, gengibre, canela...';
  const createLabel = isBase ? '+ Nova base' : '+ Nova fruta';

  const categoryOptions: [string, string][] = isBase
    ? [
        ['all', 'Todos'],
        ['destilado' as BaseLiquidCategory, BASE_CATEGORY_LABELS.destilado],
        ['xarope' as BaseLiquidCategory, BASE_CATEGORY_LABELS.xarope],
        ['agua_suco' as BaseLiquidCategory, BASE_CATEGORY_LABELS.agua_suco],
      ]
    : [
        ['all', 'Todos'],
        ['fruta_fresca' as BotanicalCategory, CATEGORY_LABELS.fruta_fresca],
        ['raiz_fresco' as BotanicalCategory, CATEGORY_LABELS.raiz_fresco],
        ['seco_especiaria' as BotanicalCategory, CATEGORY_LABELS.seco_especiaria],
      ];

  const resultCount = isBase ? filteredBases.length : filteredFruits.length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ingredient-picker-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[1px] p-0 sm:p-4 animate-fade-in"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="w-full sm:max-w-lg bg-card border-t sm:border border-hairline rounded-t-2xl sm:rounded-2xl max-h-[86dvh] flex flex-col shadow-2xl animate-sheet-up focus:outline-none"
      >
        {/* Mobile grab indicator */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0" aria-hidden="true">
          <div className="w-10 h-1 rounded-full bg-strong/50" />
        </div>

        {/* Header */}
        <div className="px-4 sm:px-6 pt-3 pb-3 border-b border-hairline shrink-0 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2
              id="ingredient-picker-title"
              className="font-display text-2xl font-bold uppercase tracking-[0.04em] text-ink leading-none"
            >
              {title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar seletor de ingrediente"
              className="min-h-[44px] min-w-[44px] -mr-2 rounded-lg flex items-center justify-center text-muted hover:text-ink hover:bg-subtle/60 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Search Bar + Inline Create Trigger */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <label htmlFor="picker-search-input" className="sr-only">
                {searchPlaceholder}
              </label>
              <Search
                className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                ref={searchRef}
                id="picker-search-input"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full min-h-[44px] pl-9 pr-9 py-2 rounded-lg bg-elevated border border-hairline text-base text-ink placeholder:text-muted/65 focus:outline-none focus:border-accent"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Limpar busca"
                  className="absolute right-0 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center text-muted hover:text-ink cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => onRequestCreate(query.trim())}
              className="min-h-[44px] px-3 py-2 rounded-lg border border-accent/40 bg-accent-soft text-accent text-xs font-mono font-bold hover:bg-accent hover:text-accent-ink transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {createLabel}
            </button>
          </div>

          {/* Quick Category Filter Chips */}
          <div
            role="group"
            aria-label="Filtrar ingredientes por categoria"
            className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
          >
            {categoryOptions.map(([key, label]) => {
              const active = categoryFilter === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setCategoryFilter(key)}
                  aria-pressed={active}
                  className={`min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-mono border transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-accent-soft text-accent border-accent font-bold'
                      : 'bg-elevated text-muted border-hairline hover:border-strong hover:text-ink'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable List */}
        <div className="overflow-y-auto flex-1 pb-safe-sheet">
          {resultCount === 0 ? (
            <div className="px-6 py-10 text-center space-y-4">
              <p className="text-sm text-muted">
                {query.trim()
                  ? `Nenhum item encontrado para "${query.trim()}".`
                  : 'Nenhum item cadastrado nesta categoria.'}
              </p>
              <button
                type="button"
                onClick={() => onRequestCreate(query.trim())}
                className="min-h-[44px] px-4 py-2 rounded-lg border border-accent/40 bg-accent-soft text-accent text-xs font-mono font-bold inline-flex items-center gap-1.5 hover:bg-accent hover:text-accent-ink transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Cadastrar &ldquo;{query.trim() || (isBase ? 'nova base' : 'nova fruta')}&rdquo;
              </button>
            </div>
          ) : props.kind === 'base' ? (
            <ul className="divide-y divide-hairline/70">
              {filteredBases.map((item) => {
                const perLiter =
                  item.purchasePriceBrl !== undefined &&
                  item.purchasePackageSize !== undefined &&
                  item.purchasePackageSize > 0
                    ? (item.purchasePriceBrl / item.purchasePackageSize) * 1000
                    : null;

                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => props.onSelect(item)}
                      className="w-full min-h-[56px] px-4 sm:px-6 py-3 flex items-center justify-between gap-4 text-left hover:bg-subtle/60 active:bg-subtle transition-colors duration-150 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <span className="block text-sm font-semibold text-ink truncate">
                          {item.name}
                        </span>
                        <span className="block text-xs text-muted mt-0.5 truncate">
                          {BASE_CATEGORY_LABELS[item.category]}
                          {perLiter !== null ? ` · ${formatBrl(perLiter)}/L` : ''}
                          {item.notes ? ` · ${item.notes}` : ''}
                        </span>
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <span className="block text-sm font-bold text-accent">
                          {formatPtNumber(item.defaultAbv, item.defaultAbv % 1 === 0 ? 0 : 1)}%
                        </span>
                        {item.defaultSugarGPerMl > 0 && (
                          <span className="block text-[11px] text-muted">
                            {formatPtNumber(item.defaultSugarGPerMl, 2)} g/ml
                          </span>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <ul className="divide-y divide-hairline/70">
              {filteredFruits.map((item) => {
                const perKg =
                  item.purchasePriceBrl !== undefined &&
                  item.purchasePackageSize !== undefined &&
                  item.purchasePackageSize > 0
                    ? (item.purchasePriceBrl / item.purchasePackageSize) * 1000
                    : null;

                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => props.onSelect(item)}
                      className="w-full min-h-[56px] px-4 sm:px-6 py-3 flex items-center justify-between gap-4 text-left hover:bg-subtle/60 active:bg-subtle transition-colors duration-150 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <span className="block text-sm font-semibold text-ink truncate">
                          {item.name}
                        </span>
                        <span className="block text-xs text-muted mt-0.5 truncate">
                          {CATEGORY_LABELS[item.category]}
                          {perKg !== null ? ` · ${formatBrl(perKg)}/kg` : ''}
                          {item.notes ? ` · ${item.notes}` : ''}
                        </span>
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <span className="block text-sm font-bold text-botanic">
                          {formatPtNumber(
                            item.defaultMoisture,
                            item.defaultMoisture % 1 === 0 ? 0 : 1
                          )}
                          %
                        </span>
                        <span className="block text-[11px] text-muted">
                          umid. · {item.defaultUsablePulp ?? 100}% polpa
                        </span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
