import React, { useRef } from 'react';
import {
  getCurrentShortYear,
  joinBatchCode,
  splitBatchCode,
} from '../utils/inputMasks';

interface BatchCodeInputProps {
  id?: string;
  value: string;
  onChange: (nextCode: string) => void;
}

/**
 * Batch code input with permanent "/" separator active (NN / AA),
 * auto-advancing to the 2-digit year once the batch number is typed.
 */
export const BatchCodeInput: React.FC<BatchCodeInputProps> = ({
  id = 'batch-code',
  value,
  onChange,
}) => {
  const seqRef = useRef<HTMLInputElement | null>(null);
  const yearRef = useRef<HTMLInputElement | null>(null);
  const defaultYear = getCurrentShortYear();
  const { seq, year } = splitBatchCode(value);

  const handleSeqChange = (raw: string) => {
    // Allow pasting full code like "04/26" directly into the first box
    if (raw.includes('/')) {
      const parts = splitBatchCode(raw);
      const nextSeq = parts.seq.slice(0, 4);
      const nextYear = parts.year.replace(/\D/g, '').slice(0, 4);
      onChange(joinBatchCode(nextSeq, nextYear));
      return;
    }

    const cleaned = raw.replace(/\s+/g, '').slice(0, 4);
    if (!cleaned) {
      onChange(joinBatchCode('', year));
      return;
    }

    // When user finishes 2 digits and year is still empty, auto-fill current 2-digit year and select it
    if (/^\d{2}$/.test(cleaned) && !year) {
      onChange(joinBatchCode(cleaned, defaultYear));
      window.requestAnimationFrame(() => {
        yearRef.current?.focus();
        yearRef.current?.select();
      });
      return;
    }

    onChange(joinBatchCode(cleaned, year));
  };

  const handleYearChange = (raw: string) => {
    const cleaned = raw.replace(/\D/g, '').slice(0, 4);
    onChange(joinBatchCode(seq, cleaned));
  };

  const handleYearKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && year === '') {
      e.preventDefault();
      seqRef.current?.focus();
    }
  };

  return (
    <div className="w-full min-h-[44px] px-2 rounded-lg bg-elevated border border-hairline focus-within:border-accent flex items-center">
      <input
        ref={seqRef}
        id={id}
        type="text"
        inputMode="numeric"
        value={seq}
        onChange={(e) => handleSeqChange(e.target.value)}
        placeholder="01"
        aria-label="Número sequencial do lote"
        className="w-1/2 min-w-0 min-h-[40px] bg-transparent font-mono tabular-nums text-base text-right pr-1.5 text-ink placeholder:text-muted/55 focus:outline-none"
      />
      <span
        aria-hidden="true"
        className="font-mono text-base font-bold text-accent select-none px-1 shrink-0"
      >
        /
      </span>
      <input
        ref={yearRef}
        type="text"
        inputMode="numeric"
        value={year}
        onChange={(e) => handleYearChange(e.target.value)}
        onKeyDown={handleYearKeyDown}
        placeholder={defaultYear}
        aria-label="Ano do lote"
        className="w-1/2 min-w-0 min-h-[40px] bg-transparent font-mono tabular-nums text-base text-left pl-1.5 text-ink placeholder:text-muted/55 focus:outline-none"
      />
    </div>
  );
};
