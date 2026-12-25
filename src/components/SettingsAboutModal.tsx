import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  Monitor,
  MonitorSmartphone,
  Moon,
  Sun,
  X,
} from 'lucide-react';
import { DEFAULT_BENCH_PREFERENCES } from '../data/defaultBases';
import type { AdaptiveLayoutInfo } from '../hooks/useAdaptiveLayout';
import { useDialogA11y } from '../hooks/useDialogA11y';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { ResolvedTheme } from '../hooks/useTheme';
import type { BaseLiquidItem, BenchPreferences } from '../types/infusion';
import { formatPtNumber, parseLocaleNumber } from '../utils/infusionMath';
import type { UiDensityPreference, UiThemePreference } from '../utils/storage';

interface SettingsAboutModalProps {
  open: boolean;
  onClose: () => void;
  preferences: BenchPreferences;
  bases: BaseLiquidItem[];
  onSavePreferences: (next: BenchPreferences) => void;
  uiDensity: UiDensityPreference;
  adaptiveInfo: AdaptiveLayoutInfo;
  onChangeUiDensity: (next: UiDensityPreference) => void;
  uiTheme: UiThemePreference;
  resolvedTheme: ResolvedTheme;
  onChangeUiTheme: (next: UiThemePreference) => void;
  initialTab?: 'preferencias' | 'sobre';
}

const BOTTLE_SHORTCUTS = ['270', '500', '750'] as const;

const DENSITY_OPTIONS: { id: UiDensityPreference; label: string }[] = [
  { id: 'auto', label: 'Automática' },
  { id: 'compact', label: 'Compacta' },
  { id: 'comfortable', label: 'Confortável' },
];

const THEME_OPTIONS: { id: UiThemePreference; label: string; icon: 'sun' | 'moon' | 'system' }[] = [
  { id: 'light', label: 'Claro', icon: 'sun' },
  { id: 'dark', label: 'Balcão escuro', icon: 'moon' },
  { id: 'system', label: 'Sistema', icon: 'system' },
];

