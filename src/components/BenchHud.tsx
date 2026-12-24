import React from 'react';
import { FileText } from 'lucide-react';
import type { CalculationResult } from '../types/infusion';
import { formatPtNumber, getShortSweetnessLabel } from '../utils/infusionMath';

interface BenchHudProps {
  result: CalculationResult;
  variant: 'mobile' | 'desktop';
  onOpenSheet?: () => void;
}

export const BenchHud: React.FC<BenchHudProps> = ({ result, variant, onOpenSheet }) => {
  const abvMain = result.hasValidVolume
    ? `${formatPtNumber(result.estimatedAbv, 1)}%`
    : '-';
  const abvSub = result.hasValidVolume ? `~${result.roundedAbv}% rótulo` : 'sem volume';

  const sweetMain = result.hasValidVolume
    ? `${formatPtNumber(result.addedSweetnessGPerL, 0)} g/L`
    : '-';
  const sweetSub = result.hasValidVolume ? getShortSweetnessLabel(result.sweetnessProfile) : 'dulçor';

  const hasYield = Boolean(result.yieldStats);
  const volumeMain =
    hasYield && result.yieldStats
      ? `${formatPtNumber(result.yieldStats.recoveredVolumeMl, 0)} ml`
      : result.hasValidVolume
        ? `${formatPtNumber(result.theoreticalTotalMl, 0)} ml`
        : '-';

  const volumeSub =
    hasYield && result.yieldStats
      ? result.yieldStats.bottleVolumeMl > 0
        ? `reais · ${result.yieldStats.fullBottles} ${
            result.yieldStats.fullBottles === 1 ? 'pote' : 'potes'
          }`
        : 'reais coados'
      : 'teórico';

  const totalMl = result.theoreticalTotalMl > 0 ? result.theoreticalTotalMl : 0;
  const baseShare = totalMl > 0 ? (result.baseLiquidsMl / totalMl) * 100 : 0;
  const fruitShare = totalMl > 0 ? (result.fruitWaterMl / totalMl) * 100 : 0;
  const sugarShare = totalMl > 0 ? (result.sugarVolumeMl / totalMl) * 100 : 0;

  if (variant === 'mobile') {
    return (
      <div
        data-testid="bench-hud-mobile"
        className="lg:hidden shrink-0 md:sticky lagarto-hud-sticky z-20 bg-card border-b border-hairline shadow-xs"
      >
        <div className="max-w-7xl mx-auto lagarto-safe-x py-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
          <button
            type="button"
            onClick={onOpenSheet}
            aria-label="Abrir ficha completa com os indicadores atuais"
            className="flex-1 min-w-[200px] min-h-[44px] flex flex-wrap items-center gap-x-3 gap-y-1 text-left py-0.5 cursor-pointer touch-manipulation"
          >
            <div className="shrink-0">
              <span
                data-testid="hud-abv-mobile"
                className="block font-mono tabular-nums text-[15px] font-bold text-accent leading-tight whitespace-nowrap"
              >
                {abvMain}
              </span>
              <span className="block font-mono tabular-nums text-[10px] text-muted leading-tight whitespace-nowrap">
                {abvSub}
              </span>
            </div>

            <div className="shrink-0 border-l border-hairline pl-2.5">
              <span
                data-testid="hud-sweetness-mobile"
                className="block font-mono tabular-nums text-[13px] font-bold text-ink leading-tight whitespace-nowrap"
              >
                {sweetMain}
              </span>
              <span className="block font-mono tabular-nums text-[10px] text-muted leading-tight whitespace-nowrap">
                {sweetSub}
              </span>
            </div>

            <div className="shrink-0 border-l border-hairline pl-2.5">
              <span
                data-testid="hud-volume-mobile"
                className="block font-mono tabular-nums text-[13px] font-bold text-ink leading-tight whitespace-nowrap"
              >
                {volumeMain}
              </span>
              <span className="block font-mono tabular-nums text-[10px] text-muted leading-tight whitespace-nowrap">
                {volumeSub}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenSheet}
            className="min-h-[44px] px-3 py-1.5 rounded-lg border border-accent/35 bg-accent-soft text-accent text-[11px] font-mono font-bold flex items-center gap-1.5 hover:bg-accent hover:text-accent-ink transition-colors duration-150 whitespace-nowrap shrink-0 ml-auto cursor-pointer touch-manipulation"
          >
            <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Ver Ficha</span>
          </button>
        </div>
      </div>
    );
  }

  // Desktop right-column HUD directly above Ficha Completa
  return (
    <div data-testid="bench-hud-desktop" className="pb-4 border-b border-hairline space-y-3.5">
      <div className="grid grid-cols-3 gap-2.5">
        <div className="min-w-0 rounded-xl bg-accent-soft/75 border border-accent/20 p-3">
          <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-accent">
            Teor (% vol.)
          </span>
          <span
            data-testid="hud-abv-desktop"
            className="mt-1 block font-mono tabular-nums text-xl xl:text-[22px] font-bold text-accent leading-none whitespace-nowrap"
          >
            {abvMain}
          </span>
          <span className="mt-1.5 block font-mono tabular-nums text-[11px] text-muted whitespace-nowrap">
            {abvSub}
          </span>
        </div>

        <div className="min-w-0 rounded-xl bg-subtle/60 border border-hairline p-3">
          <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-muted">
            Dulçor
          </span>
          <span
            data-testid="hud-sweetness-desktop"
            className="mt-1 block font-mono tabular-nums text-xl xl:text-[22px] font-bold text-ink leading-none whitespace-nowrap"
          >
            {sweetMain}
          </span>
          <span className="mt-1.5 block font-mono tabular-nums text-[11px] text-muted whitespace-nowrap">
            {sweetSub}
          </span>
        </div>

        <div className="min-w-0 rounded-xl bg-subtle/60 border border-hairline p-3">
          <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-muted">
            {hasYield ? 'Rendimento' : 'Volume'}
          </span>
          <span
            data-testid="hud-volume-desktop"
            className="mt-1 block font-mono tabular-nums text-xl xl:text-[22px] font-bold text-ink leading-none whitespace-nowrap"
          >
            {volumeMain}
          </span>
          <span className="mt-1.5 block font-mono tabular-nums text-[11px] text-muted whitespace-nowrap">
            {volumeSub}
          </span>
        </div>
      </div>

      {totalMl > 0 && (
        <div className="space-y-1.5" aria-label="Composição do volume teórico">
          <div className="h-2 w-full rounded-full bg-subtle flex overflow-hidden">
            {baseShare > 0 && (
              <div
                style={{ width: `${baseShare}%` }}
                className="bg-accent h-full transition-all duration-200"
              />
            )}
            {fruitShare > 0 && (
              <div
                style={{ width: `${fruitShare}%` }}
                className="bg-botanic h-full transition-all duration-200"
              />
            )}
            {sugarShare > 0 && (
              <div
                style={{ width: `${sugarShare}%` }}
                className="bg-warn h-full transition-all duration-200"
              />
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[10px] tabular-nums text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-accent inline-block" aria-hidden="true" />
              Bases {formatPtNumber(baseShare, 0)}%
            </span>
            {fruitShare > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-botanic inline-block" aria-hidden="true" />
                Frutas {formatPtNumber(fruitShare, 0)}%
              </span>
            )}
            {sugarShare > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-warn inline-block" aria-hidden="true" />
                Açúcar {formatPtNumber(sugarShare, 0)}%
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
