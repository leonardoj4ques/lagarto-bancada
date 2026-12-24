import { jsPDF } from 'jspdf';
import type { BatchFormState, CalculationResult } from '../types/infusion';
import {
  buildFruitsSummaryList,
  computeFruitWaterMl,
  formatPtDate,
  formatPtNumber,
  getExtractionModeLabel,
  parseLocaleNumber,
  resolveBrandName,
} from './infusionMath';

export type PdfExportMode = 'ficha' | 'rotulo';

export interface PdfExportOptions {
  brandName?: string;
  statusLabel?: string;
  mode?: PdfExportMode;
}

/**
 * Sanitizes a text segment for safe, clean cross-platform PDF filenames.
 * Removes diacritics, replaces separators/spaces with hyphens, and trims edges.
 */
function sanitizeFilenameSegment(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\/\\]+/g, '-')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Builds a clean automatic PDF filename:
 * e.g. "LAGARTO_Gin-de-Pitanga_02-26.pdf" or "Bar-do-Ze_Butia-com-Gengibre_11-26_Rotulo.pdf"
 */
export function buildPdfFilename(params: {
  brandName?: string;
  recipeName?: string;
  batchCode?: string;
  mode?: PdfExportMode;
}): string {
  const brand = sanitizeFilenameSegment(resolveBrandName(params.brandName)) || 'LAGARTO';
  const recipe = sanitizeFilenameSegment(params.recipeName ?? '');
  const code = sanitizeFilenameSegment(params.batchCode ?? '');
  const mode = params.mode ?? 'ficha';

  const parts: string[] = [brand];
  if (recipe) {
    parts.push(recipe);
  }
  if (code) {
    parts.push(recipe ? code : `Lote-${code}`);
  }
  if (!recipe && !code) {
    parts.push(mode === 'rotulo' ? 'Rotulo-Fisico' : 'Ficha-Tecnica');
  } else if (mode === 'rotulo') {
    parts.push('Rotulo');
  }

  return `${parts.join('_')}.pdf`;
}

/**
 * Normalizes rare Unicode punctuation into WinAnsi-safe equivalents while
 * preserving all Brazilian Portuguese accented characters (á, à, â, ã, é, ê, í, ó, ô, õ, ú, ç).
 */
function toPdfSafeText(text: string): string {
  return text
    .replace(/—/g, '-')
    .replace(/–/g, '-')
    .replace(/≈/g, '~')
    .replace(/•/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"');
}

/**
 * Detects whether the app is running inside an embedded iframe (such as a sandboxed preview),
 * where window.print() is typically restricted.
 */
export function isRunningInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top || window.frameElement !== null;
  } catch {
    return true;
  }
}

/**
 * Checks whether direct browser printing via window.print() should be offered.
 */
export function canUseDirectPrint(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.print !== 'function') return false;
  return !isRunningInIframe();
}

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN_X = 16;
const MARGIN_TOP = 11;
const MARGIN_BOTTOM = 14;
const CONTENT_W = PAGE_W - MARGIN_X * 2; // 178 mm

const INK_PRIMARY: [number, number, number] = [17, 17, 17];
const INK_SECONDARY: [number, number, number] = [74, 74, 74];
const RULE_MUTED: [number, number, number] = [196, 191, 182];
const FILL_SUBTLE: [number, number, number] = [246, 244, 240];

function drawPageFooters(doc: jsPDF, brand: string, subtitle: string) {
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i += 1) {
    doc.setPage(i);
    const footerY = PAGE_H - 10;
    doc.setDrawColor(...RULE_MUTED);
    doc.setLineWidth(0.25);
    doc.line(MARGIN_X, footerY - 4, PAGE_W - MARGIN_X, footerY - 4);

    doc.setFont('courier', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...INK_SECONDARY);
    doc.text(toPdfSafeText(`${brand} · ${subtitle}`), MARGIN_X, footerY);
    doc.text(`Página ${i} de ${pageCount}`, PAGE_W - MARGIN_X, footerY, { align: 'right' });
  }
}

/**
 * Generates an A4 black-and-white editorial technical sheet or physical label PDF using jsPDF.
 * 100% deterministic, client-side, and offline.
 */
