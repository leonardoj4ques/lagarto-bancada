import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  Clock,
  Coins,
  CopyPlus,
  Download,
  FileText,
  Pencil,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { BATCH_STATUS_LABELS } from '../data/defaultBases';
import type {
  BackupPayload,
  BaseLiquidItem,
  BatchFormState,
  BatchStatus,
  BenchPreferences,
  BotanicalItem,
  CalculationResult,
  SavedBatch,
  SavedCmvSheet,
  SavedPreBatchRecipe,
} from '../types/infusion';
import {
  type BatchSortMode,
  getMacerationCountdown,
  getMacerationProgress,
  sortSavedBatches,
} from '../utils/batchTimeline';
import {
  calculateInfusion,
  formatPtDate,
  formatPtNumber,
  matchesSavedBatchSearch,
} from '../utils/infusionMath';
import { buildBackupPayload, parseFullBackupJson } from '../utils/storage';
import { CompleteSheetModal } from './CompleteSheetModal';
import { ConfirmDialog } from './ConfirmDialog';

interface SavedBatchesTabProps {
  batches: SavedBatch[];
  cmvSheets: SavedCmvSheet[];
  preBatchRecipes: SavedPreBatchRecipe[];
  library: BotanicalItem[];
  bases: BaseLiquidItem[];
  preferences: BenchPreferences;
  onEditBatch: (batch: SavedBatch) => void;
  onDuplicateBatch: (batch: SavedBatch) => void;
  onCalculateBatchCmv: (batch: SavedBatch) => void;
  onUpdateBatchStatus: (id: string, status: BatchStatus) => void;
  onDeleteBatch: (id: string) => void;
  onImportBackup: (payload: BackupPayload) => void;
  onPrintBatch: (payload: {
    form: BatchFormState;
    result: CalculationResult;
    statusLabel?: string;
  }) => void;
  onNotify: (message: string) => void;
  onGoToCalculator: () => void;
}

type StatusFilter = 'all' | BatchStatus;

