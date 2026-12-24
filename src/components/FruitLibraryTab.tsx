import React, { useMemo, useState } from 'react';
import { Pencil, Plus, RotateCcw, Search, Trash2, X } from 'lucide-react';
import { CATEGORY_LABELS } from '../data/defaultBotanicals';
import type {
  BaseLiquidItem,
  BotanicalCategory,
  BotanicalItem,
  LibrarySubTab,
} from '../types/infusion';
import { formatBrl } from '../utils/cmvMath';
import { formatPtNumber, normalizeSearchText } from '../utils/infusionMath';
import { BaseLibraryPanel } from './BaseLibraryPanel';
import { ConfirmDialog } from './ConfirmDialog';
import { QuickBaseModal } from './QuickBaseModal';
import { QuickBotanicalModal } from './QuickBotanicalModal';

interface FruitLibraryTabProps {
  library: BotanicalItem[];
  bases: BaseLiquidItem[];
  onAdd: (item: BotanicalItem) => void;
  onUpdate: (item: BotanicalItem) => void;
  onDelete: (id: string) => void;
  onRestoreDefaults: () => void;
  onAddBase: (item: BaseLiquidItem) => void;
  onUpdateBase: (item: BaseLiquidItem) => void;
  onDeleteBase: (id: string) => void;
  onRestoreDefaultBases: () => void;
}

type FilterCategory = 'all' | BotanicalCategory;
type FruitSortMode = 'default' | 'name_asc' | 'moisture_desc';

