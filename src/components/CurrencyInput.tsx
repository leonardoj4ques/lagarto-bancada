import React from 'react';
import { maskBrlCurrencyInput } from '../utils/inputMasks';

interface CurrencyInputProps {
  id: string;
  value: string;
  onChange: (maskedValue: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  bold?: boolean;
  className?: string;
}

/**
 * Masked BRL currency input with permanent "R$" prefix and right-to-left centavos formatting.
 */
export const CurrencyInput: React.FC<CurrencyInputProps> = ({
  id,
  value,
  onChange,
  placeholder = '0,00',
  ariaLabel,
  bold = false,
  className = '',
}) => {
  return (
    <div className={`relative ${className}`}>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs font-bold text-muted"
      >
        R$
      </span>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => onChange(maskBrlCurrencyInput(e.target.value))}
        placeholder={placeholder}
        className={`w-full min-h-[44px] pl-9 pr-3 py-2 rounded-lg bg-elevated border border-hairline font-mono tabular-nums text-base text-right text-ink placeholder:text-muted/55 focus:outline-none focus:border-accent ${
          bold ? 'font-bold' : ''
        }`}
      />
    </div>
  );
};
