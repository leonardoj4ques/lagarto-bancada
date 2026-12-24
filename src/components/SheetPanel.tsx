import React, { useMemo, useState } from 'react';
import { Check, Copy, FileDown, Printer, Share2 } from 'lucide-react';
import type { BatchFormState, CalculationResult } from '../types/infusion';
import {
  buildFruitsSummaryList,
  formatFullSheetText,
  formatLabelSummaryText,
  formatPtDate,
  formatPtNumber,
  parseLocaleNumber,
  resolveBrandName,
} from '../utils/infusionMath';
import { canUseDirectPrint } from '../utils/printSupport';
import { CompleteSheetContent } from './CompleteSheetContent';

export type SheetTab = 'ficha' | 'rotulo';

interface SheetPanelProps {
  form: BatchFormState;
  result: CalculationResult;
  brandName?: string;
  statusLabel?: string;
  onPrint: () => void;
  onNotify?: (message: string) => void;
  defaultTab?: SheetTab;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export const SheetPanel: React.FC<SheetPanelProps> = ({
  form,
  result,
  brandName,
  statusLabel,
  onPrint,
  onNotify,
  defaultTab = 'ficha',
}) => {
  const [activeTab, setActiveTab] = useState<SheetTab>(defaultTab);
  const [copiedKey, setCopiedKey] = useState<SheetTab | null>(null);
  const [sharedKey, setSharedKey] = useState<SheetTab | null>(null);
  const [downloadingKey, setDownloadingKey] = useState<SheetTab | null>(null);
  const [downloadedKey, setDownloadedKey] = useState<SheetTab | null>(null);

  const showDirectPrint = useMemo(() => canUseDirectPrint(), []);
  const brand = resolveBrandName(brandName);
  const recipeName = (form.recipeName ?? '').trim();

  const buildText = (kind: SheetTab) =>
    kind === 'ficha'
      ? formatFullSheetText(form, result, { statusLabel, brandName: brand })
      : formatLabelSummaryText(form, result, { brandName: brand });

  const handleCopy = async (kind: SheetTab) => {
    const text = buildText(kind);
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedKey(kind);
      window.setTimeout(() => setCopiedKey((curr) => (curr === kind ? null : curr)), 2000);
    }
  };