export function createInfusionPdfDocument(
  form: BatchFormState,
  result: CalculationResult,
  options?: PdfExportOptions
): jsPDF {
  const mode: PdfExportMode = options?.mode ?? 'ficha';
  const brand = resolveBrandName(options?.brandName);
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

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  doc.setProperties({
    title: toPdfSafeText(
      `${brand} - ${recipeName || `Lote ${lote}`} (${mode === 'rotulo' ? 'Rótulo Físico' : 'Ficha Técnica'})`
    ),
    subject: 'Ficha técnica de infusão alcoólica',
    creator: 'LAGARTO | Calculadora de Infusões',
  });

  if (mode === 'rotulo') {
    renderPhysicalLabelPdf(doc, {
      form,
      result,
      brand,
      recipeName,
      lote,
      procedencia,
      inicio,
      maceracao,
      coarPrevisto,
      frascoUtil,
      statusLabel: options?.statusLabel,
    });
    drawPageFooters(doc, brand, 'Rótulo Físico de Bancada');
    return doc;
  }

  // `y` ALWAYS tracks the top edge (topY) of the next layout block.
  let y = MARGIN_TOP;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > PAGE_H - MARGIN_BOTTOM) {
      doc.addPage();
      y = MARGIN_TOP;
    }
  };

  const drawSectionHeading = (title: string) => {
    const gapAbove = 2.6;
    const headingBlockH = 5.1;
    ensureSpace(gapAbove + headingBlockH + 6.5);
    const topY = y + gapAbove;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...INK_PRIMARY);
    doc.text(toPdfSafeText(title.toUpperCase()), MARGIN_X, topY + 3.5);

    doc.setDrawColor(...INK_PRIMARY);
    doc.setLineWidth(0.42);
    doc.line(MARGIN_X, topY + headingBlockH, PAGE_W - MARGIN_X, topY + headingBlockH);

    y = topY + headingBlockH;
  };

  const drawSubHeading = (title: string) => {
    const gapAbove = 1.6;
    const subBlockH = 4.3;
    ensureSpace(gapAbove + subBlockH + 6.3);
    const topY = y + gapAbove;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...INK_SECONDARY);
    doc.text(toPdfSafeText(title.toUpperCase()), MARGIN_X, topY + 3.3);

    y = topY + subBlockH;
  };

  const drawKeyValueRow = (label: string, value: string, opts?: { boldValue?: boolean }) => {
    const labelWidth = 64;
    const valueWidth = CONTENT_W - labelWidth - 4;
    const lineStep = 3.7;
    const baselineOffset = 4.1; // Clean breathing gap below previous rule
    const bottomPad = 2.2; // >= 2.2 mm below last baseline so descenders (g, p, ç) stay clear of the rule

    doc.setFont('courier', 'normal');
    doc.setFontSize(8.5);
    const wrappedLabel = doc.splitTextToSize(toPdfSafeText(label), labelWidth) as string[];

    doc.setFont('courier', opts?.boldValue ? 'bold' : 'normal');
    doc.setFontSize(8.5);
    const wrappedVal = doc.splitTextToSize(toPdfSafeText(value), valueWidth) as string[];

    const lineCount = Math.max(wrappedLabel.length, wrappedVal.length, 1);
    const rowHeight = Math.max(6.3, baselineOffset + (lineCount - 1) * lineStep + bottomPad);
    ensureSpace(rowHeight);

    const topY = y;
    const firstBaselineY = topY + baselineOffset;

    doc.setFont('courier', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...INK_SECONDARY);
    wrappedLabel.forEach((line, idx) => {
      doc.text(line, MARGIN_X, firstBaselineY + idx * lineStep);
    });

    doc.setFont('courier', opts?.boldValue ? 'bold' : 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...INK_PRIMARY);
    wrappedVal.forEach((line, idx) => {
      doc.text(line, PAGE_W - MARGIN_X, firstBaselineY + idx * lineStep, { align: 'right' });
    });

    // Draw muted horizontal rule strictly on the bottom edge of the block
    doc.setDrawColor(...RULE_MUTED);
    doc.setLineWidth(0.18);
    doc.line(MARGIN_X, topY + rowHeight, PAGE_W - MARGIN_X, topY + rowHeight);

    y = topY + rowHeight;
  };

  // --- MASTHEAD ---
  doc.setDrawColor(...INK_PRIMARY);
  doc.setLineWidth(0.85);
  doc.line(MARGIN_X, y, PAGE_W - MARGIN_X, y);
  y += 1.0;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(...INK_PRIMARY);
  doc.text(toPdfSafeText(brand.toUpperCase()), MARGIN_X, y + 5.0);

  doc.setFont('courier', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...INK_SECONDARY);
  doc.text('FICHA TÉCNICA DE INFUSÃO', PAGE_W - MARGIN_X, y + 4.8, { align: 'right' });
  y += 7.0;

  if (recipeName) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15.5);
    doc.setTextColor(...INK_PRIMARY);
    const wrappedRecipe = doc.splitTextToSize(
      toPdfSafeText(recipeName.toUpperCase()),
      CONTENT_W
    ) as string[];
    wrappedRecipe.forEach((line, idx) => {
      doc.text(line, MARGIN_X, y + 4.5 + idx * 5.8);
    });
    y += 4.5 + (wrappedRecipe.length - 1) * 5.8 + 2.4;
  }

  const metaParts: string[] = [`Lote ${lote}`];
  if (options?.statusLabel) metaParts.push(options.statusLabel);
  if (inicio !== '—') metaParts.push(`Início ${inicio}`);
  if (coarPrevisto !== '-') metaParts.push(`Coar ${coarPrevisto}`);

  doc.setFont('courier', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...INK_SECONDARY);
  doc.text(toPdfSafeText(metaParts.join(' · ')), MARGIN_X, y + 2.6);
  y += 4.8;

  doc.setDrawColor(...INK_PRIMARY);
  doc.setLineWidth(0.35);
  doc.line(MARGIN_X, y, PAGE_W - MARGIN_X, y);
  y += 3.2;

  // --- 3-INDICATOR SUMMARY STRIP ---
  const kpiH = 15.5;
  ensureSpace(kpiH + 2);
  const kpiTopY = y;
  doc.setFillColor(...FILL_SUBTLE);
  doc.setDrawColor(...INK_PRIMARY);
  doc.setLineWidth(0.35);
  doc.rect(MARGIN_X, kpiTopY, CONTENT_W, kpiH, 'FD');

  const colW = CONTENT_W / 3;
  doc.setDrawColor(...RULE_MUTED);
  doc.setLineWidth(0.25);
  doc.line(MARGIN_X + colW, kpiTopY + 2.0, MARGIN_X + colW, kpiTopY + kpiH - 2.0);
  doc.line(MARGIN_X + colW * 2, kpiTopY + 2.0, MARGIN_X + colW * 2, kpiTopY + kpiH - 2.0);

  const kpis = [
    {
      label: 'TEOR ESTIMADO',
      value: result.hasValidVolume ? `${formatPtNumber(result.estimatedAbv, 1)}% vol.` : '-',
      sub: result.hasValidVolume ? `rótulo ~${result.roundedAbv}% vol.` : 'sem volume',
    },
    {
      label: 'DULÇOR ADICIONADO',
      value: result.hasValidVolume ? `${formatPtNumber(result.addedSweetnessGPerL, 0)} g/L` : '-',
      sub: result.hasValidVolume ? result.sweetnessProfile : '-',
    },
    {
      label: 'VOLUME TEÓRICO',
      value: result.hasValidVolume ? `${formatPtNumber(result.theoreticalTotalMl, 0)} ml` : '-',
      sub: result.hasValidVolume ? `etanol ${formatPtNumber(result.pureAlcoholMl, 1)} ml` : '-',
    },
  ];

  kpis.forEach((kpi, idx) => {
    const x = MARGIN_X + idx * colW + 4;
    doc.setFont('courier', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...INK_SECONDARY);
    doc.text(toPdfSafeText(kpi.label), x, kpiTopY + 4.1);

    doc.setFont('courier', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...INK_PRIMARY);
    doc.text(toPdfSafeText(kpi.value), x, kpiTopY + 9.4);

    doc.setFont('courier', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...INK_SECONDARY);
    const subLines = doc.splitTextToSize(toPdfSafeText(kpi.sub), colW - 7) as string[];
    doc.text(subLines[0] ?? '', x, kpiTopY + 13.4);
  });

  y = kpiTopY + kpiH + 1.0;

  // --- 01. IDENTIFICAÇÃO ---
  drawSectionHeading('01. Identificação');
  if (recipeName) {
    drawKeyValueRow('Nome da receita', recipeName, { boldValue: true });
  }
  drawKeyValueRow('Código do lote', lote, { boldValue: true });
  if (options?.statusLabel) {
    drawKeyValueRow('Status', options.statusLabel, { boldValue: true });
  }
  drawKeyValueRow('Procedência', procedencia);
  drawKeyValueRow('Data de início', inicio);
  drawKeyValueRow('Tempo de maceração', maceracao);
  drawKeyValueRow('Data prevista para coar', coarPrevisto, { boldValue: true });
  drawKeyValueRow('Volume útil do frasco', frascoUtil);

  if (form.benchNotes && form.benchNotes.trim()) {
    const notesText = toPdfSafeText(form.benchNotes.trim());
    doc.setFont('courier', 'normal');
    doc.setFontSize(8.5);
    const noteLines = doc.splitTextToSize(notesText, CONTENT_W - 8) as string[];
    const noteLineStep = 4.0;
    const noteHeaderBaseline = 4.8;
    const noteFirstBaseline = 9.4;
    const noteBottomPad = 2.8;
    const boxH = noteFirstBaseline + (noteLines.length - 1) * noteLineStep + noteBottomPad;

    ensureSpace(boxH + 3.0);
    const topY = y + 2.4;

    doc.setFillColor(...FILL_SUBTLE);
    doc.setDrawColor(...RULE_MUTED);
    doc.setLineWidth(0.25);
    doc.rect(MARGIN_X, topY, CONTENT_W, boxH, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...INK_SECONDARY);
    doc.text('NOTAS DE BANCADA', MARGIN_X + 4, topY + noteHeaderBaseline);

    doc.setFont('courier', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...INK_PRIMARY);
    noteLines.forEach((line, idx) => {
      doc.text(line, MARGIN_X + 4, topY + noteFirstBaseline + idx * noteLineStep);
    });

    y = topY + boxH + 1.0;
  }

  // --- 02. RECEITA (ENTRADAS) ---
  drawSectionHeading('02. Receita (Entradas)');

  drawSubHeading('Bases e Líquidos');
  if (form.liquids.length === 0) {
    ensureSpace(6.0);
    doc.setFont('courier', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...INK_SECONDARY);
    doc.text('Nenhuma base ou líquido adicionado.', MARGIN_X, y + 4.0);
    y += 6.2;
  } else {
    form.liquids.forEach((l) => {
      const vol = parseLocaleNumber(l.volumeMl);
      const abv = parseLocaleNumber(l.abvPercent);
      const sug = parseLocaleNumber(l.sugarGPerMl);
      const volNum = vol !== null && !Number.isNaN(vol) && vol >= 0 ? vol : 0;
      const abvNum = abv !== null && !Number.isNaN(abv) && abv >= 0 ? abv : 0;
      const sugNum = sug !== null && !Number.isNaN(sug) && sug > 0 ? sug : 0;

      const rightText =
        sugNum > 0
          ? `${formatPtNumber(volNum, 0)} ml · ${formatPtNumber(abvNum, abvNum % 1 === 0 ? 0 : 1)}% vol. · açúcar ${formatPtNumber(sugNum, 2)} g/ml (+${formatPtNumber(volNum * sugNum, 1)} g)`
          : `${formatPtNumber(volNum, 0)} ml · ${formatPtNumber(abvNum, abvNum % 1 === 0 ? 0 : 1)}% vol.`;

      drawKeyValueRow(l.name.trim() || 'Base sem nome', rightText);
    });
  }

  drawSubHeading('Frutas e Botânicos');
  if (form.fruits.length === 0) {
    ensureSpace(6.0);
    doc.setFont('courier', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...INK_SECONDARY);
    doc.text('Nenhuma fruta ou botânico adicionado.', MARGIN_X, y + 4.0);
    y += 6.2;
  } else {
    form.fruits.forEach((f) => {
      const w = parseLocaleNumber(f.weightG);
      const p =
        f.usablePulpPercent === '' || f.usablePulpPercent === undefined
          ? 100
          : parseLocaleNumber(f.usablePulpPercent);
      const m = parseLocaleNumber(f.moisturePercent);
      const wNum = w !== null && !Number.isNaN(w) && w >= 0 ? w : 0;
      const pNum = p !== null && !Number.isNaN(p) && p >= 0 ? p : 100;
      const mNum = m !== null && !Number.isNaN(m) && m >= 0 ? m : 0;
      const waterMl = computeFruitWaterMl(f);
      const modeLabel = getExtractionModeLabel(f.extractionMode, f.extractionFactorPercent);

      const headerLine = `${f.name.trim() || 'Botânico'} (${formatPtNumber(wNum, 0)} g)`;
      const detailLine = toPdfSafeText(
        `Polpa útil ${formatPtNumber(pNum, 0)}% · Umidade ${formatPtNumber(mNum, 0)}% · ${modeLabel} · Água cedida +${formatPtNumber(waterMl, 1)} ml`
      );

      doc.setFont('courier', 'normal');
      doc.setFontSize(8);
      const wrappedDetail = doc.splitTextToSize(detailLine, CONTENT_W) as string[];
      const titleBaseline = 4.3;
      const detailFirstBaseline = 8.2;
      const detailStep = 3.7;
      const bottomPad = 2.4;
      const blockH = detailFirstBaseline + (wrappedDetail.length - 1) * detailStep + bottomPad;

      ensureSpace(blockH);
      const topY = y;

      doc.setFont('courier', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(...INK_PRIMARY);
      doc.text(toPdfSafeText(headerLine), MARGIN_X, topY + titleBaseline);

      doc.setFont('courier', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...INK_SECONDARY);
      wrappedDetail.forEach((line, idx) => {
        doc.text(line, MARGIN_X, topY + detailFirstBaseline + idx * detailStep);
      });

      doc.setDrawColor(...RULE_MUTED);
      doc.setLineWidth(0.18);
      doc.line(MARGIN_X, topY + blockH, PAGE_W - MARGIN_X, topY + blockH);

      y = topY + blockH;
    });
  }

  y += 0.6;
  drawKeyValueRow(
    'Açúcar sólido adicionado',
    `${formatPtNumber(result.solidSugarGrams, 0)} g (deslocamento +${formatPtNumber(result.sugarVolumeMl, 1)} ml)`
  );

  // --- 03. RESULTADOS E BALANÇO ---
  drawSectionHeading('03. Resultados e Balanço de Volume');
  drawKeyValueRow(
    'Teor alcoólico estimado',
    result.hasValidVolume
      ? `${formatPtNumber(result.estimatedAbv, 1)}% vol. (rótulo ~${result.roundedAbv}% vol.)`
      : '-',
    { boldValue: true }
  );
  drawKeyValueRow(
    'Dulçor adicionado',
    result.hasValidVolume
      ? `${formatPtNumber(result.addedSweetnessGPerL, 0)} g/L · ${result.sweetnessProfile} (${formatPtNumber(result.totalAddedSugarGrams, 1)} g totais)`
      : '-',
    { boldValue: true }
  );
  drawKeyValueRow('Álcool puro (etanol)', `${formatPtNumber(result.pureAlcoholMl, 1)} ml`);
  drawKeyValueRow('Líquidos base', `${formatPtNumber(result.baseLiquidsMl, 1)} ml`);
  drawKeyValueRow('Água estimada das frutas', `${formatPtNumber(result.fruitWaterMl, 1)} ml`);
  drawKeyValueRow('Volume do açúcar sólido', `${formatPtNumber(result.sugarVolumeMl, 1)} ml`);
  drawKeyValueRow('Volume teórico total', `${formatPtNumber(result.theoreticalTotalMl, 1)} ml`, {
    boldValue: true,
  });

  // --- 04. FILTRAGEM E ENVASE (when filled) ---
  if (result.yieldStats) {
    const yStats = result.yieldStats;
    drawSectionHeading('04. Filtragem Real e Envase');
    drawKeyValueRow(
      'Volume real recuperado',
      `${formatPtNumber(yStats.recoveredVolumeMl, 0)} ml`,
      { boldValue: true }
    );
    drawKeyValueRow(
      'Perda retida no bagaço',
      yStats.exceedsTheoretical
        ? 'Volume recuperado acima do teórico'
        : `${formatPtNumber(yStats.pomaceLossMl, 1)} ml (${formatPtNumber(yStats.pomaceLossPercent, 1)}%)`
    );
    if (yStats.bottleVolumeMl > 0) {
      drawKeyValueRow(
        `Frascos completos (${formatPtNumber(yStats.bottleVolumeMl, 0)} ml)`,
        `${yStats.fullBottles} ${yStats.fullBottles === 1 ? 'frasco' : 'frascos'}`,
        { boldValue: true }
      );
      drawKeyValueRow('Sobra após envase', `${formatPtNumber(yStats.remainderMl, 0)} ml`);
    }
  }

  // --- TECHNICAL DISCLAIMER ---
  doc.setFont('courier', 'normal');
  doc.setFontSize(7.5);
  const disclaimer = toPdfSafeText(
    'Estimativa determinística por balanço de volume (deslocamento do açúcar sólido: 0,62 ml/g). O dulçor considera apenas açúcar sólido e xaropes adicionados. Não substitui análise físico-química oficial.'
  );
  const discLines = doc.splitTextToSize(disclaimer, CONTENT_W) as string[];
  const discH = discLines.length * 3.4 + 2.5;
  ensureSpace(discH);

  const discTopY = y + 2.0;
  doc.setTextColor(...INK_SECONDARY);
  discLines.forEach((line, idx) => {
    doc.text(line, MARGIN_X, discTopY + 2.8 + idx * 3.4);
  });

  drawPageFooters(doc, brand, 'Ficha Técnica de Infusão');
  return doc;
}

