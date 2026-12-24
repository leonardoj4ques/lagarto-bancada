import React, { useEffect, useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { CATEGORY_LABELS } from '../data/defaultBotanicals';
import { useDialogA11y } from '../hooks/useDialogA11y';
import type { BotanicalCategory, BotanicalItem } from '../types/infusion';
import { formatBrl } from '../utils/cmvMath';
import { parseLocaleNumber } from '../utils/infusionMath';
import { formatBrlInputFromNumber, parseBrlInput } from '../utils/inputMasks';
import { CurrencyInput } from './CurrencyInput';
import { InfoTooltip } from './InfoTooltip';

interface QuickBotanicalModalProps {
  open: boolean;
  onClose: () => void;
  onSave: (item: BotanicalItem) => void;
  initialItem?: BotanicalItem | null;
  initialName?: string;
  submitLabel?: string;
  subtitle?: string;
}

export const QuickBotanicalModal: React.FC<QuickBotanicalModalProps> = ({
  open,
  onClose,
  onSave,
  initialItem = null,
  initialName = '',
  submitLabel,
  subtitle,
}) => {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<BotanicalCategory>('fruta_fresca');
  const [moisture, setMoisture] = useState('85');
  const [usablePulp, setUsablePulp] = useState('100');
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
      setMoisture(String(initialItem.defaultMoisture).replace('.', ','));
      setUsablePulp(String(initialItem.defaultUsablePulp ?? 100).replace('.', ','));
      setPurchasePriceBrl(formatBrlInputFromNumber(initialItem.purchasePriceBrl));
      setPurchasePackageSize(
        initialItem.purchasePackageSize !== undefined
          ? String(initialItem.purchasePackageSize).replace('.', ',')
          : '1000'
      );
      setNotes(initialItem.notes ?? '');
    } else {
      setName(initialName);
      setCategory('fruta_fresca');
      setMoisture('85');
      setUsablePulp('100');
      setPurchasePriceBrl('');
      setPurchasePackageSize('1000');
      setNotes('');
    }
    setError('');
  }, [open, initialItem, initialName]);

  if (!open) return null;

  const handleCategoryChange = (next: BotanicalCategory) => {
    setCategory(next);
    if (!isEditing) {
      if (next === 'seco_especiaria') {
        setMoisture('0');
      } else if (moisture === '0') {
        setMoisture(next === 'raiz_fresco' ? '80' : '85');
      }
    }
  };

  const parsedPricePreview = parseBrlInput(purchasePriceBrl);
  const parsedPkgPreview = parseLocaleNumber(purchasePackageSize);
  const costPerKgPreview =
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
      setError('Informe o nome da fruta ou botânico.');
      return;
    }
    const parsedMoisture = parseLocaleNumber(moisture);
    if (
      parsedMoisture === null ||
      Number.isNaN(parsedMoisture) ||
      parsedMoisture < 0 ||
      parsedMoisture > 100
    ) {
      setError('Informe uma umidade válida entre 0% e 100%.');
      return;
    }
    const parsedPulp = parseLocaleNumber(usablePulp || '100');
    if (
      parsedPulp === null ||
      Number.isNaN(parsedPulp) ||
      parsedPulp < 0 ||
      parsedPulp > 100
    ) {
      setError('Informe uma polpa útil válida entre 0% e 100%.');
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
        setError('Informe o peso da embalagem (g > 0) correspondente ao preço.');
        return;
      }
      finalPrice = pPrice;
      finalPkgSize = pSize;
    }

    const savedItem: BotanicalItem = {
      id:
        initialItem?.id ??
        `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      category,
      defaultMoisture: parsedMoisture,
      defaultUsablePulp: parsedPulp,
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
      ? 'Atualiza este item na Biblioteca de Frutas e Botânicos.'
      : 'Salva na Biblioteca e adiciona direto nesta leva sem perder seus dados.');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-botanical-title"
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
              id="quick-botanical-title"
              className="font-display text-2xl font-bold uppercase tracking-[0.04em] text-ink leading-none"
            >
              {isEditing ? 'Editar Fruta ou Botânico' : 'Nova Fruta ou Botânico'}
            </h2>
            <p className="mt-1.5 text-xs text-muted">{resolvedSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de fruta"
            className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 rounded-lg flex items-center justify-center text-muted hover:text-ink hover:bg-subtle/60 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="quick-botanical-name"
              className="block text-xs font-semibold text-muted mb-1.5"
            >
              Nome do ingrediente
            </label>
            <input
              id="quick-botanical-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError('');
              }}
              placeholder="Ex.: Uvaia, Grumixama, Canela em pau"
              autoFocus
              className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline text-base text-ink focus:outline-none focus:border-accent"
            />
          </div>

          <div>
            <label
              htmlFor="quick-botanical-category"
              className="block text-xs font-semibold text-muted mb-1.5"
            >
              Categoria
            </label>
            <select
              id="quick-botanical-category"
              value={category}
              onChange={(e) => handleCategoryChange(e.target.value as BotanicalCategory)}
              className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline text-base text-ink focus:outline-none focus:border-accent"
            >
              {(Object.keys(CATEGORY_LABELS) as BotanicalCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <div>
              <label
                htmlFor="quick-botanical-moisture"
                className="block text-xs font-semibold text-muted mb-1.5"
              >
                Umidade padrão (%)
              </label>
              <input
                id="quick-botanical-moisture"
                type="text"
                inputMode="decimal"
                value={moisture}
                onChange={(e) => {
                  setMoisture(e.target.value);
                  setError('');
                }}
                placeholder="84"
                className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline font-mono tabular-nums text-base text-ink focus:outline-none focus:border-accent"
              />
            </div>

            <div
              role="group"
              aria-label="Atalhos de umidade"
              className="grid grid-cols-2 gap-1.5"
            >
              {(
                [
                  { label: 'Aquosa (~90%)', value: '90' },
                  { label: 'Polpa padrão (~84%)', value: '84' },
                  { label: 'Densa (~76%)', value: '76' },
                  { label: 'Seca / Especiaria (0%)', value: '0' },
                ] as const
              ).map((preset) => {
                const active = moisture.trim() === preset.value;
                return (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() => {
                      setMoisture(preset.value);
                      setError('');
                    }}
                    aria-pressed={active}
                    className={`min-h-[44px] px-2.5 py-1.5 rounded-lg border text-left font-mono text-[11px] leading-tight transition-colors duration-150 cursor-pointer ${
                      active
                        ? 'bg-botanic-soft border-botanic text-botanic font-bold'
                        : 'bg-elevated border-hairline text-muted hover:border-strong hover:text-ink'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="quick-botanical-pulp"
              className="block text-xs font-semibold text-muted mb-1.5"
            >
              Polpa útil padrão (%)
            </label>
            <input
              id="quick-botanical-pulp"
              type="text"
              inputMode="decimal"
              value={usablePulp}
              onChange={(e) => {
                setUsablePulp(e.target.value);
                setError('');
              }}
              placeholder="100"
              className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline font-mono tabular-nums text-base text-ink focus:outline-none focus:border-accent"
            />
            <p className="mt-1.5 text-[11px] text-muted leading-relaxed">
              100% para fruta sem caroço/polpa; 60% a 75% para fruta inteira com caroço grande (ex.:
              butiá, pitanga).
            </p>
          </div>

          {/* Optional CMV Cost Fields */}
          <div className="pt-3 border-t border-hairline space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-muted inline-flex items-center gap-1">
                Custo para CMV (opcional)
                <InfoTooltip
                  label="Custo para CMV"
                  content="Informe quanto você paga por quilo (1000 g) ou pacote. A aba CMV puxa esse valor automaticamente para calcular o custo por grama."
                />
              </span>
              {costPerKgPreview !== null && (
                <span className="font-mono text-[11px] font-bold text-botanic tabular-nums">
                  {formatBrl(costPerKgPreview)} / kg
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="quick-botanical-price"
                  className="block text-xs text-muted mb-1"
                >
                  Preço pago (R$)
                </label>
                <CurrencyInput
                  id="quick-botanical-price"
                  value={purchasePriceBrl}
                  onChange={(masked) => {
                    setPurchasePriceBrl(masked);
                    setError('');
                  }}
                />
              </div>
              <div>
                <label
                  htmlFor="quick-botanical-pkg"
                  className="block text-xs text-muted mb-1"
                >
                  Embalagem (g)
                </label>
                <input
                  id="quick-botanical-pkg"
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
              htmlFor="quick-botanical-notes"
              className="block text-xs font-semibold text-muted mb-1.5"
            >
              Observação (opcional)
            </label>
            <input
              id="quick-botanical-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex.: Sem semente, colheita de quintal"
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
