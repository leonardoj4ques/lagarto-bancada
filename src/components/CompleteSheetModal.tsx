import React from 'react';
import { X } from 'lucide-react';
import { useDialogA11y } from '../hooks/useDialogA11y';
import type { BatchFormState, CalculationResult } from '../types/infusion';
import { SheetPanel } from './SheetPanel';

interface CompleteSheetModalProps {
  open: boolean;
  onClose: () => void;
  form: BatchFormState;
  result: CalculationResult;
  brandName?: string;
  statusLabel?: string;
  onPrint: () => void;
  onNotify?: (message: string) => void;
  title?: string;
}

export const CompleteSheetModal: React.FC<CompleteSheetModalProps> = ({
  open,
  onClose,
  form,
  result,
  brandName,
  statusLabel,
  onPrint,
  onNotify,
  title = 'Ficha do Lote',
}) => {
  const dialogRef = useDialogA11y(open, onClose);

  if (!open) return null;

  const recipeName = (form.recipeName ?? '').trim();
  const batchCode = form.batchCode.trim();
  const subtitleParts: string[] = [];
  if (recipeName) subtitleParts.push(recipeName);
  if (batchCode) subtitleParts.push(`Lote ${batchCode}`);
  if (statusLabel) subtitleParts.push(statusLabel);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheet-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[1px] p-0 sm:p-4 animate-fade-in"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="w-full sm:max-w-2xl bg-card border-t sm:border border-hairline rounded-t-2xl sm:rounded-2xl max-h-[90dvh] flex flex-col shadow-2xl animate-sheet-up focus:outline-none"
      >
        {/* Mobile drag affordance bar */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0" aria-hidden="true">
          <div className="w-10 h-1 rounded-full bg-strong/50" />
        </div>

        {/* Sheet Header */}
        <div className="px-4 sm:px-6 py-3 border-b border-hairline flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2
              id="sheet-modal-title"
              className="font-display text-xl sm:text-2xl font-bold uppercase tracking-[0.04em] text-ink leading-none"
            >
              {title}
            </h2>
            {subtitleParts.length > 0 && (
              <p className="mt-0.5 font-mono text-xs text-muted truncate">
                {subtitleParts.join(' · ')}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar ficha do lote"
            className="min-h-[44px] min-w-[44px] -mr-2 rounded-lg flex items-center justify-center text-muted hover:text-ink hover:bg-subtle/60 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Sheet Body */}
        <div className="p-4 sm:p-6 overflow-y-auto pb-safe-sheet bg-card">
          <SheetPanel
            form={form}
            result={result}
            brandName={brandName}
            statusLabel={statusLabel}
            onPrint={onPrint}
            onNotify={onNotify}
          />
        </div>
      </div>
    </div>
  );
};
