import React, { useMemo, useState } from 'react';
import { AlertCircle, ChevronDown, ChevronUp, Plus, SlidersHorizontal } from 'lucide-react';
import type { BaseLiquidItem, CalculationResult, LiquidEntry } from '../types/infusion';
import {
  calculateReverseAbvAdjustment,
  formatPtNumber,
  formatScaledInputValue,
} from '../utils/infusionMath';

interface ReverseAbvAccordionProps {
  result: CalculationResult;
  bases: BaseLiquidItem[];
  onApplyLiquidAdjustment: (liquid: Omit<LiquidEntry, 'id'>) => void;
  onNotify?: (message: string) => void;
}

export const ReverseAbvAccordion: React.FC<ReverseAbvAccordionProps> = ({
  result,
  bases,
  onApplyLiquidAdjustment,
  onNotify,
}) => {
  const [open, setOpen] = useState(false);
  const [targetAbv, setTargetAbv] = useState('');

  const zeroAbvBases = useMemo(() => bases.filter((b) => b.defaultAbv === 0), [bases]);
  const [diluteBaseId, setDiluteBaseId] = useState<string>(
    () =>
      zeroAbvBases.find((b) => b.id === 'base-agua-filtrada')?.id ??
      zeroAbvBases[0]?.id ??
      'manual-water'
  );

  const distillateBases = useMemo(() => bases.filter((b) => b.defaultAbv > 0), [bases]);
  const [fortifySourceId, setFortifySourceId] = useState<string>(
    () =>
      distillateBases.find((b) => b.id === 'base-alcool-cereais')?.id ??
      distillateBases[0]?.id ??
      'manual'
  );
  const [manualFortifyAbv, setManualFortifyAbv] = useState('96');

  const selectedDiluteBase = useMemo(
    () => zeroAbvBases.find((b) => b.id === diluteBaseId) ?? zeroAbvBases[0] ?? null,
    [zeroAbvBases, diluteBaseId]
  );

  const selectedFortifyBase = useMemo(
    () =>
      fortifySourceId === 'manual'
        ? null
        : distillateBases.find((b) => b.id === fortifySourceId) ?? distillateBases[0] ?? null,
    [distillateBases, fortifySourceId]
  );

  const resolvedFortifySourceId =
    fortifySourceId === 'manual' ? 'manual' : (selectedFortifyBase?.id ?? 'manual');

  const effectiveFortifyAbv =
    resolvedFortifySourceId === 'manual'
      ? manualFortifyAbv
      : selectedFortifyBase
        ? String(selectedFortifyBase.defaultAbv)
        : manualFortifyAbv;

  const adjustment = useMemo(
    () => calculateReverseAbvAdjustment(result, targetAbv, effectiveFortifyAbv),
    [result, targetAbv, effectiveFortifyAbv]
  );

  const needsFortify =
    result.hasValidVolume &&
    targetAbv.trim() !== '' &&
    (() => {
      const n = Number(targetAbv.trim().replace(',', '.'));
      return Number.isFinite(n) && n > result.estimatedAbv + 0.05;
    })();

  const closedSummary = useMemo(() => {
    if (!targetAbv.trim()) return 'Diluir ou fortificar';
    if (adjustment.mode === 'dilute' || adjustment.mode === 'fortify') {
      return `Meta ${targetAbv}% · +${formatPtNumber(adjustment.volumeToAddMl, 1)} ml`;
    }
    return `Meta ${targetAbv}%`;
  }, [targetAbv, adjustment]);

  const handleApply = () => {
    if (adjustment.mode !== 'dilute' && adjustment.mode !== 'fortify') return;
    const roundedVolumeStr = formatScaledInputValue(adjustment.volumeToAddMl);

    if (adjustment.mode === 'dilute') {
      const label = selectedDiluteBase?.name ?? 'Água filtrada';
      const baseName = `${label} (ajuste)`;
      onApplyLiquidAdjustment({
        baseId: selectedDiluteBase?.id,
        name: baseName,
        volumeMl: roundedVolumeStr,
        abvPercent: '0',
        sugarGPerMl: selectedDiluteBase
          ? String(selectedDiluteBase.defaultSugarGPerMl).replace('.', ',')
          : '0',
      });
      onNotify?.(`Ajuste aplicado: +${roundedVolumeStr} ml de ${label}.`);
    } else {
      const label = selectedFortifyBase?.name ?? `Destilado ${effectiveFortifyAbv}%`;
      const baseName = `${label} (fortificação)`;
      onApplyLiquidAdjustment({
        baseId: selectedFortifyBase?.id,
        name: baseName,
        volumeMl: roundedVolumeStr,
        abvPercent: effectiveFortifyAbv,
        sugarGPerMl: selectedFortifyBase
          ? String(selectedFortifyBase.defaultSugarGPerMl).replace('.', ',')
          : '0',
      });
      onNotify?.(`Fortificação aplicada: +${roundedVolumeStr} ml de ${label}.`);
    }
  };

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="w-full min-h-[54px] px-4 sm:px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-subtle/50 transition-colors duration-150 cursor-pointer"
      >
        <span className="flex items-start gap-2.5 min-w-0">
          <SlidersHorizontal className="w-4 h-4 text-accent shrink-0 mt-1" aria-hidden="true" />
          <span className="min-w-0">
            <span className="block font-display text-lg font-bold uppercase tracking-[0.04em] text-ink leading-tight">
              Ajuste para meta de graduação
            </span>
            {!open && (
              <span className="mt-0.5 block font-mono text-xs text-muted leading-snug">
                {closedSummary}
              </span>
            )}
          </span>
        </span>
        <span className="shrink-0 text-muted">
          {open ? (
            <ChevronUp className="w-4 h-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4" aria-hidden="true" />
          )}
        </span>
      </button>

      {open && (
        <div className="px-4 sm:px-5 pb-5 pt-3 border-t border-hairline space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="reverse-target-abv"
                className="block text-xs font-semibold text-muted mb-1.5"
              >
                Teor alcoólico alvo (% vol.)
              </label>
              <input
                id="reverse-target-abv"
                type="text"
                inputMode="decimal"
                value={targetAbv}
                onChange={(e) => setTargetAbv(e.target.value)}
                placeholder="Ex.: 36"
                className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline font-mono tabular-nums text-base text-ink placeholder:text-muted/60 focus:outline-none focus:border-accent"
              />
            </div>

            {needsFortify ? (
              <div>
                <label
                  htmlFor="reverse-fortify-base"
                  className="block text-xs font-semibold text-muted mb-1.5"
                >
                  Base para fortificar
                </label>
                <select
                  id="reverse-fortify-base"
                  value={resolvedFortifySourceId}
                  onChange={(e) => setFortifySourceId(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline text-base text-ink focus:outline-none focus:border-accent"
                >
                  {distillateBases.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({formatPtNumber(b.defaultAbv, b.defaultAbv % 1 === 0 ? 0 : 1)}%)
                    </option>
                  ))}
                  <option value="manual">Informar ABV manual...</option>
                </select>
              </div>
            ) : (
              <div>
                <label
                  htmlFor="reverse-dilute-base"
                  className="block text-xs font-semibold text-muted mb-1.5"
                >
                  Líquido 0% para diluir
                </label>
                <select
                  id="reverse-dilute-base"
                  value={selectedDiluteBase?.id ?? 'manual-water'}
                  onChange={(e) => setDiluteBaseId(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline text-base text-ink focus:outline-none focus:border-accent"
                >
                  {zeroAbvBases.length === 0 ? (
                    <option value="manual-water">Água filtrada (0%)</option>
                  ) : (
                    zeroAbvBases.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                        {b.defaultSugarGPerMl > 0
                          ? ` (${formatPtNumber(b.defaultSugarGPerMl, 2)} g/ml)`
                          : ' (0%)'}
                      </option>
                    ))
                  )}
                </select>
              </div>
            )}
          </div>

          {needsFortify && resolvedFortifySourceId === 'manual' && (
            <div>
              <label
                htmlFor="reverse-manual-abv"
                className="block text-xs font-semibold text-muted mb-1.5"
              >
                ABV manual da base de fortificação (% v/v)
              </label>
              <input
                id="reverse-manual-abv"
                type="text"
                inputMode="decimal"
                value={manualFortifyAbv}
                onChange={(e) => setManualFortifyAbv(e.target.value)}
                placeholder="96"
                className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline font-mono tabular-nums text-base text-ink focus:outline-none focus:border-accent"
              />
            </div>
          )}

          {adjustment.mode === 'invalid' && adjustment.message && (
            <p
              role="alert"
              className="flex items-start gap-2 text-xs font-medium text-danger bg-danger-soft border border-danger/30 rounded-lg px-3 py-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{adjustment.message}</span>
            </p>
          )}

          {adjustment.mode === 'none' && adjustment.message && (
            <p className="text-xs text-muted bg-subtle/70 rounded-lg px-3 py-2.5">
              {adjustment.message}
            </p>
          )}

          {(adjustment.mode === 'dilute' || adjustment.mode === 'fortify') && (
            <div className="pt-3 border-t border-dashed border-hairline space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="block text-xs text-muted">
                    {adjustment.mode === 'dilute'
                      ? `Adicionar ${selectedDiluteBase?.name ?? 'líquido 0%'}`
                      : `Adicionar ${
                          selectedFortifyBase?.name ?? `base ${effectiveFortifyAbv}%`
                        }`}
                  </span>
                  <span
                    data-testid="reverse-volume-ml"
                    className="font-mono tabular-nums text-xl font-bold text-accent"
                  >
                    +{formatPtNumber(adjustment.volumeToAddMl, 1)} ml
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleApply}
                  className="min-h-[44px] px-4 py-2 rounded-lg border border-accent/40 bg-accent-soft text-accent text-xs font-mono font-bold flex items-center justify-center gap-1.5 hover:bg-accent hover:text-accent-ink transition-colors duration-150 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Aplicar ajuste
                </button>
              </div>

              {adjustment.mode === 'dilute' &&
                selectedDiluteBase &&
                selectedDiluteBase.defaultSugarGPerMl > 0 && (
                  <p className="text-[11px] font-mono text-muted leading-relaxed">
                    Este xarope também acrescenta ~
                    {formatPtNumber(
                      adjustment.volumeToAddMl * selectedDiluteBase.defaultSugarGPerMl,
                      0
                    )}{' '}
                    g de açúcar ao dulçor final.
                  </p>
                )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
