import React from 'react';
import { BookmarkCheck } from 'lucide-react';
import type { CmvCalculationResult } from '../types/infusion';
import { formatBrl } from '../utils/cmvMath';
import { formatPtNumber } from '../utils/infusionMath';

interface CmvHudProps {
  result: CmvCalculationResult;
  onQuickSave: () => void;
  canSave: boolean;
  isEditing: boolean;
}

export const CmvHud: React.FC<CmvHudProps> = ({ result, onQuickSave, canSave, isEditing }) => {
  const unitCost = result.hasValidCost ? formatBrl(result.costPerServingBrl) : '-';
  const cmvMain = result.cmvPercent !== null ? `${formatPtNumber(result.cmvPercent, 1)}%` : '-';
  const cmvSub = result.healthLabel ?? 'sem venda';
  const suggestedMain =
    result.suggestedPriceBrl !== null ? formatBrl(result.suggestedPriceBrl) : '-';

  const cmvColorClass =
    result.healthLabel === 'Ótimo'
      ? 'text-botanic'
      : result.healthLabel === 'Saudável'
        ? 'text-accent'
        : result.healthLabel === 'Atenção'
          ? 'text-danger'
          : 'text-ink';

  return (
    <div
      data-testid="cmv-hud-mobile"
      className="lg:hidden shrink-0 md:sticky lagarto-hud-sticky z-20 bg-card border-b border-hairline shadow-xs"
    >
      <div className="max-w-7xl mx-auto lagarto-safe-x py-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
        <div className="flex-1 min-w-[200px] min-h-[44px] flex flex-wrap items-center gap-x-3 gap-y-1 py-0.5">
          <div className="shrink-0">
            <span
              data-testid="cmv-hud-cost"
              className="block font-mono tabular-nums text-[14px] font-bold text-ink leading-tight whitespace-nowrap"
            >
              {unitCost}
            </span>
            <span className="block font-mono text-[10px] text-muted leading-tight whitespace-nowrap">
              custo/un
            </span>
          </div>

          <div className="shrink-0 border-l border-hairline pl-2.5">
            <span
              data-testid="cmv-hud-percent"
              className={`block font-mono tabular-nums text-[14px] font-bold leading-tight whitespace-nowrap ${cmvColorClass}`}
            >
              {cmvMain}
            </span>
            <span className="block font-mono text-[10px] text-muted leading-tight whitespace-nowrap">
              {cmvSub}
            </span>
          </div>

          <div className="shrink-0 border-l border-hairline pl-2.5">
            <span
              data-testid="cmv-hud-suggested"
              className="block font-mono tabular-nums text-[13px] font-bold text-accent leading-tight whitespace-nowrap"
            >
              {suggestedMain}
            </span>
            <span className="block font-mono text-[10px] text-muted leading-tight whitespace-nowrap">
              sugerido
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
