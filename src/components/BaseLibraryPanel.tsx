import React, { useMemo, useState } from 'react';
import { Pencil, RotateCcw, Search, Trash2, X } from 'lucide-react';
import { BASE_CATEGORY_LABELS, DEFAULT_BASES } from '../data/defaultBases';
import type { BaseLiquidCategory, BaseLiquidItem } from '../types/infusion';
import { formatBrl } from '../utils/cmvMath';
import { formatPtNumber, normalizeSearchText } from '../utils/infusionMath';
import { ConfirmDialog } from './ConfirmDialog';

interface BaseLibraryPanelProps {
  bases: BaseLiquidItem[];
  onEdit: (item: BaseLiquidItem) => void;
  onDelete: (id: string) => void;
  onRestoreDefaults: () => void;
}

type FilterBaseCategory = 'all' | BaseLiquidCategory;
type BaseSortMode = 'default' | 'name_asc' | 'abv_desc';

export const BaseLibraryPanel: React.FC<BaseLibraryPanelProps> = ({
  bases,
  onEdit,
  onDelete,
  onRestoreDefaults,
}) => {
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState<FilterBaseCategory>('all');
  const [sortMode, setSortMode] = useState<BaseSortMode>('default');
  const [restoreOpen, setRestoreOpen] = useState(false);

  const filteredItems = useMemo(() => {
    const q = normalizeSearchText(search);
    const list = bases.filter((item) => {
      if (filterCat !== 'all' && item.category !== filterCat) return false;
      if (!q) return true;
      const hay = normalizeSearchText(
        `${item.name} ${BASE_CATEGORY_LABELS[item.category]} ${item.notes ?? ''}`
      );
      return hay.includes(q);
    });
    if (sortMode === 'name_asc') {
      return [...list].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    }
    if (sortMode === 'abv_desc') {
      return [...list].sort(
        (a, b) => b.defaultAbv - a.defaultAbv || a.name.localeCompare(b.name, 'pt-BR')
      );
    }
    return list;
  }, [bases, search, filterCat, sortMode]);

  return (
    <section
      aria-label="Catálogo de Bases e Líquidos"
      className="lagarto-card overflow-hidden"
    >
      {/* Search, Sort & Category Filter Header */}
      <div className="p-4 sm:p-6 border-b border-hairline space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="relative md:col-span-8">
            <label htmlFor="base-library-search" className="sr-only">
              Buscar na biblioteca de bases
            </label>
            <Search
              className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="base-library-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar base ou categoria..."
              className="w-full min-h-[44px] pl-9 pr-10 py-2 rounded-lg bg-elevated border border-hairline text-base text-ink placeholder:text-muted/65 focus:outline-none focus:border-accent"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Limpar busca de bases"
                className="absolute right-0 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center text-muted hover:text-ink cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="md:col-span-4">
            <label htmlFor="base-library-sort" className="sr-only">
              Ordenar bases e líquidos
            </label>
            <select
              id="base-library-sort"
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as BaseSortMode)}
              className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline text-base text-ink focus:outline-none focus:border-accent cursor-pointer"
            >
              <option value="default">Ordenar: Padrão</option>
              <option value="name_asc">Ordenar: Nome (A a Z)</option>
              <option value="abv_desc">Ordenar: Maior teor (% vol.)</option>
            </select>
          </div>
        </div>

        <div
          role="group"
          aria-label="Filtrar bases por categoria"
          className="flex flex-wrap gap-2"
        >
          {(
            [
              ['all', 'Todos'],
              ['destilado', BASE_CATEGORY_LABELS.destilado],
              ['xarope', BASE_CATEGORY_LABELS.xarope],
              ['agua_suco', BASE_CATEGORY_LABELS.agua_suco],
            ] as [FilterBaseCategory, string][]
          ).map(([catKey, label]) => (
            <button
              key={catKey}
              type="button"
              onClick={() => setFilterCat(catKey)}
              aria-pressed={filterCat === catKey}
              className={`min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-mono border transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                filterCat === catKey
                  ? 'bg-accent-soft text-accent border-accent font-bold'
                  : 'bg-elevated text-muted border-hairline hover:border-strong hover:text-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Responsive Grid */}
      {filteredItems.length === 0 ? (
        <div className="px-6 py-12 text-center space-y-3">
          <p className="text-sm text-muted">
            Nenhuma base ou líquido encontrado com esses critérios.
          </p>
          {(search || filterCat !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setFilterCat('all');
              }}
              className="min-h-[44px] px-4 py-2 rounded-lg border border-hairline bg-subtle text-xs font-mono text-ink hover:border-strong transition-colors cursor-pointer"
            >
              Limpar busca
            </button>
          )}
        </div>
      ) : (
        <ul className="grid grid-cols-1 lg:grid-cols-2 bg-hairline gap-px">
          {filteredItems.map((item) => {
            const abvFmt = formatPtNumber(item.defaultAbv, item.defaultAbv % 1 === 0 ? 0 : 1);
            const sugarFmt =
              item.defaultSugarGPerMl > 0
                ? `${formatPtNumber(item.defaultSugarGPerMl, 2)} g/ml`
                : '0 g/ml';
            const perLiter =
              item.purchasePriceBrl !== undefined &&
              item.purchasePackageSize !== undefined &&
              item.purchasePackageSize > 0
                ? (item.purchasePriceBrl / item.purchasePackageSize) * 1000
                : null;

            return (
              <li
                key={item.id}
                className="bg-card px-4 sm:px-5 py-3.5 hover:bg-subtle/35 transition-colors space-y-2.5 sm:space-y-0 flex flex-col justify-between"
              >
                <div className="flex items-start sm:items-center justify-between gap-3 sm:gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-sm font-semibold text-ink break-words">
                        {item.name}
                      </span>
                      <span className="text-xs text-muted">
                        {BASE_CATEGORY_LABELS[item.category]}
                      </span>
                      {!item.isFactory && (
                        <span className="font-mono text-[10px] uppercase tracking-[0.04em] px-2 py-0.5 rounded-full bg-subtle text-ink">
                          Personalizada
                        </span>
                      )}
                      {perLiter !== null && (
                        <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full bg-accent-soft text-accent tabular-nums">
                          {formatBrl(perLiter)}/L
                        </span>
                      )}
                    </div>
                    {item.notes && (
                      <p className="mt-0.5 text-xs text-muted leading-relaxed break-words">
                        {item.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    <div className="hidden sm:block text-right pr-2 font-mono tabular-nums">
                      <span className="block text-sm font-bold text-accent">{abvFmt}%</span>
                      <span className="block text-[11px] text-muted">{sugarFmt}</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onEdit(item)}
                      aria-label={`Editar base ${item.name}`}
                      className="min-h-[44px] min-w-[44px] rounded-lg flex items-center justify-center border border-hairline bg-elevated text-muted hover:border-accent hover:text-accent transition-colors cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onDelete(item.id)}
                      aria-label={`Excluir base ${item.name}`}
                      className="min-h-[44px] min-w-[44px] rounded-lg flex items-center justify-center border border-hairline bg-elevated text-muted hover:border-danger hover:text-danger transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="sm:hidden pt-2 border-t border-dashed border-hairline font-mono text-xs tabular-nums text-muted">
                  <span className="font-bold text-accent">{abvFmt}% vol.</span> · {sugarFmt}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Quiet Footer */}
      <div className="px-4 sm:px-6 py-3.5 border-t border-hairline bg-subtle/40 flex flex-wrap items-center justify-between gap-3">
        <span className="font-mono text-xs text-muted tabular-nums">
          {filteredItems.length} de {bases.length} bases e líquidos
        </span>
        <button
          type="button"
          onClick={() => setRestoreOpen(true)}
          className="min-h-[44px] px-3 py-1.5 rounded-lg border border-hairline bg-elevated text-xs font-mono text-muted hover:border-strong hover:text-ink flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          Restaurar padrões de fábrica
        </button>
      </div>

      <ConfirmDialog
        open={restoreOpen}
        title="Restaurar bases de fábrica"
        description={`Esta ação restaura as ${DEFAULT_BASES.length} bases e líquidos originais do LAGARTO, substituindo alterações feitas na lista de bases.`}
        confirmLabel="Restaurar padrões"
        onConfirm={() => {
          onRestoreDefaults();
          setRestoreOpen(false);
        }}
        onCancel={() => setRestoreOpen(false)}
      />
    </section>
  );
};