  const handleShare = async (kind: SheetTab) => {
    const text = buildText(kind);
    const titleBase =
      recipeName || (form.batchCode.trim() ? `Lote ${form.batchCode.trim()}` : 'Ficha de Infusão');
    const shareTitle = `${brand} | ${titleBase}`;

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: shareTitle,
          text,
        });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
      }
    }

    const ok = await copyTextToClipboard(text);
    if (ok) {
      setSharedKey(kind);
      window.setTimeout(() => setSharedKey((curr) => (curr === kind ? null : curr)), 2000);
      onNotify?.('Texto copiado para compartilhar');
    }
  };

  const handleDownloadPdf = async (kind: SheetTab) => {
    if (downloadingKey !== null) return;
    setDownloadingKey(kind);
    try {
      const { downloadInfusionPdf } = await import('../utils/pdfExport');
      downloadInfusionPdf(form, result, {
        brandName: brand,
        statusLabel,
        mode: kind,
      });
      setDownloadedKey(kind);
      window.setTimeout(() => setDownloadedKey((curr) => (curr === kind ? null : curr)), 2000);
      onNotify?.('PDF gerado com sucesso');
    } catch {
      onNotify?.('Não foi possível gerar o PDF neste navegador.');
    } finally {
      setDownloadingKey((curr) => (curr === kind ? null : curr));
    }
  };

  const loteLabel = form.batchCode.trim() || 'Sem código';
  const originLabel = form.origin.trim() || 'Não informada';
  const startDateLabel = formatPtDate(form.startDate);
  const macerationParsed = parseLocaleNumber(form.macerationDays);
  const preparoLabel =
    macerationParsed !== null && !Number.isNaN(macerationParsed) && macerationParsed >= 0
      ? `${startDateLabel} · ${formatPtNumber(macerationParsed, 0)} dias`
      : startDateLabel;
  const filterDateLabel = result.predictedFilterDateIso
    ? formatPtDate(result.predictedFilterDateIso)
    : '-';
  const bottleParsed = parseLocaleNumber(form.bottleVolumeMl);
  const bottleLabel =
    bottleParsed !== null && !Number.isNaN(bottleParsed) && bottleParsed > 0
      ? `${formatPtNumber(bottleParsed, 0)} ml`
      : '-';
  const fruitsSummary = buildFruitsSummaryList(form);

  return (
    <div className="space-y-4">
      {/* Top Toolbar: Segmented Switcher + Compact Secondary Actions */}
      <div className="space-y-2.5 pb-3 border-b border-hairline">
        <div
          role="tablist"
          aria-label="Modo de visualização da ficha"
          className="grid grid-cols-2 bg-subtle p-1 rounded-xl border border-hairline"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'ficha'}
            onClick={() => setActiveTab('ficha')}
            className={`min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-mono text-center whitespace-nowrap transition-colors duration-150 cursor-pointer ${
              activeTab === 'ficha'
                ? 'bg-elevated text-ink font-bold shadow-xs'
                : 'text-muted hover:text-ink'
            }`}
          >
            Ficha Completa
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'rotulo'}
            onClick={() => setActiveTab('rotulo')}
            className={`min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-mono text-center whitespace-nowrap transition-colors duration-150 cursor-pointer ${
              activeTab === 'rotulo'
                ? 'bg-elevated text-ink font-bold shadow-xs'
                : 'text-muted hover:text-ink'
            }`}
          >
            Rótulo Físico
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleCopy(activeTab)}
            className="min-h-[44px] flex-1 px-2.5 py-1.5 rounded-lg border border-hairline bg-elevated text-ink text-[11px] font-mono flex items-center justify-center gap-1.5 hover:border-strong transition-colors duration-150 whitespace-nowrap cursor-pointer"
          >
            {copiedKey === activeTab ? (
              <>
                <Check className="w-3.5 h-3.5 text-botanic shrink-0" aria-hidden="true" />
                Copiado
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                Copiar
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => handleShare(activeTab)}
            className="min-h-[44px] flex-1 px-2.5 py-1.5 rounded-lg border border-hairline bg-elevated text-ink text-[11px] font-mono flex items-center justify-center gap-1.5 hover:border-strong transition-colors duration-150 whitespace-nowrap cursor-pointer"
          >
            {sharedKey === activeTab ? (
              <>
                <Check className="w-3.5 h-3.5 text-botanic shrink-0" aria-hidden="true" />
                Copiado
              </>
            ) : (
              <>
                <Share2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                Compartilhar
              </>
            )}
          </button>

          <button
            type="button"
            disabled={downloadingKey !== null}
            onClick={() => handleDownloadPdf(activeTab)}
            className="min-h-[44px] flex-1 px-2.5 py-1.5 rounded-lg border border-accent/35 bg-accent-soft text-accent text-[11px] font-mono font-bold flex items-center justify-center gap-1.5 hover:bg-accent hover:text-accent-ink disabled:opacity-60 transition-colors duration-150 whitespace-nowrap cursor-pointer"
          >
            {downloadingKey === activeTab ? (
              <>
                <FileDown className="w-3.5 h-3.5 shrink-0 animate-pulse" aria-hidden="true" />
                Gerando PDF...
              </>
            ) : downloadedKey === activeTab ? (
              <>
                <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                PDF gerado
              </>
            ) : (
              <>
                <FileDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                Baixar PDF
              </>
            )}
          </button>
        </div>
      </div>

      {/* Tab Body */}
      {activeTab === 'ficha' ? (
        <CompleteSheetContent
          form={form}
          result={result}
          brandName={brand}
          statusLabel={statusLabel}
          variant="compact"
        />
      ) : (
        <div
          data-testid="label-summary-card"
          className="font-mono text-xs tabular-nums text-ink space-y-1"
        >
          <div className="pb-2.5 mb-1 border-b border-hairline space-y-0.5">
            <p className="text-[11px] uppercase tracking-[0.08em] text-accent font-semibold">
              {brand} · Rótulo Físico
            </p>
            {recipeName && (
              <p className="font-display text-xl font-bold uppercase tracking-[0.03em] text-ink leading-tight break-words">
                {recipeName}
              </p>
            )}
          </div>
          <div className="flex items-baseline justify-between gap-4 py-1.5 border-b border-dashed border-hairline">
            <span className="text-muted shrink-0">Lote</span>
            <span className="font-bold text-right break-words min-w-0">{loteLabel}</span>
          </div>
          <div className="flex items-baseline justify-between gap-4 py-1.5 border-b border-dashed border-hairline">
            <span className="text-muted shrink-0">Frutas / Botânicos</span>
            <span className="text-right break-words min-w-0">{fruitsSummary}</span>
          </div>
          <div className="flex items-baseline justify-between gap-4 py-1.5 border-b border-dashed border-hairline">
            <span className="text-muted shrink-0">Procedência</span>
            <span className="text-right break-words min-w-0">{originLabel}</span>
          </div>
          <div className="flex items-baseline justify-between gap-4 py-1.5 border-b border-dashed border-hairline">
            <span className="text-muted shrink-0">Coleta / Preparo</span>
            <span className="text-right">{preparoLabel}</span>
          </div>
          <div className="flex items-baseline justify-between gap-4 py-1.5 border-b border-dashed border-hairline">
            <span className="text-muted shrink-0">Prev. para coar</span>
            <span className="font-bold text-right">{filterDateLabel}</span>
          </div>
          <div className="flex items-baseline justify-between gap-4 py-1.5 border-b border-dashed border-hairline">
            <span className="text-muted shrink-0">Volume por pote</span>
            <span className="text-right">{bottleLabel}</span>
          </div>
          <div className="flex items-baseline justify-between gap-4 py-1.5 border-b border-dashed border-hairline">
            <span className="text-muted shrink-0">Teor alc. estimado</span>
            <span className="font-bold text-accent text-right">
              {result.hasValidVolume
                ? `${formatPtNumber(result.estimatedAbv, 1)}% vol. (rótulo ~${result.roundedAbv}%)`
                : '-'}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-4 py-1.5 border-b border-dashed border-hairline last:border-b-0">
            <span className="text-muted shrink-0">Dulçor adicionado</span>
            <span className="text-right">
              {result.hasValidVolume
                ? `${formatPtNumber(result.addedSweetnessGPerL, 0)} g/L (${result.sweetnessProfile})`
                : '-'}
            </span>
          </div>
          {result.yieldStats && (
            <div className="flex items-baseline justify-between gap-4 py-1.5 border-t border-dashed border-hairline">
              <span className="text-muted shrink-0">Rendimento real</span>
              <span className="font-bold text-right">
                {result.yieldStats.bottleVolumeMl > 0
                  ? `${formatPtNumber(result.yieldStats.recoveredVolumeMl, 0)} ml · ${
                      result.yieldStats.fullBottles
                    } ${result.yieldStats.fullBottles === 1 ? 'frasco' : 'frascos'} + ${formatPtNumber(
                      result.yieldStats.remainderMl,
                      0
                    )} ml`
                  : `${formatPtNumber(result.yieldStats.recoveredVolumeMl, 0)} ml`}
              </span>
            </div>
          )}
          {form.benchNotes && form.benchNotes.trim() && (
            <div className="pt-2 border-t border-dashed border-hairline">
              <span className="block text-muted text-[11px] mb-0.5">Notas de bancada</span>
              <span className="whitespace-pre-wrap break-words">{form.benchNotes.trim()}</span>
            </div>
          )}
        </div>
      )}

      <div className="pt-2.5 border-t border-hairline flex items-end justify-between gap-3">
        <p className="text-[11px] text-muted leading-relaxed">
          Estimativa determinística por balanço de volume. Dulçor considera apenas açúcar sólido e
          xaropes adicionados.
        </p>
        {showDirectPrint && (
          <button
            type="button"
            onClick={onPrint}
            className="shrink-0 min-h-[44px] min-w-[44px] -my-2 px-1.5 text-[11px] font-mono text-muted hover:text-ink underline underline-offset-4 inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3 h-3 shrink-0" aria-hidden="true" />
            Imprimir
          </button>
        )}
      </div>
    </div>
  );
};
