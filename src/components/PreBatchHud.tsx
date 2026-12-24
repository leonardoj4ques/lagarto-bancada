import React from 'react';
import { BookmarkCheck } from 'lucide-react';
import type { PreBatchCalculationResult } from '../types/infusion';
import { formatPtNumber } from '../utils/infusionMath';

interface PreBatchHudProps {
  result: PreBatchCalculationResult;
  onQuickSave: () => void;
  canSave: boolean;
  isEditing: boolean;
}

export const PreBatchHud: React.FC<PreBatchHudProps> = ({
  result,
  onQuickSave,
  canSave,
  isEditing,
}) => {
  const doseText =
    result.preBatchPourPerDrinkMl > 0
      ? `${formatPtNumber(result.preBatchPourPerDrinkMl, result.preBatchPourPerDrinkMl % 1 === 0 ? 0 : 1)} ml`
      : '-';

  const servingsText =
    result.hasValidBatch
      ? `${formatPtNumber(
          result.servingsCount,
          Math.abs(result.servingsCount - Math.round(result.servingsCount)) < 0.05 ? 0 : 1
        )}`
      : '-';

  const totalMlText =
    result.hasValidBatch ? `${formatPtNumber(result.totalPreBatchVolumeMl, 0)} ml` : '-';

  return (
    <div
      data-testid="prebatch-hud-mobile"
      className="lg:hidden shrink-0 md:sticky lagarto-hud-sticky z-20 bg-card border-b border-hairline shadow-xs"
    >
      <div className="max-w-7xl mx-auto lagarto-safe-x py-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
        <div className="flex-1 min-w-[200px] min-h-[44px] flex flex-wrap items-center gap-x-3 gap-y-1 py-0.5">
          <div className="shrink-0">
            <span
              data-testid="prebatch-hud-dose"
              className="block font-mono tabular-nums text-[14px] font-bold text-accent leading-tight whitespace-nowrap"
            >
              {doseText}
            </span>
            <span className="block font-mono text-[10px] text-muted leading-tight whitespace-nowrap">
              dose/drinque
            </span>
          </div>

          <div className="shrink-0 border-l border-hairline pl-2.5">
            <span
              data-testid="prebatch-hud-servings"
              className="block font-mono tabular-nums text-[14px] font-bold text-ink leading-tight whitespace-nowrap"
            >
              {servingsText}
            </span>
            <span className="block font-mono text-[10px] text-muted leading-tight whitespace-nowrap">
              drinques
            </span>
          </div>

          <div className="shrink-0 border-l border-hairline pl-2.5">
            <span
              data-testid="prebatch-hud-volume"
              className="block font-mono tabular-nums text-[13px] font-bold text-botanic leading-tight whitespace-nowrap"
            >
              {totalMlText}
            </span>
            <span className="block font-mono text-[10px] text-muted leading-tight whitespace-nowrap">
              na garrafa
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onQuickSave}
          disabled={!canSave}
          className="min-h-[44px] px-3 py-1.5 rounded-lg border border-accent/35 bg-accent-soft text-accent text-[11px] font-mono font-bold flex items-center gap-1.5 hover:bg-accent hover:text-accent-ink disabled:opacity-45 transition-colors duration-150 whitespace-nowrap shrink-0 ml-auto cursor-pointer"
        >
          <BookmarkCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{isEditing ? 'Atualizar' : 'Salvar'}</span>
        </button>
      </div>
    </div>
  );
};