export const SavedBatchesTab: React.FC<SavedBatchesTabProps> = ({
  batches,
  cmvSheets,
  preBatchRecipes,
  library,
  bases,
  preferences,
  onEditBatch,
  onDuplicateBatch,
  onCalculateBatchCmv,
  onUpdateBatchStatus,
  onDeleteBatch,
  onImportBackup,
  onPrintBatch,
  onNotify,
  onGoToCalculator,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortMode, setSortMode] = useState<BatchSortMode>('recent');
  const [inspectBatch, setInspectBatch] = useState<SavedBatch | null>(null);
  const [pendingBackup, setPendingBackup] = useState<BackupPayload | null>(null);
  const [backupNotice, setBackupNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const searchMatchedBatches = useMemo(
    () => batches.filter((b) => matchesSavedBatchSearch(b, searchQuery)),
    [batches, searchQuery]
  );

  const statusCounts = useMemo(() => {
    const counts: Record<BatchStatus, number> = {
      macerando: 0,
      filtrado: 0,
      envasado: 0,
    };
    searchMatchedBatches.forEach((b) => {
      counts[b.status] = (counts[b.status] ?? 0) + 1;
    });
    return counts;
  }, [searchMatchedBatches]);

  const readyToFilterCount = useMemo(() => {
    return batches.reduce((acc, b) => {
      const cd = getMacerationCountdown(b.predictedFilterDateIso, b.status);
      return cd && (cd.kind === 'today' || cd.kind === 'overdue') ? acc + 1 : acc;
    }, 0);
  }, [batches]);

  const filteredBatches = useMemo(() => {
    const list =
      statusFilter === 'all'
        ? searchMatchedBatches
        : searchMatchedBatches.filter((b) => b.status === statusFilter);
    return sortSavedBatches(list, sortMode);
  }, [searchMatchedBatches, statusFilter, sortMode]);

  const inspectedResult = useMemo(
    () => (inspectBatch ? calculateInfusion(inspectBatch.form) : null),
    [inspectBatch]
  );

  const handleExportBackup = () => {
    const payload = buildBackupPayload(
      library,
      bases,
      batches,
      preferences,
      cmvSheets,
      preBatchRecipes
    );
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lagarto-backup-${dateStamp}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setBackupNotice({
      type: 'success',
      text: `Backup exportado: ${batches.length} ${
        batches.length === 1 ? 'lote' : 'lotes'
      }, ${preBatchRecipes.length} ${
        preBatchRecipes.length === 1 ? 'pré-batch' : 'pré-batches'
      }, ${cmvSheets.length} ${
        cmvSheets.length === 1 ? 'ficha CMV' : 'fichas CMV'
      }, ${library.length} frutas e ${bases.length} bases.`,
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const parsed = parseFullBackupJson(content);
      if (parsed.ok === false) {
        setBackupNotice({ type: 'error', text: parsed.error });
        return;
      }
      setPendingBackup(parsed.data);
    };
    reader.onerror = () => {
      setBackupNotice({
        type: 'error',
        text: 'Erro ao ler o arquivo selecionado.',
      });
    };
    reader.readAsText(file);
  };

  const handleConfirmImportBackup = () => {
    if (!pendingBackup) return;
    const data = pendingBackup;
    setPendingBackup(null);
    onImportBackup(data);
    const cmvCount = data.cmvSheets?.length ?? 0;
    const pbCount = data.preBatchRecipes?.length ?? 0;
    setBackupNotice({
      type: 'success',
      text: `Backup restaurado: ${data.batches.length} ${
        data.batches.length === 1 ? 'lote' : 'lotes'
      }${pbCount > 0 ? `, ${pbCount} ${pbCount === 1 ? 'pré-batch' : 'pré-batches'}` : ''}${
        cmvCount > 0 ? `, ${cmvCount} ${cmvCount === 1 ? 'ficha CMV' : 'fichas CMV'}` : ''
      }, ${data.library.length} frutas e ${data.bases.length} bases.`,
    });
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {readyToFilterCount > 0 && (
        <div
          role="status"
          className="rounded-xl bg-accent-soft border border-accent/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <p className="text-xs sm:text-sm font-mono text-ink flex items-center gap-2">
            <Clock className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
            <span>
              <strong>
                {readyToFilterCount}{' '}
                {readyToFilterCount === 1 ? 'lote pronto' : 'lotes prontos'}
              </strong>{' '}
              para coar conforme a previsão de maceração.
            </span>
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setStatusFilter('macerando');
              setSortMode('filter_date');
            }}
            className="min-h-[44px] px-3.5 py-2 rounded-lg bg-accent text-accent-ink text-xs font-mono font-bold hover:bg-accent-hover transition-colors whitespace-nowrap cursor-pointer"
          >
            Ver próximos para coar
          </button>
        </div>
      )}

      <section
        aria-label="Histórico de lotes salvos"
        className="lagarto-card overflow-hidden"
      >
        {/* Integrated Search, Status Filters & Sort */}
        {batches.length > 0 && (
          <div className="p-4 sm:p-6 border-b border-hairline space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="relative md:col-span-8">
                <label htmlFor="saved-batches-search" className="sr-only">
                  Buscar lotes salvos
                </label>
                <Search
                  className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="saved-batches-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar por receita, lote, fruta ou base..."
                  className="w-full min-h-[44px] pl-9 pr-10 py-2 rounded-lg bg-elevated border border-hairline text-base text-ink placeholder:text-muted/65 focus:outline-none focus:border-accent"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Limpar busca de lotes"
                    className="absolute right-0 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center text-muted hover:text-ink cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="md:col-span-4">
                <label htmlFor="saved-batches-sort" className="sr-only">
                  Ordenar lotes
                </label>
                <select
                  id="saved-batches-sort"
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as BatchSortMode)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline text-base text-ink focus:outline-none focus:border-accent cursor-pointer"
                >
                  <option value="recent">Ordenar: Mais recentes</option>
                  <option value="filter_date">Ordenar: Próximos para coar</option>
                  <option value="abv_desc">Ordenar: Maior teor (% vol.)</option>
                </select>
              </div>
            </div>

            <div
              role="group"
              aria-label="Filtrar lotes por status"
              className="flex flex-wrap gap-2"
            >
              {(
                [
                  ['all', `Todos (${searchMatchedBatches.length})`],
                  ['macerando', `${BATCH_STATUS_LABELS.macerando} (${statusCounts.macerando})`],
                  ['filtrado', `${BATCH_STATUS_LABELS.filtrado} (${statusCounts.filtrado})`],
                  ['envasado', `${BATCH_STATUS_LABELS.envasado} (${statusCounts.envasado})`],
                ] as [StatusFilter, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  aria-pressed={statusFilter === key}
                  className={`min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-mono border transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                    statusFilter === key
                      ? 'bg-accent-soft text-accent border-accent font-bold'
                      : 'bg-elevated text-muted border-hairline hover:border-strong hover:text-ink'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Empty States & Responsive Multi-Device Batch Grid */}
        {batches.length === 0 ? (
          <div className="px-6 py-14 text-center space-y-3">
            <p className="text-base font-medium text-ink">
              Nenhum lote salvo ainda neste dispositivo.
            </p>
            <p className="text-sm text-muted max-w-md mx-auto">
              Formule sua infusão na bancada e salve para acompanhar o progresso de maceração, gerar
              fichas em PDF e calcular o CMV.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={onGoToCalculator}
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-accent text-accent-ink text-sm font-semibold hover:bg-accent-hover transition-colors cursor-pointer"
              >
                Ir para Infusões
              </button>
            </div>
          </div>
        ) : filteredBatches.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-3">
            <p className="text-sm text-muted">
              Nenhum lote encontrado para a busca e o status selecionados.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('all');
              }}
              className="min-h-[44px] px-4 py-2 rounded-lg border border-hairline bg-subtle text-xs font-mono text-ink hover:border-strong transition-colors cursor-pointer"
            >
              Limpar busca
            </button>
          </div>
        ) : (
          <ul className="grid grid-cols-1 lg:grid-cols-2 bg-hairline gap-px">
            {filteredBatches.map((batch) => {
              const recipeName = (batch.form.recipeName ?? '').trim();
              const batchCode = batch.form.batchCode.trim();
              const cardTitle = recipeName || (batchCode ? `Lote ${batchCode}` : 'Receita sem nome');
              const showCodeInMeta = Boolean(recipeName && batchCode);
              const accessibleBatchRef = recipeName || (batchCode ? `Lote ${batchCode}` : 'sem código');
              const countdown = getMacerationCountdown(batch.predictedFilterDateIso, batch.status);
              const progress = getMacerationProgress(
                batch.form.startDate,
                batch.predictedFilterDateIso,
                batch.status
              );

              const yieldText =
                batch.summary.recoveredVolumeMl !== null
                  ? batch.summary.fullBottles !== null
                    ? `${formatPtNumber(batch.summary.recoveredVolumeMl, 0)} ml reais · ${
                        batch.summary.fullBottles
                      } ${batch.summary.fullBottles === 1 ? 'pote' : 'potes'} + ${formatPtNumber(
                        batch.summary.remainderMl ?? 0,
                        0
                      )} ml`
                    : `${formatPtNumber(batch.summary.recoveredVolumeMl, 0)} ml reais`
                  : `${formatPtNumber(batch.summary.theoreticalTotalMl, 0)} ml teóricos`;

              return (
                <li
                  key={batch.id}
                  className="bg-card lagarto-adaptive-pad flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-display text-xl sm:text-2xl font-bold uppercase tracking-[0.03em] text-ink leading-tight break-words">
                            {cardTitle}
                          </h2>
                          {countdown && (
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-mono text-[11px] leading-tight whitespace-nowrap ${
                                countdown.kind === 'today' || countdown.kind === 'overdue'
                                  ? 'bg-accent text-accent-ink font-bold'
                                  : 'bg-subtle text-ink border border-hairline'
                              }`}
                            >
                              <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                              {countdown.label}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs text-muted">
                          {showCodeInMeta && (
                            <>
                              <span className="font-mono font-bold text-ink">Lote {batchCode}</span>
                              <span aria-hidden="true">·</span>
                            </>
                          )}
                          <span className="font-mono tabular-nums">
                            {formatPtDate(batch.form.startDate)}
                          </span>
                          {batch.predictedFilterDateIso && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 font-mono tabular-nums text-ink">
                                <Calendar className="w-3 h-3 text-accent shrink-0" aria-hidden="true" />
                                Coar {formatPtDate(batch.predictedFilterDateIso)}
                              </span>
                            </>
                          )}
                          {batch.form.origin.trim() && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{batch.form.origin.trim()}</span>
                            </>
                          )}
                        </div>

                        <p className="text-sm text-ink leading-snug">{batch.summary.fruitsLabel}</p>

                        <p className="font-mono text-xs text-muted tabular-nums">
                          {yieldText} · {formatPtNumber(batch.summary.addedSweetnessGPerL, 0)} g/L (
                          {batch.summary.sweetnessProfile})
                        </p>

                        {batch.benchNotes && batch.benchNotes.trim() && (
                          <p className="pt-1 text-xs text-muted leading-relaxed">
                            <span className="font-medium text-ink">Notas:</span>{' '}
                            {batch.benchNotes.trim()}
                          </p>
                        )}
                      </div>

                      <div className="text-right shrink-0 font-mono tabular-nums">
                        <span className="block text-2xl font-bold text-accent leading-none">
                          {formatPtNumber(batch.summary.estimatedAbv, 1)}%
                        </span>
                        <span className="mt-1 block text-xs text-muted">
                          ~{batch.summary.roundedAbv}% rótulo
                        </span>
                      </div>
                    </div>

                    {/* Visual Maceration Progress Bar */}
                    {progress && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between font-mono text-[11px] text-muted tabular-nums">
                          <span>
                            Maceração: dia {progress.elapsedDays} de {progress.totalDays}
                          </span>
                          <span className={progress.isComplete ? 'font-bold text-accent' : ''}>
                            {progress.percent}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-subtle overflow-hidden">
                          <div
                            style={{ width: `${progress.percent}%` }}
                            className={`h-full rounded-full transition-all duration-300 ${
                              progress.isComplete ? 'bg-accent' : 'bg-botanic'
                            }`}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Inline Status Selector & Actions */}
                  <div className="pt-3 border-t border-hairline flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2">
                      <label htmlFor={`batch-status-${batch.id}`} className="text-xs text-muted">
                        Status
                      </label>
                      <select
                        id={`batch-status-${batch.id}`}
                        aria-label={`Status de ${accessibleBatchRef}`}
                        value={batch.status}
                        onChange={(e) =>
                          onUpdateBatchStatus(batch.id, e.target.value as BatchStatus)
                        }
                        className="min-h-[44px] px-3 py-1.5 rounded-lg bg-elevated border border-hairline font-mono text-base font-bold text-ink focus:outline-none focus:border-accent cursor-pointer"
                      >
                        {(Object.keys(BATCH_STATUS_LABELS) as BatchStatus[]).map((st) => (
                          <option key={st} value={st}>
                            {BATCH_STATUS_LABELS[st]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setInspectBatch(batch)}
                        className="min-h-[44px] px-3 py-2 rounded-lg border border-accent/35 bg-accent-soft text-accent text-xs font-mono font-bold flex items-center gap-1.5 hover:bg-accent hover:text-accent-ink transition-colors duration-150 whitespace-nowrap cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        Ver Ficha
                      </button>

                      <button
                        type="button"
                        onClick={() => onCalculateBatchCmv(batch)}
                        aria-label={`Calcular CMV de ${accessibleBatchRef}`}
                        title="Abrir lote na calculadora de CMV"
                        className="min-h-[44px] px-3 py-2 rounded-lg border border-hairline bg-elevated text-ink text-xs font-mono flex items-center gap-1.5 hover:border-accent hover:text-accent transition-colors duration-150 whitespace-nowrap cursor-pointer"
                      >
                        <Coins className="w-3.5 h-3.5 text-accent shrink-0" aria-hidden="true" />
                        CMV
                      </button>

                      <button
                        type="button"
                        onClick={() => onEditBatch(batch)}
                        className="min-h-[44px] px-3 py-2 rounded-lg border border-hairline bg-elevated text-ink text-xs font-mono flex items-center gap-1.5 hover:border-strong transition-colors duration-150 whitespace-nowrap cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        Editar
                      </button>

                      <button
                        type="button"
                        onClick={() => onDuplicateBatch(batch)}
                        aria-label={`Repetir receita de ${accessibleBatchRef} como nova leva`}
                        title="Carregar receita na bancada como nova leva"
                        className="min-h-[44px] px-3 py-2 rounded-lg border border-hairline bg-elevated text-muted text-xs font-mono flex items-center gap-1.5 hover:border-strong hover:text-ink transition-colors duration-150 whitespace-nowrap cursor-pointer"
                      >
                        <CopyPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        Repetir
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteBatch(batch.id)}
                        aria-label={`Excluir ${accessibleBatchRef}`}
                        className="min-h-[44px] min-w-[44px] px-2.5 py-2 rounded-lg border border-hairline bg-elevated text-muted text-xs font-mono flex items-center justify-center gap-1.5 hover:border-danger hover:text-danger transition-colors duration-150 whitespace-nowrap cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span className="sr-only sm:not-sr-only">Excluir</span>
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Backup Footer */}
      <footer
        aria-label="Backup local em JSON"
        className="lagarto-card p-4 sm:p-5 space-y-3"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink">
              Backup de segurança (.json)
            </p>
            <p className="text-xs text-muted mt-0.5">
              Salva ou restaura lotes, fichas de CMV, biblioteca com custos e preferências em um
              único arquivo.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportBackup}
              className="min-h-[44px] px-3.5 py-2 rounded-lg border border-hairline bg-elevated text-ink text-xs font-mono flex items-center gap-1.5 hover:border-strong transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-accent shrink-0" aria-hidden="true" />
              Exportar Backup
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-3.5 py-2 rounded-lg border border-hairline bg-elevated text-ink text-xs font-mono flex items-center gap-1.5 hover:border-strong transition-colors whitespace-nowrap cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-accent shrink-0" aria-hidden="true" />
              Importar Backup
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
              aria-label="Selecionar arquivo JSON de backup"
              className="sr-only"
            />
          </div>
        </div>

        {backupNotice && (
          <p
            role="status"
            className={`flex items-start gap-2 text-xs leading-relaxed px-3 py-2.5 rounded-lg border ${
              backupNotice.type === 'error'
                ? 'text-danger bg-danger-soft border-danger/35'
                : 'text-botanic bg-botanic-soft border-botanic/35'
            }`}
          >
            {backupNotice.type === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <Check className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <span>{backupNotice.text}</span>
          </p>
        )}
      </footer>

      {inspectBatch && inspectedResult && (
        <CompleteSheetModal
          open={true}
          onClose={() => setInspectBatch(null)}
          form={inspectBatch.form}
          result={inspectedResult}
          brandName={preferences.brandName}
          statusLabel={BATCH_STATUS_LABELS[inspectBatch.status]}
          onPrint={() =>
            onPrintBatch({
              form: inspectBatch.form,
              result: inspectedResult,
              statusLabel: BATCH_STATUS_LABELS[inspectBatch.status],
            })
          }
          onNotify={onNotify}
          title="Ficha Completa do Lote"
        />
      )}

      <ConfirmDialog
        open={pendingBackup !== null}
        title="Restaurar backup"
        description={
          pendingBackup
            ? `Este arquivo contém ${pendingBackup.batches.length} ${
                pendingBackup.batches.length === 1 ? 'lote' : 'lotes'
              }${
                pendingBackup.cmvSheets?.length
                  ? `, ${pendingBackup.cmvSheets.length} ${
                      pendingBackup.cmvSheets.length === 1 ? 'ficha CMV' : 'fichas CMV'
                    }`
                  : ''
              }, ${pendingBackup.library.length} frutas e ${
                pendingBackup.bases.length
              } bases. Continuar vai substituir os dados salvos atualmente neste aparelho.`
            : ''
        }
        confirmLabel="Substituir dados"
        onConfirm={handleConfirmImportBackup}
        onCancel={() => setPendingBackup(null)}
      />
    </div>
  );
};