export const SettingsAboutModal: React.FC<SettingsAboutModalProps> = ({
  open,
  onClose,
  preferences,
  bases,
  onSavePreferences,
  uiDensity,
  adaptiveInfo,
  onChangeUiDensity,
  uiTheme,
  resolvedTheme,
  onChangeUiTheme,
  initialTab = 'preferencias',
}) => {
  const [activeTab, setActiveTab] = useState<'preferencias' | 'sobre'>(initialTab);
  const [brandName, setBrandName] = useState(preferences.brandName);
  const [defaultBottleVolumeMl, setDefaultBottleVolumeMl] = useState(
    preferences.defaultBottleVolumeMl
  );
  const [defaultBaseId, setDefaultBaseId] = useState(preferences.defaultBaseId);
  const [error, setError] = useState('');

  const { isInstallable, isInstalled, install } = usePWAInstall();
  const dialogRef = useDialogA11y(open, onClose);

  useEffect(() => {
    if (!open) return;
    setActiveTab(initialTab);
    setBrandName(preferences.brandName);
    setDefaultBottleVolumeMl(preferences.defaultBottleVolumeMl);
    setDefaultBaseId(preferences.defaultBaseId);
    setError('');
  }, [open, initialTab, preferences]);

  if (!open) return null;

  const hasSelectedBaseInCatalog =
    defaultBaseId === '' || bases.some((b) => b.id === defaultBaseId);

  const handleSubmitPreferences = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedBottle = parseLocaleNumber(defaultBottleVolumeMl);
    if (parsedBottle === null || Number.isNaN(parsedBottle) || parsedBottle <= 0) {
      setError('Informe um volume padrão de frasco válido maior que zero (em ml).');
      return;
    }

    onSavePreferences({
      brandName: brandName.trim() || DEFAULT_BENCH_PREFERENCES.brandName,
      defaultBottleVolumeMl: defaultBottleVolumeMl.trim(),
      defaultBaseId,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-about-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[1px] p-0 sm:p-4 animate-fade-in"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="w-full sm:max-w-lg bg-card border-t sm:border border-hairline sm:rounded-2xl rounded-t-2xl max-h-[90dvh] flex flex-col animate-sheet-up overflow-x-hidden shadow-2xl focus:outline-none"
      >
        {/* Mobile drag affordance bar */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0" aria-hidden="true">
          <div className="w-10 h-1 rounded-full bg-strong/50" />
        </div>

        {/* Header */}
        <div className="px-5 sm:px-6 pt-3 pb-4 border-b border-hairline space-y-3 shrink-0">
          <div className="flex items-center justify-between gap-3">
            <h2
              id="settings-about-modal-title"
              className="font-display text-2xl font-bold uppercase tracking-[0.04em] text-ink leading-none"
            >
              Configurações e Sobre
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar configurações e sobre"
              className="min-h-[44px] min-w-[44px] -mr-2 rounded-lg flex items-center justify-center text-muted hover:text-ink hover:bg-subtle/60 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div
            role="tablist"
            aria-label="Seções de Configurações e Sobre"
            className="grid grid-cols-2 w-full bg-subtle p-1 rounded-xl border border-hairline"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'preferencias'}
              onClick={() => setActiveTab('preferencias')}
              className={`min-h-[44px] px-3 py-2 rounded-lg text-xs sm:text-sm font-mono text-center whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                activeTab === 'preferencias'
                  ? 'bg-elevated text-ink font-bold shadow-xs'
                  : 'text-muted hover:text-ink'
              }`}
            >
              Preferências
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'sobre'}
              onClick={() => setActiveTab('sobre')}
              className={`min-h-[44px] px-3 py-2 rounded-lg text-xs sm:text-sm font-mono text-center whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                activeTab === 'sobre'
                  ? 'bg-elevated text-ink font-bold shadow-xs'
                  : 'text-muted hover:text-ink'
              }`}
            >
              Sobre
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 sm:p-6 overflow-y-auto pb-safe-sheet">
          {activeTab === 'preferencias' ? (
            <form onSubmit={handleSubmitPreferences} className="space-y-5">
              {/* Theme selector */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-muted flex items-center gap-1.5">
                    {resolvedTheme === 'dark' ? (
                      <Moon className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
                    ) : (
                      <Sun className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
                    )}
                    Aparência e modo noturno
                  </span>
                  <span className="font-mono text-[11px] text-muted">
                    Ativo: {resolvedTheme === 'dark' ? 'Escuro' : 'Claro'}
                  </span>
                </div>

                <div
                  role="group"
                  aria-label="Tema da interface"
                  className="grid grid-cols-3 gap-2"
                >
                  {THEME_OPTIONS.map((opt) => {
                    const active = uiTheme === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeUiTheme(opt.id)}
                        aria-pressed={active}
                        className={`min-h-[44px] px-2 py-2 rounded-lg border text-center font-mono text-xs flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer ${
                          active
                            ? 'bg-accent-soft border-accent text-accent font-bold'
                            : 'bg-elevated border-hairline text-muted hover:border-strong hover:text-ink'
                        }`}
                      >
                        {opt.icon === 'sun' && <Sun className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                        {opt.icon === 'moon' && <Moon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                        {opt.icon === 'system' && (
                          <Monitor className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        )}
                        <span className="truncate">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-4 border-t border-hairline">
                <label
                  htmlFor="pref-brand-name"
                  className="block text-xs font-semibold text-muted mb-1.5"
                >
                  Nome da marca ou bar na ficha
                </label>
                <input
                  id="pref-brand-name"
                  type="text"
                  value={brandName}
                  onChange={(e) => setBrandName(e.target.value)}
                  placeholder="LAGARTO"
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline text-base text-ink placeholder:text-muted/65 focus:outline-none focus:border-accent"
                />
                <p className="mt-1.5 text-xs text-muted leading-relaxed">
                  Aparece no cabeçalho da Ficha Completa, do Rótulo Físico, das fichas de CMV, do
                  texto compartilhado e do PDF.
                </p>
              </div>

              <div className="pt-4 border-t border-hairline">
                <label
                  htmlFor="pref-bottle-volume"
                  className="block text-xs font-semibold text-muted mb-1.5"
                >
                  Volume padrão do frasco (ml)
                </label>
                <div className="relative">
                  <input
                    id="pref-bottle-volume"
                    type="text"
                    inputMode="decimal"
                    value={defaultBottleVolumeMl}
                    onChange={(e) => {
                      setDefaultBottleVolumeMl(e.target.value);
                      setError('');
                    }}
                    placeholder="270"
                    className="w-full min-h-[44px] pl-3 pr-11 py-2 rounded-lg bg-elevated border border-hairline font-mono tabular-nums text-base text-ink focus:outline-none focus:border-accent"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute right-3 top-1/2 -translate-y-1/2 font-mono text-xs text-muted pointer-events-none"
                  >
                    ml
                  </span>
                </div>

                <div
                  role="group"
                  aria-label="Atalhos de volume padrão do frasco"
                  className="mt-2.5 grid grid-cols-3 gap-2"
                >
                  {BOTTLE_SHORTCUTS.map((vol) => {
                    const isActive = defaultBottleVolumeMl.trim() === vol;
                    return (
                      <button
                        key={vol}
                        type="button"
                        onClick={() => {
                          setDefaultBottleVolumeMl(vol);
                          setError('');
                        }}
                        aria-pressed={isActive}
                        className={`min-h-[44px] px-3 py-2 rounded-lg border font-mono text-xs tabular-nums transition-colors duration-150 cursor-pointer ${
                          isActive
                            ? 'bg-accent-soft border-accent text-accent font-bold'
                            : 'bg-elevated border-hairline text-muted hover:border-strong hover:text-ink'
                        }`}
                      >
                        {vol} ml
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-4 border-t border-hairline">
                <label
                  htmlFor="pref-default-base"
                  className="block text-xs font-semibold text-muted mb-1.5"
                >
                  Base alcoólica inicial
                </label>
                <select
                  id="pref-default-base"
                  value={hasSelectedBaseInCatalog ? defaultBaseId : ''}
                  onChange={(e) => setDefaultBaseId(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-elevated border border-hairline text-base text-ink focus:outline-none focus:border-accent cursor-pointer"
                >
                  <option value="">Começar vazio (nenhum líquido inicial)</option>
                  {bases.map((base) => (
                    <option key={base.id} value={base.id}>
                      {base.name} ({formatPtNumber(base.defaultAbv, base.defaultAbv % 1 === 0 ? 0 : 1)}%)
                    </option>
                  ))}
                </select>
                <p className="mt-1.5 text-xs text-muted leading-relaxed">
                  Ao iniciar uma nova leva ou clicar em Limpar, a base selecionada entra com 1.000 ml
                  e o frasco padrão configurado. A leva já aberta não é alterada.
                </p>
              </div>

              {/* Per-device adaptive display density */}
              <div className="pt-4 border-t border-hairline space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-muted flex items-center gap-1.5">
                    <MonitorSmartphone className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
                    Layout e densidade neste aparelho
                  </span>
                  <span className="font-mono text-[11px] text-muted">
                    Ativo: {adaptiveInfo.resolvedDensity === 'compact' ? 'Compacto' : 'Confortável'}
                  </span>
                </div>

                <div
                  role="group"
                  aria-label="Densidade da interface neste aparelho"
                  className="grid grid-cols-3 gap-2"
                >
                  {DENSITY_OPTIONS.map((opt) => {
                    const active = uiDensity === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeUiDensity(opt.id)}
                        aria-pressed={active}
                        className={`min-h-[44px] px-2.5 py-2 rounded-lg border text-center font-mono text-xs transition-colors duration-150 cursor-pointer ${
                          active
                            ? 'bg-accent-soft border-accent text-accent font-bold'
                            : 'bg-elevated border-hairline text-muted hover:border-strong hover:text-ink'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                <p className="font-mono text-[11px] text-muted bg-subtle/75 rounded-lg px-3 py-2 leading-relaxed tabular-nums">
                  {adaptiveInfo.deviceSummary}
                </p>
              </div>

              {error && (
                <p
                  role="alert"
                  className="flex items-start gap-2 text-xs font-medium text-danger bg-danger-soft border border-danger/30 rounded-lg px-3 py-2"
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
                  className="min-h-[46px] px-5 py-2.5 rounded-lg bg-accent text-accent-ink text-sm font-semibold flex items-center justify-center gap-2 hover:bg-accent-hover transition-colors cursor-pointer"
                >
                  <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Salvar preferências
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-5 text-sm text-ink leading-relaxed">
              {/* Metodologia */}
              <section aria-label="Metodologia de cálculo" className="space-y-2">
                <h3 className="font-display text-lg font-bold uppercase tracking-[0.04em] text-ink">
                  Metodologia de cálculo
                </h3>
                <ul className="space-y-2 text-xs sm:text-sm text-muted">
                  <li>
                    <strong className="text-ink">Balanço volumétrico:</strong> soma o volume de
                    álcool puro (etanol) de todas as bases e divide pelo volume teórico total da
                    mistura (líquidos + água cedida pelas frutas + deslocamento do açúcar).
                  </li>
                  <li>
                    <strong className="text-ink">Água cedida pelas frutas:</strong> calculada por{' '}
                    <span className="font-mono text-ink">
                      Peso × Polpa útil × Umidade × Fator de extração
                    </span>
                    , descontando caroços e ajustando conforme o corte e o tempo de maceração.
                  </li>
                  <li>
                    <strong className="text-ink">Açúcar sólido e dulçor:</strong> cada grama de
                    açúcar sólido dissolvido acrescenta{' '}
                    <span className="font-mono text-ink">0,62 ml</span> ao volume total. O dulçor
                    em <span className="font-mono text-ink">g/L</span> considera exclusivamente açúcar
                    sólido e xaropes adicionados.
                  </li>
                  <li>
                    <strong className="text-ink">Pré-Batch:</strong> dimensiona receitas por
                    tamanho de garrafa ou número de doses, separando os líquidos da garrafa dos
                    insumos frescos adicionados no serviço, com pré-diluição opcional e indicação
                    de segurança para freezer.
                  </li>
                  <li>
                    <strong className="text-ink">CMV de bebidas:</strong> calcula o custo real por
                    dose ou garrafa considerando preço de compra, tamanho da embalagem, fator de
                    perda, guarnição ou embalagem, lucro bruto e preço sugerido pela meta de CMV.
                  </li>
                </ul>
              </section>

              {/* Aviso técnico */}
              <section
                aria-label="Aviso técnico"
                className="pt-4 border-t border-hairline space-y-1.5"
              >
                <h3 className="font-display text-lg font-bold uppercase tracking-[0.04em] text-ink">
                  Aviso técnico
                </h3>
                <p className="text-xs sm:text-sm text-muted">
                  Estimativa determinística voltada ao controle artesanal e de bar. O modelo não
                  considera contração volumétrica etanol/água em precisão laboratorial e não
                  substitui análise físico-química oficial para rotulagem regulatória.
                </p>
              </section>

              {/* Privacidade, offline e nuvem */}
              <section
                aria-label="Privacidade, uso offline e nuvem"
                className="pt-4 border-t border-hairline space-y-1.5"
              >
                <h3 className="font-display text-lg font-bold uppercase tracking-[0.04em] text-ink">
                  Privacidade, offline e nuvem
                </h3>
                <p className="text-xs sm:text-sm text-muted">
                  O aplicativo funciona offline-first no seu navegador (via{' '}
                  <span className="font-mono text-ink">localStorage</span>), sem exigir conta.
                  Se quiser sincronizar entre aparelhos ou compartilhar a bancada no{' '}
                  <strong className="text-ink">Modo Equipe / Bar</strong>, você pode entrar com sua
                  conta Google (Firebase Auth e Cloud Firestore) mantendo controle de acesso ao CMV
                  para bartenders. Você também pode exportar backups{' '}
                  <span className="font-mono text-ink">.json</span> na aba{' '}
                  <strong className="text-ink">Lotes</strong>.
                </p>
              </section>

              {/* Instalar no celular */}
              <section
                aria-label="Instalar no celular"
                className="pt-4 border-t border-hairline space-y-2.5"
              >
                <h3 className="font-display text-lg font-bold uppercase tracking-[0.04em] text-ink">
                  Instalar no celular
                </h3>
                <div className="space-y-1 text-xs sm:text-sm text-muted">
                  <p>
                    <strong className="text-ink">iOS Safari:</strong> Compartilhar &gt; Adicionar à
                    Tela de Início.
                  </p>
                  <p>
                    <strong className="text-ink">Android Chrome:</strong> Menu &gt; Instalar
                    aplicativo.
                  </p>
                </div>

                {isInstallable && !isInstalled && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={install}
                      className="min-h-[44px] px-4 py-2 rounded-lg border border-accent bg-accent-soft text-accent text-xs font-mono font-bold inline-flex items-center gap-2 hover:bg-accent hover:text-accent-ink transition-colors cursor-pointer"
                    >
                      <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                      Instalar aplicativo
                    </button>
                  </div>
                )}
              </section>

              {/* Créditos */}
              <footer className="pt-4 border-t border-hairline flex items-center justify-between gap-3">
                <p className="font-mono text-xs text-muted">
                  v2.0 · LAGARTO Infusões, Pré-Batch e CMV
                </p>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] px-4 py-2 rounded-lg border border-hairline bg-elevated text-xs font-mono text-ink hover:border-strong transition-colors cursor-pointer"
                >
                  Fechar
                </button>
              </footer>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
