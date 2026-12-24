import React from 'react';
import type { BatchFormState, CalculationResult } from '../types/infusion';
import {
  computeFruitWaterMl,
  formatPtDate,
  formatPtNumber,
  getExtractionModeLabel,
  parseLocaleNumber,
  resolveBrandName,
} from '../utils/infusionMath';
import { LagartoMark } from './LagartoMark';

interface CompleteSheetContentProps {
  form: BatchFormState;
  result: CalculationResult;
  brandName?: string;
  statusLabel?: string;
  variant?: 'compact' | 'print';
  hideTestId?: boolean;
}

export const CompleteSheetContent: React.FC<CompleteSheetContentProps> = ({
  form,
  result,
  brandName,
  statusLabel,
  variant = 'compact',
  hideTestId = false,
}) => {
  const isPrint = variant === 'print';

  const brand = resolveBrandName(brandName);
  const recipeName = (form.recipeName ?? '').trim();
  const lote = form.batchCode.trim() || 'Sem código';
  const procedencia = form.origin.trim() || 'Não informada';
  const inicio = formatPtDate(form.startDate);
  const diasParsed = parseLocaleNumber(form.macerationDays);
  const maceracao =
    diasParsed !== null && !Number.isNaN(diasParsed) && diasParsed >= 0
      ? `${formatPtNumber(diasParsed, 0)} dias`
      : 'Não informada';
  const coarPrevisto = result.predictedFilterDateIso
    ? formatPtDate(result.predictedFilterDateIso)
    : '-';
  const bottleParsed = parseLocaleNumber(form.bottleVolumeMl);
  const frascoUtil =
    bottleParsed !== null && !Number.isNaN(bottleParsed) && bottleParsed > 0
      ? `${formatPtNumber(bottleParsed, 0)} ml`
      : '-';

  const kvRowClass = isPrint
    ? 'flex items-baseline justify-between gap-4 py-1.5 border-b border-dashed border-[#D5D0C6] last:border-b-0'
    : 'flex items-baseline justify-between gap-4 py-1.5 border-b border-dashed border-hairline last:border-b-0';

  const sectionHeadingClass = isPrint
    ? 'font-display text-lg font-bold uppercase tracking-[0.04em] text-[#111111] pb-1 border-b border-[#111111]'
    : 'font-display text-base font-bold uppercase tracking-[0.04em] text-ink pb-1 border-b border-strong';

  const mutedClass = isPrint ? 'text-[#4A4A4A]' : 'text-muted';
  const inkClass = isPrint ? 'text-[#111111]' : 'text-ink';

  return (
    <div
      data-testid={
        hideTestId ? undefined : isPrint ? 'complete-sheet-print' : 'complete-sheet-content'
      }
      className={`font-mono tabular-nums ${inkClass} ${
        isPrint ? 'text-[13px] leading-relaxed space-y-6' : 'text-xs leading-relaxed space-y-5'
      }`}
    >
      {/* Compact Screen Masthead */}
      {!isPrint && (
        <div className="pb-3 border-b border-hairline space-y-1">
          <p className="text-[11px] font-mono uppercase tracking-[0.08em] text-accent font-semibold">
            {brand} · Ficha Técnica
          </p>
          {recipeName && (
            <h3 className="font-display text-xl font-bold uppercase tracking-[0.03em] text-ink leading-tight break-words">
              {recipeName}
            </h3>
          )}
        </div>
      )}

      {/* Formal A4 Laboratory Masthead (print output only) */}
      {isPrint && (
        <div className="flex items-start justify-between gap-4 pb-4 border-b-2 border-[#111111]">
          <div className="flex items-center gap-3 min-w-0">
            <LagartoMark className="w-9 h-9 text-[#111111] shrink-0" />
            <div className="min-w-0">
              <p className="font-display text-2xl font-extrabold uppercase tracking-[0.06em] text-[#111111] leading-none break-words">
                {brand}
              </p>
              {recipeName ? (
                <p className="mt-1 font-display text-lg font-bold uppercase tracking-[0.03em] text-[#111111] leading-tight break-words">
                  {recipeName}
                </p>
              ) : (
                <p className="mt-1 font-sans text-xs text-[#4A4A4A]">
                  Ficha Técnica Completa de Infusão Artesanal
                </p>
              )}
            </div>
          </div>
          <div className="text-right shrink-0">
            <p className="text-xs text-[#4A4A4A]">Lote</p>
            <p className="text-lg font-bold text-[#111111]">{lote}</p>
            {statusLabel && <p className="text-xs text-[#4A4A4A]">Status: {statusLabel}</p>}
          </div>
        </div>
      )}

      {/* 01. IDENTIFICAÇÃO */}
      <section aria-label="Identificação da ficha" className="space-y-1">
        <h4 className={sectionHeadingClass}>01. Identificação</h4>
        <div>
          {recipeName && (
            <div className={kvRowClass}>
              <span className={`${mutedClass} shrink-0`}>Nome da receita</span>
              <span className="font-bold text-right break-words min-w-0">{recipeName}</span>
            </div>
          )}
          <div className={kvRowClass}>
            <span className={`${mutedClass} shrink-0`}>Código do lote</span>
            <span className="font-bold text-right break-words min-w-0">{lote}</span>
          </div>
          {statusLabel && (
            <div className={kvRowClass}>
              <span className={`${mutedClass} shrink-0`}>Status</span>
              <span className="font-bold text-right">{statusLabel}</span>
            </div>
          )}
          <div className={kvRowClass}>
            <span className={`${mutedClass} shrink-0`}>Procedência</span>
            <span className="text-right break-words min-w-0">{procedencia}</span>
          </div>
          <div className={kvRowClass}>
            <span className={`${mutedClass} shrink-0`}>Data de início</span>
            <span className="text-right">{inicio}</span>
          </div>
          <div className={kvRowClass}>
            <span className={`${mutedClass} shrink-0`}>Maceração</span>
            <span className="text-right">{maceracao}</span>
          </div>
          <div className={kvRowClass}>
            <span className={`${mutedClass} shrink-0`}>Prev. para coar</span>
            <span className="font-bold text-right">{coarPrevisto}</span>
          </div>
          <div className={kvRowClass}>
            <span className={`${mutedClass} shrink-0`}>Frasco útil</span>
            <span className="text-right">{frascoUtil}</span>
          </div>
        </div>

        {form.benchNotes && form.benchNotes.trim() && (
          <div className="pt-2">
            <p
              className={`font-sans text-[11px] font-semibold uppercase tracking-[0.06em] ${mutedClass}`}
            >
              Notas de bancada
            </p>
            <p className={`mt-1 ${inkClass} whitespace-pre-wrap break-words`}>
              {form.benchNotes.trim()}
            </p>
          </div>
        )}
      </section>

      {/* 02. RECEITA (ENTRADAS) */}
      <section aria-label="Receita e entradas" className="space-y-3">
        <h4 className={sectionHeadingClass}>02. Receita (Entradas)</h4>

        {/* Bases e Líquidos */}
        <div className="space-y-1.5">
          <p
            className={`font-sans text-[11px] font-semibold uppercase tracking-[0.06em] ${mutedClass}`}
          >
            Bases e Líquidos
          </p>
          {form.liquids.length === 0 ? (
            <p className={mutedClass}>Nenhum líquido informado.</p>
          ) : (
            <ul
              className={`divide-y divide-dashed ${
                isPrint ? 'divide-[#D5D0C6]' : 'divide-hairline'
              }`}
            >
              {form.liquids.map((liq, idx) => {
                const name = liq.name.trim() || `Líquido ${idx + 1}`;
                const vol = parseLocaleNumber(liq.volumeMl);
                const abv = parseLocaleNumber(liq.abvPercent);
                const sug = parseLocaleNumber(liq.sugarGPerMl ?? '0');
                const safeVol = vol !== null && !Number.isNaN(vol) ? vol : 0;
                const safeAbv = abv !== null && !Number.isNaN(abv) ? abv : 0;
                const hasSugar = sug !== null && !Number.isNaN(sug) && sug > 0;
                const syrupSugarG = hasSugar && safeVol > 0 ? safeVol * sug : 0;

                return (
                  <li key={liq.id} className="py-1.5 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                      <span className={`font-bold ${inkClass} break-words`}>{name}</span>
                      <span className="whitespace-nowrap">
                        {formatPtNumber(safeVol, safeVol % 1 === 0 ? 0 : 1)} ml ·{' '}
                        {formatPtNumber(safeAbv, safeAbv % 1 === 0 ? 0 : 1)}% vol.
                      </span>
                    </div>
                    {hasSugar && (
                      <p className={`${mutedClass} text-[11px]`}>
                        Açúcar dissolvido: {formatPtNumber(sug, 2)} g/ml (+
                        {formatPtNumber(syrupSugarG, 1)} g)
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Frutas e Botânicos */}
        <div className={`space-y-1.5 pt-2 border-t ${isPrint ? 'border-[#EAE6DF]' : 'border-hairline'}`}>
          <p
            className={`font-sans text-[11px] font-semibold uppercase tracking-[0.06em] ${mutedClass}`}
          >
            Frutas e Botânicos
          </p>
          {form.fruits.length === 0 ? (
            <p className={mutedClass}>Nenhuma fruta ou botânico adicionado.</p>
          ) : (
            <ul
              className={`divide-y divide-dashed ${
                isPrint ? 'divide-[#D5D0C6]' : 'divide-hairline'
              }`}
            >
              {form.fruits.map((fruit, idx) => {
                const name = fruit.name.trim() || `Botânico ${idx + 1}`;
                const w = parseLocaleNumber(fruit.weightG);
                const p =
                  fruit.usablePulpPercent === ''
                    ? 100
                    : parseLocaleNumber(fruit.usablePulpPercent);
                const m = parseLocaleNumber(fruit.moisturePercent);
                const safeW = w !== null && !Number.isNaN(w) ? w : 0;
                const safeP = p !== null && !Number.isNaN(p) ? p : 100;
                const safeM = m !== null && !Number.isNaN(m) ? m : 0;
                const waterMl = computeFruitWaterMl(fruit);
                const modeLabel = getExtractionModeLabel(
                  fruit.extractionMode,
                  fruit.extractionFactorPercent
                );

                return (
                  <li key={fruit.id} className="py-1.5 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                      <span className={`font-bold ${inkClass} break-words`}>{name}</span>
                      <span className="whitespace-nowrap">
                        {formatPtNumber(safeW, safeW % 1 === 0 ? 0 : 1)} g · água +
                        {formatPtNumber(waterMl, 1)} ml
                      </span>
                    </div>
                    <p className={`${mutedClass} text-[11px] break-words`}>
                      Polpa útil {formatPtNumber(safeP, safeP % 1 === 0 ? 0 : 1)}% · Umidade{' '}
                      {formatPtNumber(safeM, safeM % 1 === 0 ? 0 : 1)}% · {modeLabel}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Açúcar Sólido */}
        <div
          className={`pt-2 border-t ${
            isPrint ? 'border-[#EAE6DF]' : 'border-hairline'
          } flex items-baseline justify-between gap-3`}
        >
          <span className={mutedClass}>Açúcar sólido</span>
          <span className="text-right">
            <span className="font-bold">
              {formatPtNumber(
                result.solidSugarGrams,
                result.solidSugarGrams % 1 === 0 ? 0 : 1
              )}{' '}
              g
            </span>{' '}
            <span className={mutedClass}>
              (+{formatPtNumber(result.sugarVolumeMl, 1)} ml)
            </span>
          </span>
        </div>
      </section>

      {/* 03. RESULTADOS E BALANÇO */}
      <section aria-label="Resultados e balanço de volume" className="space-y-1">
        <h4 className={sectionHeadingClass}>03. Resultados e Balanço</h4>
        {!isPrint && result.theoreticalTotalMl > 0 && (
          <div className="pt-2 pb-1 space-y-1" aria-label="Proporção do volume teórico">
            <div className="h-2 w-full rounded-full bg-subtle flex overflow-hidden">
              {result.baseLiquidsMl > 0 && (
                <div
                  style={{
                    width: `${(result.baseLiquidsMl / result.theoreticalTotalMl) * 100}%`,
                  }}
                  className="bg-accent h-full"
                />
              )}
              {result.fruitWaterMl > 0 && (
                <div
                  style={{
                    width: `${(result.fruitWaterMl / result.theoreticalTotalMl) * 100}%`,
                  }}
                  className="bg-botanic h-full"
                />
              )}
              {result.sugarVolumeMl > 0 && (
                <div
                  style={{
                    width: `${(result.sugarVolumeMl / result.theoreticalTotalMl) * 100}%`,
                  }}
                  className="bg-warn h-full"
                />
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] text-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-accent inline-block" aria-hidden="true" />
                Bases {formatPtNumber((result.baseLiquidsMl / result.theoreticalTotalMl) * 100, 0)}%
              </span>
              {result.fruitWaterMl > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-botanic inline-block" aria-hidden="true" />
                  Frutas {formatPtNumber((result.fruitWaterMl / result.theoreticalTotalMl) * 100, 0)}%
                </span>
              )}
              {result.sugarVolumeMl > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-warn inline-block" aria-hidden="true" />
                  Açúcar {formatPtNumber((result.sugarVolumeMl / result.theoreticalTotalMl) * 100, 0)}%
                </span>
              )}
            </div>
          </div>
        )}
        <div>
          <div className={kvRowClass}>
            <span className={`${mutedClass} shrink-0`}>Teor alc. estimado</span>
            <span className={`font-bold text-right ${isPrint ? '' : 'text-accent'}`}>
              {result.hasValidVolume
                ? `${formatPtNumber(result.estimatedAbv, 1)}% vol. (~${result.roundedAbv}%)`
                : '-'}
            </span>
          </div>
          <div className={kvRowClass}>
            <span className={`${mutedClass} shrink-0`}>Dulçor adicionado</span>
            <span className="text-right">
              {result.hasValidVolume ? (
                <>
                  <span className="font-bold">
                    {formatPtNumber(result.addedSweetnessGPerL, 0)} g/L
                  </span>{' '}
                  <span className={mutedClass}>
                    · {result.sweetnessProfile} ({formatPtNumber(result.totalAddedSugarGrams, 1)} g)
                  </span>
                </>
              ) : (
                '-'
              )}
            </span>
          </div>
          <div className={kvRowClass}>
            <span className={`${mutedClass} shrink-0`}>Álcool puro (etanol)</span>
            <span className="font-bold text-right">
              {formatPtNumber(result.pureAlcoholMl, 1)} ml
            </span>
          </div>
          <div className={kvRowClass}>
            <span className={`${mutedClass} shrink-0`}>Líquidos base</span>
            <span className="text-right">{formatPtNumber(result.baseLiquidsMl, 1)} ml</span>
          </div>
          <div className={kvRowClass}>
            <span className={`${mutedClass} shrink-0`}>Água das frutas</span>
            <span className="text-right">{formatPtNumber(result.fruitWaterMl, 1)} ml</span>
          </div>
          <div className={kvRowClass}>
            <span className={`${mutedClass} shrink-0`}>Volume do açúcar</span>
            <span className="text-right">{formatPtNumber(result.sugarVolumeMl, 1)} ml</span>
          </div>
          <div className={kvRowClass}>
            <span className={`font-bold ${inkClass} shrink-0`}>Volume teórico total</span>
            <span className="font-bold text-right">
              {formatPtNumber(result.theoreticalTotalMl, 1)} ml
            </span>
          </div>
        </div>
      </section>

      {/* 04. FILTRAGEM E ENVASE */}
      {result.yieldStats && (
        <section aria-label="Filtragem e envase real" className="space-y-1">
          <h4 className={sectionHeadingClass}>04. Filtragem e Envase</h4>
          <div>
            <div className={kvRowClass}>
              <span className={`${mutedClass} shrink-0`}>Volume recuperado</span>
              <span className="font-bold text-right">
                {formatPtNumber(result.yieldStats.recoveredVolumeMl, 1)} ml
              </span>
            </div>
            <div className={kvRowClass}>
              <span className={`${mutedClass} shrink-0`}>Perda no bagaço</span>
              <span className="text-right">
                {formatPtNumber(result.yieldStats.pomaceLossMl, 1)} ml (
                {formatPtNumber(result.yieldStats.pomaceLossPercent, 1)}%)
              </span>
            </div>
            {result.yieldStats.bottleVolumeMl > 0 && (
              <>
                <div className={kvRowClass}>
                  <span className={`${mutedClass} shrink-0`}>
                    Frascos ({formatPtNumber(result.yieldStats.bottleVolumeMl, 0)} ml)
                  </span>
                  <span className="font-bold text-right">
                    {result.yieldStats.fullBottles}{' '}
                    {result.yieldStats.fullBottles === 1 ? 'frasco' : 'frascos'}
                  </span>
                </div>
                <div className={kvRowClass}>
                  <span className={`${mutedClass} shrink-0`}>Sobra após envase</span>
                  <span className="text-right">
                    {formatPtNumber(result.yieldStats.remainderMl, 1)} ml
                  </span>
                </div>
              </>
            )}
          </div>
        </section>
      )}

      {/* Laboratory Footnote & Print Sign-off (print output only) */}
      {isPrint && (
        <div className="pt-4 border-t border-[#111111] space-y-5 font-sans text-[11px] text-[#4A4A4A]">
          <p className="leading-relaxed">
            Estimativa determinística por balanço de volume para controle artesanal. Dulçor
            considera apenas açúcar sólido e xaropes adicionados (sem açúcar natural das frutas).
            Não substitui análise laboratorial oficial para fins regulatórios.
          </p>
          <div className="grid grid-cols-2 gap-8 pt-2 font-mono text-[11px] text-[#111111]">
            <div>
              <div className="border-b border-[#111111] h-6" />
              <p className="mt-1 text-[#4A4A4A]">Data da filtragem / envase</p>
            </div>
            <div>
              <div className="border-b border-[#111111] h-6" />
              <p className="mt-1 text-[#4A4A4A]">Responsável de bancada</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