function renderPhysicalLabelPdf(
  doc: jsPDF,
  ctx: {
    form: BatchFormState;
    result: CalculationResult;
    brand: string;
    recipeName: string;
    lote: string;
    procedencia: string;
    inicio: string;
    maceracao: string;
    coarPrevisto: string;
    frascoUtil: string;
    statusLabel?: string;
  }
) {
  const {
    form,
    result,
    brand,
    recipeName,
    lote,
    procedencia,
    inicio,
    maceracao,
    coarPrevisto,
    frascoUtil,
    statusLabel,
  } = ctx;

  const fruitsSummary = buildFruitsSummaryList(form);
  const preparo = maceracao !== 'Não informada' ? `${inicio} · ${maceracao}` : inicio;
  const abvText = result.hasValidVolume
    ? `${formatPtNumber(result.estimatedAbv, 1)}% vol. (rótulo ~${result.roundedAbv}% vol.)`
    : '-';
  const sweetnessText = result.hasValidVolume
    ? `${formatPtNumber(result.addedSweetnessGPerL, 0)} g/L (${result.sweetnessProfile})`
    : '-';

  // Page header
  let y = MARGIN_TOP;
  doc.setFont('courier', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...INK_SECONDARY);
  doc.text(
    toPdfSafeText(`${brand.toUpperCase()} · RÓTULO FÍSICO PARA POTE / FRASCO`),
    MARGIN_X,
    y + 3.5
  );
  y += 8;

  // Card frame (compute rows top-down with consistent block geometry)
  const cardX = MARGIN_X;
  const cardW = CONTENT_W;
  const padX = 8;
  const innerW = cardW - padX * 2;
  const cardStartY = y;

  let cy = cardStartY + 5;

  doc.setFont('courier', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...INK_SECONDARY);
  doc.text(toPdfSafeText(`${brand.toUpperCase()} · RÓTULO FÍSICO`), cardX + padX, cy + 3.5);
  if (statusLabel) {
    doc.text(toPdfSafeText(statusLabel.toUpperCase()), cardX + cardW - padX, cy + 3.5, {
      align: 'right',
    });
  }
  cy += 6.5;

  if (recipeName) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(17);
    doc.setTextColor(...INK_PRIMARY);
    const titleLines = doc.splitTextToSize(
      toPdfSafeText(recipeName.toUpperCase()),
      innerW
    ) as string[];
    titleLines.forEach((line, idx) => {
      doc.text(line, cardX + padX, cy + 5.2 + idx * 6.4);
    });
    cy += 5.2 + (titleLines.length - 1) * 6.4 + 2.8;
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.setTextColor(...INK_PRIMARY);
    doc.text(toPdfSafeText(`LOTE ${lote}`), cardX + padX, cy + 4.8);
    cy += 7.4;
  }

  doc.setDrawColor(...INK_PRIMARY);
  doc.setLineWidth(0.5);
  doc.line(cardX + padX, cy, cardX + cardW - padX, cy);

  const rows: { label: string; value: string; bold?: boolean }[] = [
    { label: 'Lote', value: lote, bold: true },
    { label: 'Frutas / Botânicos', value: fruitsSummary },
    { label: 'Procedência', value: procedencia },
    { label: 'Coleta / Preparo', value: preparo },
    { label: 'Prev. para coar', value: coarPrevisto, bold: true },
    { label: 'Volume por pote', value: frascoUtil },
    { label: 'Teor alc. estimado', value: abvText, bold: true },
    { label: 'Dulçor adicionado', value: sweetnessText },
  ];

  if (result.yieldStats) {
    const ys = result.yieldStats;
    const yieldVal =
      ys.bottleVolumeMl > 0
        ? `${formatPtNumber(ys.recoveredVolumeMl, 0)} ml (${ys.fullBottles} ${
            ys.fullBottles === 1 ? 'frasco' : 'frascos'
          } de ${formatPtNumber(ys.bottleVolumeMl, 0)} ml + ${formatPtNumber(ys.remainderMl, 0)} ml sobra)`
        : `${formatPtNumber(ys.recoveredVolumeMl, 0)} ml`;
    rows.push({ label: 'Rendimento real', value: yieldVal, bold: true });
  }

  const labelBaselineOffset = 4.9;
  const labelLineStep = 4.3;
  const labelBottomPad = 2.6;

  rows.forEach((row, idx) => {
    const valWidth = innerW - 50;
    doc.setFont('courier', row.bold ? 'bold' : 'normal');
    doc.setFontSize(9.5);
    const wrapped = doc.splitTextToSize(toPdfSafeText(row.value), valWidth) as string[];
    const rh = Math.max(7.5, labelBaselineOffset + (wrapped.length - 1) * labelLineStep + labelBottomPad);

    const topY = cy;
    const baseY = topY + labelBaselineOffset;

    doc.setFont('courier', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...INK_SECONDARY);
    doc.text(toPdfSafeText(row.label), cardX + padX, baseY);

    doc.setFont('courier', row.bold ? 'bold' : 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...INK_PRIMARY);
    wrapped.forEach((line, lIdx) => {
      doc.text(line, cardX + cardW - padX, baseY + lIdx * labelLineStep, { align: 'right' });
    });

    cy = topY + rh;
    if (idx < rows.length - 1 || (form.benchNotes && form.benchNotes.trim())) {
      doc.setDrawColor(...RULE_MUTED);
      doc.setLineWidth(0.2);
      doc.line(cardX + padX, cy, cardX + cardW - padX, cy);
    }
  });

  if (form.benchNotes && form.benchNotes.trim()) {
    const topY = cy;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...INK_SECONDARY);
    doc.text('NOTAS DE BANCADA', cardX + padX, topY + 5.0);

    doc.setFont('courier', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...INK_PRIMARY);
    const noteLines = doc.splitTextToSize(toPdfSafeText(form.benchNotes.trim()), innerW) as string[];
    noteLines.forEach((line, idx) => {
      doc.text(line, cardX + padX, topY + 9.6 + idx * 4.3);
    });
    cy = topY + 9.6 + (noteLines.length - 1) * 4.3 + 2.8;
  }

  const cardH = cy - cardStartY + 4;
  doc.setDrawColor(...INK_PRIMARY);
  doc.setLineWidth(0.6);
  doc.rect(cardX, cardStartY, cardW, cardH, 'S');
}

/**
 * Generates and triggers a direct client-side download of the A4 PDF file.
 * Works reliably inside sandboxed iframes, mobile browsers, and offline PWAs.
 */
export function downloadInfusionPdf(
  form: BatchFormState,
  result: CalculationResult,
  options?: PdfExportOptions
): string {
  const mode: PdfExportMode = options?.mode ?? 'ficha';
  const filename = buildPdfFilename({
    brandName: options?.brandName,
    recipeName: form.recipeName,
    batchCode: form.batchCode,
    mode,
  });

  const doc = createInfusionPdfDocument(form, result, { ...options, mode });

  try {
    const blob = doc.output('blob');
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  } catch {
    doc.save(filename);
  }

  return filename;
}
