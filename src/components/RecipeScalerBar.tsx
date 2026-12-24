import React, { useState } from 'react';
import { AlertCircle, ChevronDown, ChevronUp, Scaling } from 'lucide-react';
import { formatPtNumber, parseLocaleNumber } from '../utils/infusionMath';

interface RecipeScalerBarProps {
  theoreticalTotalMl: number;
  bottleVolumeMlRaw: string;
  onApplyScale: (factor: number, description: string) => void;
}

export const RecipeScalerBar: React.FC<RecipeScalerBarProps> = ({
  theoreticalTotalMl,
  bottleVolumeMlRaw,
  onApplyScale,
}) => {
  const [open, setOpen] = useState(false);
  const [customFactor, setCustomFactor] = useState('');
  const [targetBottles, setTargetBottles] = useState('');
  const [lastSummary, setLastSummary] = useState<string | null>(null);
  const [error, setError] = useState('');

  const bottleVol = parseLocaleNumber(bottleVolumeMlRaw);
  const safeBottleVol =
    bottleVol !== null && !Number.isNaN(bottleVol) && bottleVol > 0 ? bottleVol : 0;

  const handleFactorApply = (factor: number, label: string, shortSummary: string) => {
    setError('');
    if (!Number.isFinite(factor) || factor <= 0) {
      setError('Informe um fator multiplicador maior que zero.');
      return;
    }
    if (theoreticalTotalMl <= 0) {
      setError('Informe ao menos um líquido com volume positivo antes de escalar.');
      return;
    }
    onApplyScale(factor, label);
    setLastSummary(shortSummary);
    setCustomFactor('');
    setTargetBottles('');
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseLocaleNumber(customFactor);
    if (parsed === null || Number.isNaN(parsed) || parsed <= 0) {
      setError('Informe um multiplicador válido maior que zero (ex.: 1,5).');
      return;
    }
    handleFactorApply(
      parsed,
      `Receita escalada em ${formatPtNumber(parsed, 2)}x.`,
      `Último: ${formatPtNumber(parsed, 2)}x`
    );
  };

  const handleBottlesSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const count = parseLocaleNumber(targetBottles);
    if (count === null || Number.isNaN(count) || count <= 0) {
      setError('Informe uma quantidade de potes maior que zero.');
      return;
    }
    if (safeBottleVol <= 0) {
      setError('Configure um volume útil de frasco maior que zero nos metadados do lote.');
      return;
    }
    if (theoreticalTotalMl <= 0) {
      setError('Informe ao menos um líquido com volume positivo antes de escalar.');
      return;
    }
    const targetMl = count * safeBottleVol;
    const factor = targetMl / theoreticalTotalMl;
    const countText = formatPtNumber(count, count % 1 === 0 ? 0 : 1);
    handleFactorApply(
      factor,
      `Receita escalada para ${countText} potes de ${formatPtNumber(
        safeBottleVol,
        0
      )} ml (${formatPtNumber(factor, 2)}x).`,
      `${countText} potes (${formatPtNumber(factor, 2)}x)`
    );
  };

  const parsedBottlesPreview = parseLocaleNumber(targetBottles);
  const bottlesFactorPreview =
    parsedBottlesPreview !== null &&
    !Number.isNaN(parsedBottlesPreview) &&
    parsedBottlesPreview > 0 &&
    safeBottleVol > 0 &&
    theoreticalTotalMl > 0
      ? (parsedBottlesPreview * safeBottleVol) / theoreticalTotalMl
      : null;

  return (
    <div>
      <button
        type="button"
        onClick={() => {
          setOpen((prev) => !prev);
          setError('');
        }}
        aria-expanded={open}
        className="w-full min-h-[54px] px-4 sm:px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-subtle/50 transition-colors duration-150 cursor-pointer"
      >
        <span className="flex items-start gap-2.5 min-w-0">
          <Scaling className="w-4 h-4 text-accent shrink-0 mt-1" aria-hidden="true" />
          <span className="min-w-0">
            <span className="block font-display text-lg font-bold uppercase tracking-[0.04em] text-ink leading-tight">
              Escalar receita
            </span>
            {!open && (
              <span className="mt-0.5 block font-mono text-xs text-muted leading-snug">
                {lastSummary ?? '0,5x · 2x · potes'}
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
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Quick & Custom Multiplier */}
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-muted">Por fator multiplicador</p>
              <div className="flex flex-wrap gap-2">
                {[0.5, 2, 3].map((f) => {
                  const label = `${String(f).replace('.', ',')}x`;
                  return (
                    <button
                      key={f}
                      type="button"
                      onClick={() =>
                        handleFactorApply(
                          f,
                          `Receita escalada em ${label}.`,
                          `Último: ${label}`
                        )
                      }
                      className="min-h-[44px] px-4 py-2 rounded-lg border border-hairline bg-subtle text-ink font-mono text-xs font-bold hover:border-accent hover:text-accent transition-colors duration-150 cursor-pointer"
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <form onSubmit={handleCustomSubmit} className="flex gap-2">
                <label htmlFor="scale-custom-factor" className="sr-only">
                  Fator multiplicador livre
                </label>
                <input
                  id="scale-custom-factor"
                  type="text"
                  inputMode="decimal"
                  value={customFactor}
                  onChange={(e) => {
                    setCustomFactor(e.target.value);
                    setError('');
                  }}
                  placeholder="Fator livre (ex.: 1,5)"
                  className="flex-1 min-w-0 min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline font-mono tabular-nums text-base text-ink placeholder:text-muted/60 focus:outline-none focus:border-accent"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-4 py-2 rounded-lg border border-accent/40 bg-accent-soft text-accent text-xs font-mono font-bold hover:bg-accent hover:text-accent-ink transition-colors whitespace-nowrap cursor-pointer"
                >
                  Multiplicar
                </button>
              </form>
            </div>

            {/* Target Bottles */}
            <form onSubmit={handleBottlesSubmit} className="space-y-2.5">
              <label
                htmlFor="scale-target-bottles"
                className="block text-xs font-semibold text-muted"
              >
                Por meta de potes (
                {safeBottleVol > 0 ? `${formatPtNumber(safeBottleVol, 0)} ml` : 'defina frasco'})
              </label>
              <div className="flex gap-2">
                <input
                  id="scale-target-bottles"
                  type="text"
                  inputMode="decimal"
                  value={targetBottles}
                  onChange={(e) => {
                    setTargetBottles(e.target.value);
                    setError('');
                  }}
                  placeholder="Qtd. potes (ex.: 6)"
                  className="flex-1 min-w-0 min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline font-mono tabular-nums text-base text-ink placeholder:text-muted/60 focus:outline-none focus:border-accent"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-4 py-2 rounded-lg border border-accent/40 bg-accent-soft text-accent text-xs font-mono font-bold hover:bg-accent hover:text-accent-ink transition-colors whitespace-nowrap cursor-pointer"
                >
                  Escalar
                </button>
              </div>
              {bottlesFactorPreview !== null && (
                <p className="font-mono text-xs text-muted tabular-nums">
                  Fator: {formatPtNumber(bottlesFactorPreview, 2)}x (
                  {formatPtNumber((parsedBottlesPreview ?? 0) * safeBottleVol, 0)} ml teóricos)
                </p>
              )}
            </form>
          </div>

          <p className="text-xs text-muted leading-relaxed">
            Escalar multiplica líquidos, frutas e açúcar proporcionalmente e limpa o volume real
            recuperado da filtragem anterior.
          </p>

          {error && (
            <p
              role="alert"
              className="flex items-start gap-2 text-xs font-medium text-danger bg-danger-soft border border-danger/30 rounded-lg px-3 py-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </p>
          )}
        </div>
      )}
    </div>
  );
};
