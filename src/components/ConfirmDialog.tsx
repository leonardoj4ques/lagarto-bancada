import React from 'react';
import { X } from 'lucide-react';
import { useDialogA11y } from '../hooks/useDialogA11y';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancelar',
  onConfirm,
  onCancel,
}) => {
  const dialogRef = useDialogA11y(open, onCancel);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      className="no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[1px] p-0 sm:p-4 animate-fade-in"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="w-full sm:max-w-md bg-card border-t sm:border border-hairline rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 pb-safe-sheet max-h-[90dvh] overflow-y-auto shadow-2xl animate-sheet-up focus:outline-none"
      >
        <div className="flex items-start justify-between gap-4">
          <h2
            id="confirm-dialog-title"
            className="font-display text-2xl font-bold uppercase tracking-[0.04em] text-ink leading-none"
          >
            {title}
          </h2>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Fechar janela de confirmação"
            className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 rounded-lg flex items-center justify-center text-muted hover:text-ink hover:bg-subtle/60 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-muted">{description}</p>

        <div className="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] px-5 py-2 rounded-lg border border-hairline bg-elevated text-ink text-sm font-medium hover:border-strong transition-colors cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="min-h-[44px] px-5 py-2 rounded-lg bg-accent text-accent-ink text-sm font-semibold hover:bg-accent-hover transition-colors cursor-pointer"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
