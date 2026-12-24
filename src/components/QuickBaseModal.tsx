import React, { useEffect, useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { BASE_CATEGORY_LABELS } from '../data/defaultBases';
import { useDialogA11y } from '../hooks/useDialogA11y';
import type { BaseLiquidCategory, BaseLiquidItem } from '../types/infusion';
import { formatBrl } from '../utils/cmvMath';
import { parseLocaleNumber } from '../utils/infusionMath';
import { formatBrlInputFromNumber, parseBrlInput } from '../utils/inputMasks';
import { CurrencyInput } from './CurrencyInput';
import { InfoTooltip } from './InfoTooltip';

interface QuickBaseModalProps {
  open: boolean;
  onClose: () => void;
  onSave: (item: BaseLiquidItem) => void;
  initialItem?: BaseLiquidItem | null;
  initialName?: string;
  submitLabel?: string;
  subtitle?: string;
}

export const QuickBaseModal: React.FC<QuickBaseModalProps> = ({
  open,
  onClose,
  onSave,
  initialItem = null,
  initialName = '',
  submitLabel,
  subtitle,
}) => {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<BaseLiquidCategory>('destilado');
  const [abv, setAbv] = useState('42');
  const [sugarGPerMl, setSugarGPerMl] = useState('0');
  const [purchasePriceBrl, setPurchasePriceBrl] = useState('');
  const [purchasePackageSize, setPurchasePackageSize] = useState('1000');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const isEditing = Boolean(initialItem);
  const dialogRef = useDialogA11y(open, onClose, { autoFocusContainer: false });

  useEffect(() => {
    if (!open) return;
    if (initialItem) {
      setName(initialItem.name);
      setCategory(initialItem.category);
      setAbv(String(initialItem.defaultAbv).replace('.', ','));
      setSugarGPerMl(String(initialItem.defaultSugarGPerMl).replace('.', ','));
      setPurchasePriceBrl(formatBrlInputFromNumber(initialItem.purchasePriceBrl));
      setPurchasePackageSize(
        initialItem.purchasePackageSize !== undefined
          ? String(initialItem.purchasePackageSize).replace('.', ',')
          : '1000'
      );
      setNotes(initialItem.notes ?? '');
    } else {
      setName(initialName);
      setCategory('destilado');
      setAbv('42');
      setSugarGPerMl('0');
      setPurchasePriceBrl('');
      setPurchasePackageSize('1000');
      setNotes('');
    }
    setError('');
  }, [open, initialItem, initialName]);

  if (!open) return null;

  const handleCategoryChange = (next: BaseLiquidCategory) => {
    setCategory(next);
    if (!isEditing) {
      if (next === 'destilado') {
        if (abv === '0') setAbv('42');
        setSugarGPerMl('0');
      } else if (next === 'xarope') {
        setAbv('0');
        if (sugarGPerMl === '0') setSugarGPerMl('0,62');
      } else {
        setAbv('0');
        setSugarGPerMl('0');
      }
    }
  };

  const parsedPricePreview = parseBrlInput(purchasePriceBrl);
  const parsedPkgPreview = parseLocaleNumber(purchasePackageSize);
  const costPerLiterPreview =
    parsedPricePreview !== null &&
    !Number.isNaN(parsedPricePreview) &&
    parsedPricePreview >= 0 &&
    parsedPkgPreview !== null &&
    !Number.isNaN(parsedPkgPreview) &&
    parsedPkgPreview > 0
      ? (parsedPricePreview / parsedPkgPreview) * 1000
      : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Informe o nome da base ou líquido.');
      return;
    }

    const parsedAbv = parseLocaleNumber(abv);
    if (
      parsedAbv === null ||
      Number.isNaN(parsedAbv) ||
      parsedAbv < 0 ||
      parsedAbv > 100
    ) {
      setError('Informe um teor alcoólico padrão válido entre 0% e 100%.');
      return;
    }

    const parsedSugar = parseLocaleNumber(sugarGPerMl || '0');
    if (parsedSugar === null || Number.isNaN(parsedSugar) || parsedSugar < 0) {
      setError('Informe um valor válido (>= 0) para açúcar dissolvido (g/ml).');
      return;
    }

    let finalPrice: number | undefined;
    let finalPkgSize: number | undefined;
    if (purchasePriceBrl.trim() !== '') {
      const pPrice = parseBrlInput(purchasePriceBrl);
      const pSize = parseLocaleNumber(purchasePackageSize);
      if (pPrice === null || Number.isNaN(pPrice) || pPrice < 0) {
        setError('Informe um preço de compra válido (R$ >= 0) ou deixe em branco.');
        return;
      }
      if (pSize === null || Number.isNaN(pSize) || pSize <= 0) {
        setError('Informe o volume da embalagem (ml > 0) correspondente ao preço.');
        return;
      }
      finalPrice = pPrice;
      finalPkgSize = pSize;
    }

    const savedItem: BaseLiquidItem = {
      id:
        initialItem?.id ??
        `custom-base-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      category,
      defaultAbv: parsedAbv,
      defaultSugarGPerMl: parsedSugar,
      notes: notes.trim() || undefined,
      isFactory: initialItem?.isFactory ?? false,
      ...(finalPrice !== undefined ? { purchasePriceBrl: finalPrice } : {}),
      ...(finalPkgSize !== undefined ? { purchasePackageSize: finalPkgSize } : {}),
    };

    onSave(savedItem);
    onClose();
  };

  const resolvedSubmit =
    submitLabel ?? (isEditing ? 'Salvar alterações' : 'Salvar e adicionar na leva');
  const resolvedSubtitle =
    subtitle ??
    (isEditing
      ? 'Atualiza este item na Biblioteca de Bases.'
      : 'Salva na Biblioteca de Bases e adiciona direto nesta leva sem perder seus dados.');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-base-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[1px] p-0 sm:p-4 animate-fade-in"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="w-full sm:max-w-md bg-card border-t sm:border border-hairline rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 pb-safe-sheet max-h-[90dvh] overflow-y-auto shadow-2xl animate-sheet-up focus:outline-none"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="quick-base-title"
              className="font-display text-2xl font-bold uppercase tracking-[0.04em] text-ink leading-none"
            >
              {isEditing ? 'Editar Base ou Líquido' : 'Nova Base ou Líquido'}
            </h2>
            <p className="mt-1.5 text-xs text-muted">{resolvedSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de base"
            className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 rounded-lg flex items-center justify-center text-muted hover:text-ink hover:bg-subtle/60 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="quick-base-name"
              className="block text-xs font-semibold text-muted mb-1.5"
            >
              Nome da base ou líquido
            </label>
            <input
              id="quick-base-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError('');
              }}
              placeholder="Ex.: Cachaça Alambique Serra 44%"
              autoFocus
              className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline text-base text-ink focus:outline-none focus:border-accent"
            />
          </div>

          <div>
            <label
              htmlFor="quick-base-category"
              className="block text-xs font-semibold text-muted mb-1.5"
            >
              Categoria
            </label>
            <select
              id="quick-base-category"
              value={category}
              onChange={(e) => handleCategoryChange(e.target.value as BaseLiquidCategory)}
              className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline text-base text-ink focus:outline-none focus:border-accent"
            >
              {(Object.keys(BASE_CATEGORY_LABELS) as BaseLiquidCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {BASE_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="quick-base-abv"
                className="block text-xs font-semibold text-muted mb-1.5"
              >
                Teor padrão (% v/v)
              </label>
              <input
                id="quick-base-abv"
                type="text"
                inputMode="decimal"
                value={abv}
                onChange={(e) => {
                  setAbv(e.target.value);
                  setError('');
                }}
                placeholder="42"
                className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline font-mono tabular-nums text-base text-ink focus:outline-none focus:border-accent"
              />
            </div>

            <div>
              <label
                htmlFor="quick-base-sugar"
                className="block text-xs font-semibold text-muted mb-1.5"
              >
                Açúcar (g/ml)
              </label>
              <input
                id="quick-base-sugar"
                type="text"
                inputMode="decimal"
                value={sugarGPerMl}
                onChange={(e) => {
                  setSugarGPerMl(e.target.value);
                  setError('');
                }}
                placeholder="0"
                className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline font-mono tabular-nums text-base text-ink focus:outline-none focus:border-accent"
              />
            </div>
          </div>

          {/* Optional CMV Cost Fields */}
          <div className="pt-3 border-t border-hairline space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-muted inline-flex items-center gap-1">
                Custo para CMV (opcional)
                <InfoTooltip
                  label="Custo para CMV"
                  content="Informe quanto você paga pela garrafa ou galão inteiro. A aba CMV puxa esse valor automaticamente para calcular o custo por ml."
                />
              </span>
              {costPerLiterPreview !== null && (
                <span className="font-mono text-[11px] font-bold text-accent tabular-nums">
                  {formatBrl(costPerLiterPreview)} / L
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="quick-base-price"
                  className="block text-xs text-muted mb-1"
                >
                  Preço pago (R$)
                </label>
                <CurrencyInput
                  id="quick-base-price"
                  value={purchasePriceBrl}
                  onChange={(masked) => {
                    setPurchasePriceBrl(masked);
                    setError('');
                  }}
                />
              </div>
              <div>
                <label
                  htmlFor="quick-base-pkg"
                  className="block text-xs text-muted mb-1"
                >
                  Embalagem (ml)
                </label>
                <input
                  id="quick-base-pkg"
                  type="text"
                  inputMode="decimal"
                  value={purchasePackageSize}
                  onChange={(e) => {
                    setPurchasePackageSize(e.target.value);
                    setError('');
                  }}
                  placeholder="1000"
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline font-mono tabular-nums text-base text-ink focus:outline-none focus:border-accent"
                />
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="quick-base-notes"
              className="block text-xs font-semibold text-muted mb-1.5"
            >
              Observação (opcional)
            </label>
            <input
              id="quick-base-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex.: Alambique, safra 2026 ou proporção"
              className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline text-base text-ink focus:outline-none focus:border-accent"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="flex items-start gap-2 text-xs font-medium text-danger bg-danger-soft border border-danger/35 rounded-lg px-3 py-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </p>
          )}

          <div className="pt-2 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-lg border border-hairline bg-elevated text-sm text-ink hover:border-strong transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 rounded-lg bg-accent text-accent-ink text-sm font-semibold hover:bg-accent-hover transition-colors cursor-pointer"
            >
              {resolvedSubmit}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