export const FruitLibraryTab: React.FC<FruitLibraryTabProps> = ({
  library,
  bases,
  onAdd,
  onUpdate,
  onDelete,
  onRestoreDefaults,
  onAddBase,
  onUpdateBase,
  onDeleteBase,
  onRestoreDefaultBases,
}) => {
  const [subTab, setSubTab] = useState<LibrarySubTab>('frutas');
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState<FilterCategory>('all');
  const [sortMode, setSortMode] = useState<FruitSortMode>('default');

  const [fruitModalOpen, setFruitModalOpen] = useState(false);
  const [editingFruit, setEditingFruit] = useState<BotanicalItem | null>(null);

  const [baseModalOpen, setBaseModalOpen] = useState(false);
  const [editingBase, setEditingBase] = useState<BaseLiquidItem | null>(null);

  const [restoreOpen, setRestoreOpen] = useState(false);

  const filteredItems = useMemo(() => {
    const q = normalizeSearchText(search);
    const list = library.filter((item) => {
      if (filterCat !== 'all' && item.category !== filterCat) return false;
      if (!q) return true;
      const hay = normalizeSearchText(
        `${item.name} ${CATEGORY_LABELS[item.category]} ${item.notes ?? ''}`
      );
      return hay.includes(q);
    });
    if (sortMode === 'name_asc') {
      return [...list].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    }
    if (sortMode === 'moisture_desc') {
      return [...list].sort(
        (a, b) => b.defaultMoisture - a.defaultMoisture || a.name.localeCompare(b.name, 'pt-BR')
      );
    }
    return list;
  }, [library, search, filterCat, sortMode]);

  const handleOpenNewFruit = () => {
    setEditingFruit(null);
    setFruitModalOpen(true);
  };

  const handleOpenEditFruit = (item: BotanicalItem) => {
    setEditingFruit(item);
    setFruitModalOpen(true);
  };

  const handleSaveFruit = (saved: BotanicalItem) => {
    if (editingFruit) {
      onUpdate(saved);
    } else {
      onAdd(saved);
    }
  };

  const handleOpenNewBase = () => {
    setEditingBase(null);
    setBaseModalOpen(true);
  };

  const handleOpenEditBase = (item: BaseLiquidItem) => {
    setEditingBase(item);
    setBaseModalOpen(true);
  };

  const handleSaveBase = (saved: BaseLiquidItem) => {
    if (editingBase) {
      onUpdateBase(saved);
    } else {
      onAddBase(saved);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-5 overflow-x-hidden">
      {/* Top Bar: Segmented Switcher + Primary CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div
          role="tablist"
          aria-label="Subabas da Biblioteca"
          className="grid grid-cols-2 w-full sm:w-auto sm:inline-grid bg-subtle p-1 rounded-xl border border-hairline"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'frutas'}
            onClick={() => setSubTab('frutas')}
            className={`min-h-[44px] px-2 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-mono text-center whitespace-nowrap transition-colors duration-150 cursor-pointer ${
              subTab === 'frutas'
                ? 'bg-elevated text-ink font-bold shadow-xs'
                : 'text-muted hover:text-ink'
            }`}
          >
            <span className="sm:hidden">Frutas ({library.length})</span>
            <span className="hidden sm:inline">Frutas e Botânicos ({library.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'bases'}
            onClick={() => setSubTab('bases')}
            className={`min-h-[44px] px-2 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-mono text-center whitespace-nowrap transition-colors duration-150 cursor-pointer ${
              subTab === 'bases'
                ? 'bg-elevated text-ink font-bold shadow-xs'
                : 'text-muted hover:text-ink'
            }`}
          >
            <span className="sm:hidden">Bases ({bases.length})</span>
            <span className="hidden sm:inline">Bases e Líquidos ({bases.length})</span>
          </button>
        </div>

        {subTab === 'frutas' ? (
          <button
            type="button"
            onClick={handleOpenNewFruit}
            className="w-full sm:w-auto min-h-[46px] px-4 py-2.5 rounded-xl bg-accent text-accent-ink text-sm font-semibold flex items-center justify-center gap-2 hover:bg-accent-hover transition-colors duration-150 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
            Nova fruta
          </button>
        ) : (
          <button
            type="button"
            onClick={handleOpenNewBase}
            className="w-full sm:w-auto min-h-[46px] px-4 py-2.5 rounded-xl bg-accent text-accent-ink text-sm font-semibold flex items-center justify-center gap-2 hover:bg-accent-hover transition-colors duration-150 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
            Nova base
          </button>
        )}
      </div>

      {subTab === 'bases' ? (
        <BaseLibraryPanel
          bases={bases}
          onEdit={handleOpenEditBase}
          onDelete={onDeleteBase}
          onRestoreDefaults={onRestoreDefaultBases}
        />
      ) : (
        <section
          aria-label="Catálogo de Frutas e Botânicos"
          className="lagarto-card overflow-hidden"
        >
          {/* Search, Sort & Category Filter Header */}
          <div className="p-4 sm:p-6 border-b border-hairline space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="relative md:col-span-8">
                <label htmlFor="library-search" className="sr-only">
                  Buscar na biblioteca de frutas
                </label>
                <Search
                  className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="library-search"
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar fruta ou categoria..."
                  className="w-full min-h-[44px] pl-9 pr-10 py-2 rounded-lg bg-elevated border border-hairline text-base text-ink placeholder:text-muted/65 focus:outline-none focus:border-accent"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="Limpar busca de frutas"
                    className="absolute right-0 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center text-muted hover:text-ink cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="md:col-span-4">
                <label htmlFor="library-sort" className="sr-only">
                  Ordenar frutas e botânicos
                </label>
                <select
                  id="library-sort"
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as FruitSortMode)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline text-base text-ink focus:outline-none focus:border-accent cursor-pointer"
                >
                  <option value="default">Ordenar: Padrão</option>
                  <option value="name_asc">Ordenar: Nome (A a Z)</option>
                  <option value="moisture_desc">Ordenar: Maior umidade</option>
                </select>
              </div>
            </div>

            <div
              role="group"
              aria-label="Filtrar frutas por categoria"
              className="flex flex-wrap gap-2"
            >
              {(
                [
                  ['all', 'Todos'],
                  ['fruta_fresca', CATEGORY_LABELS.fruta_fresca],
                  ['raiz_fresco', CATEGORY_LABELS.raiz_fresco],
                  ['seco_especiaria', CATEGORY_LABELS.seco_especiaria],
                ] as [FilterCategory, string][]
              ).map(([catKey, label]) => (
                <button
                  key={catKey}
                  type="button"
                  onClick={() => setFilterCat(catKey)}
                  aria-pressed={filterCat === catKey}
                  className={`min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-mono border transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                    filterCat === catKey
                      ? 'bg-botanic-soft text-botanic border-botanic font-bold'
                      : 'bg-elevated text-muted border-hairline hover:border-strong hover:text-ink'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Responsive Catalog Grid */}
          {filteredItems.length === 0 ? (
            <div className="px-6 py-12 text-center space-y-3">
              <p className="text-sm text-muted">
                Nenhuma fruta ou botânico encontrado com esses critérios.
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
                const moistureFmt = formatPtNumber(
                  item.defaultMoisture,
                  item.defaultMoisture % 1 === 0 ? 0 : 1
                );
                const pulpVal = item.defaultUsablePulp ?? 100;
                const pulpFmt = formatPtNumber(pulpVal, pulpVal % 1 === 0 ? 0 : 1);
                const perKg =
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
                            {CATEGORY_LABELS[item.category]}
                          </span>
                          {!item.isFactory && (
                            <span className="font-mono text-[10px] uppercase tracking-[0.04em] px-2 py-0.5 rounded-full bg-subtle text-ink">
                              Personalizada
                            </span>
                          )}
                          {perKg !== null && (
                            <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full bg-botanic-soft text-botanic tabular-nums">
                              {formatBrl(perKg)}/kg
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
                          <span className="block text-sm font-bold text-botanic">
                            {moistureFmt}%
                          </span>
                          <span className="block text-[11px] text-muted">
                            umid. · {pulpFmt}% polpa
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleOpenEditFruit(item)}
                          aria-label={`Editar ${item.name}`}
                          className="min-h-[44px] min-w-[44px] rounded-lg flex items-center justify-center border border-hairline bg-elevated text-muted hover:border-accent hover:text-accent transition-colors cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => onDelete(item.id)}
                          aria-label={`Excluir ${item.name}`}
                          className="min-h-[44px] min-w-[44px] rounded-lg flex items-center justify-center border border-hairline bg-elevated text-muted hover:border-danger hover:text-danger transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="sm:hidden pt-2 border-t border-dashed border-hairline font-mono text-xs tabular-nums text-muted">
                      <span className="font-bold text-botanic">{moistureFmt}%</span> umid. ·{' '}
                      <span className="font-bold text-ink">{pulpFmt}%</span> polpa
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {/* Quiet Footer */}
          <div className="px-4 sm:px-6 py-3.5 border-t border-hairline bg-subtle/40 flex flex-wrap items-center justify-between gap-3">
            <span className="font-mono text-xs text-muted tabular-nums">
              {filteredItems.length} de {library.length} frutas e botânicos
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
        </section>
      )}

      {/* On-Demand Fruit Create/Edit Modal */}
      <QuickBotanicalModal
        open={fruitModalOpen}
        onClose={() => setFruitModalOpen(false)}
        onSave={handleSaveFruit}
        initialItem={editingFruit}
        submitLabel={editingFruit ? 'Salvar alterações' : 'Adicionar fruta'}
        subtitle={
          editingFruit
            ? 'Altera os valores padrão deste ingrediente na Biblioteca.'
            : 'Cadastra uma nova fruta ou botânico na Biblioteca local.'
        }
      />

      {/* On-Demand Base Create/Edit Modal */}
      <QuickBaseModal
        open={baseModalOpen}
        onClose={() => setBaseModalOpen(false)}
        onSave={handleSaveBase}
        initialItem={editingBase}
        submitLabel={editingBase ? 'Salvar alterações' : 'Adicionar base'}
        subtitle={
          editingBase
            ? 'Altera os valores padrão desta base na Biblioteca.'
            : 'Cadastra um novo destilado, xarope ou líquido na Biblioteca local.'
        }
      />

      <ConfirmDialog
        open={restoreOpen}
        title="Restaurar frutas de fábrica"
        description="Esta ação restaura os 15 ingredientes originais da biblioteca de frutas LAGARTO, substituindo alterações feitas na lista."
        confirmLabel="Restaurar padrões"
        onConfirm={() => {
          onRestoreDefaults();
          setRestoreOpen(false);
        }}
        onCancel={() => setRestoreOpen(false)}
      />
    </div>
  );
};
