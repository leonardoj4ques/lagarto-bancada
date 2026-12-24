/**
 * Input masks and locale parsers for Brazilian currency (BRL) and batch codes (NN/AA).
 */

/**
 * Formats user input into a right-to-left Brazilian currency mask (e.g. "4800" -> "48,00",
 * "125050" -> "1.250,50"). Returns empty string when all digits are cleared or zero.
 */
export function maskBrlCurrencyInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 9);
  if (!digits) return '';
  const cents = Number.parseInt(digits, 10);
  if (!Number.isFinite(cents) || cents <= 0) return '';

  const reais = Math.floor(cents / 100);
  const centavos = String(cents % 100).padStart(2, '0');
  const reaisFormatted = reais.toLocaleString('pt-BR');
  return `${reaisFormatted},${centavos}`;
}

/**
 * Formats a numeric BRL value into the masked input display string (e.g. 48 -> "48,00").
 */
export function formatBrlInputFromNumber(value: number | undefined | null): string {
  if (value === undefined || value === null || !Number.isFinite(value) || value < 0) {
    return '';
  }
  const cents = Math.round(value * 100);
  if (cents <= 0) return '';
  const reais = Math.floor(cents / 100);
  const centavos = String(cents % 100).padStart(2, '0');
  return `${reais.toLocaleString('pt-BR')},${centavos}`;
}

/**
 * Parses a Brazilian currency string into a finite number, accepting masked values
 * ("1.250,50", "48,00", "R$ 48,50") as well as plain decimal values ("48.5", "48").
 * Returns null if empty, NaN if non-numeric.
 */
export function parseBrlInput(raw: string | number | undefined | null): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : Number.NaN;
  }
  if (raw === undefined || raw === null) return null;
  const cleaned = String(raw)
    .replace(/R\$/gi, '')
    .replace(/\s+/g, '')
    .trim();
  if (cleaned === '') return null;

  let normalized = cleaned;
  if (cleaned.includes(',')) {
    // Brazilian format: dots are thousands separators, comma is decimal separator
    normalized = cleaned.replace(/\./g, '').replace(',', '.');
  }

  if (!/^-?\d*(\.\d+)?$/.test(normalized) || normalized === '-' || normalized === '.') {
    return Number.NaN;
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

export interface BatchCodeParts {
  seq: string;
  year: string;
}

export function splitBatchCode(code: string): BatchCodeParts {
  const raw = code ?? '';
  const slashIdx = raw.indexOf('/');
  if (slashIdx === -1) {
    return { seq: raw, year: '' };
  }
  return {
    seq: raw.slice(0, slashIdx),
    year: raw.slice(slashIdx + 1),
  };
}

export function joinBatchCode(seq: string, year: string): string {
  const cleanSeq = seq.trim();
  const cleanYear = year.trim();
  if (!cleanSeq && !cleanYear) return '';
  if (!cleanYear) return `${cleanSeq}/`;
  return `${cleanSeq}/${cleanYear}`;
}

export function getCurrentShortYear(): string {
  return String(new Date().getFullYear()).slice(-2);
}
