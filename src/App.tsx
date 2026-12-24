import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Archive,
  BookOpen,
  Calculator,
  Coins,
  Moon,
  RotateCcw,
  Settings,
  Sun,
  Undo2,
  WifiOff,
} from 'lucide-react';
import { DEFAULT_BASES } from './data/defaultBases';
import { DEFAULT_BOTANICALS } from './data/defaultBotanicals';
import type {
  AppTab,
  BackupPayload,
  BaseLiquidItem,
  BatchFormState,
  BatchStatus,
  BenchPreferences,
  BotanicalItem,
  CalculationResult,
  CmvRecipeForm,
  SavedBatch,
  SavedCmvSheet,
} from './types/infusion';
import {
  buildCmvFromInfusionBatch,
  calculateCmv,
  createInitialCmvForm,
  normalizeCmvRecipeForm,
} from './utils/cmvMath';
import {
  buildFruitsSummaryList,
  calculateInfusion,
  createInitialBatchForm,
  getTodayIsoDate,
  normalizeBatchForm,
  normalizeBenchPreferences,
  scaleBatchForm,
} from './utils/infusionMath';
import {
  loadBasesFromStorage,
  loadBatchesFromStorage,
  loadCmvDraftFromStorage,
  loadCmvSheetsFromStorage,
  loadDraftFromStorage,
  loadLibraryFromStorage,
  loadPreferencesFromStorage,
  loadUiDensityFromStorage,
  loadUiThemeFromStorage,
  saveBasesToStorage,
  saveBatchesToStorage,
  saveCmvDraftToStorage,
  saveCmvSheetsToStorage,
  saveDraftToStorage,
  saveLibraryToStorage,
  savePreferencesToStorage,
  saveUiDensityToStorage,
  saveUiThemeToStorage,
  type UiDensityPreference,
  type UiThemePreference,
} from './utils/storage';
import { canUseDirectPrint } from './utils/printSupport';
import { useAdaptiveLayout } from './hooks/useAdaptiveLayout';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { useTheme } from './hooks/useTheme';
import { BenchHud } from './components/BenchHud';
import { CalculatorTab } from './components/CalculatorTab';
import { CmvHud } from './components/CmvHud';
import { CmvTab } from './components/CmvTab';
import { CompleteSheetContent } from './components/CompleteSheetContent';
import { FruitLibraryTab } from './components/FruitLibraryTab';
import { LagartoMark } from './components/LagartoMark';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SavedBatchesTab } from './components/SavedBatchesTab';
import { SettingsAboutModal } from './components/SettingsAboutModal';

const STORAGE_WRITE_ERROR_MESSAGE =
  'Não foi possível salvar os dados neste navegador. Verifique o espaço disponível ou o modo privado.';

interface SnackbarState {
  id: number;
  message: string;
  undoLabel?: string;
  onUndo?: () => void;
}

interface PrintPayload {
  form: BatchFormState;
  result: CalculationResult;
  statusLabel?: string;
}

function cloneBatchForm(form: BatchFormState): BatchFormState {
  return {
    ...form,
    liquids: form.liquids.map((l) => ({ ...l })),
    fruits: form.fruits.map((f) => ({ ...f })),
  };
}

function cloneCmvForm(form: CmvRecipeForm): CmvRecipeForm {
  return {
    ...form,
    ingredients: form.ingredients.map((i) => ({ ...i })),
  };
}

function formatBatchDisplayName(form: BatchFormState): string {
  const recipe = (form.recipeName ?? '').trim();
  const code = form.batchCode.trim();
  if (recipe && code) return `${recipe} · Lote ${code}`;
  if (recipe) return recipe;
  if (code) return `Lote ${code}`;
  return 'lote sem código';
}

function loadInitialBenchState() {
  const library = loadLibraryFromStorage();
  const bases = loadBasesFromStorage();
  const preferences = loadPreferencesFromStorage();
  const batches = loadBatchesFromStorage();
  const draft = loadDraftFromStorage();
  const cmvSheets = loadCmvSheetsFromStorage();
  const cmvDraft = loadCmvDraftFromStorage();
  const uiDensity = loadUiDensityFromStorage();
  const uiTheme = loadUiThemeFromStorage();

  const form = draft ? draft.form : createInitialBatchForm(preferences, bases);
  const editingBatchId =
    draft?.editingBatchId && batches.some((b) => b.id === draft.editingBatchId)
      ? draft.editingBatchId
      : null;

  const cmvForm = cmvDraft ? cmvDraft.form : createInitialCmvForm('drinque');
  const editingCmvId =
    cmvDraft?.editingSheetId && cmvSheets.some((s) => s.id === cmvDraft.editingSheetId)
      ? cmvDraft.editingSheetId
      : null;

  return {
    library,
    bases,
    preferences,
    batches,
    form,
    editingBatchId,
    cmvSheets,
    cmvForm,
    editingCmvId,
    uiDensity,
    uiTheme,
  };
}

export default function App() {
  const initialStateRef = useRef<ReturnType<typeof loadInitialBenchState> | null>(null);
  if (initialStateRef.current === null) {
    initialStateRef.current = loadInitialBenchState();
  }
  const initial = initialStateRef.current;

  const [activeTab, setActiveTab] = useState<AppTab>('calculadora');
  const [library, setLibrary] = useState<BotanicalItem[]>(initial.library);
  const [bases, setBases] = useState<BaseLiquidItem[]>(initial.bases);
  const [preferences, setPreferences] = useState<BenchPreferences>(initial.preferences);
  const [uiDensity, setUiDensity] = useState<UiDensityPreference>(initial.uiDensity);
  const [uiTheme, setUiTheme] = useState<UiThemePreference>(initial.uiTheme);

  // Infusion calculator state
  const [form, setForm] = useState<BatchFormState>(initial.form);
  const [editingBatchId, setEditingBatchId] = useState<string | null>(initial.editingBatchId);
  const [batches, setBatches] = useState<SavedBatch[]>(initial.batches);
  const [justSaved, setJustSaved] = useState(false);

  // CMV calculator state
  const [cmvForm, setCmvForm] = useState<CmvRecipeForm>(initial.cmvForm);
  const [editingCmvId, setEditingCmvId] = useState<string | null>(initial.editingCmvId);
  const [cmvSheets, setCmvSheets] = useState<SavedCmvSheet[]>(initial.cmvSheets);
  const [justSavedCmv, setJustSavedCmv] = useState(false);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const mainScrollRef = useRef<HTMLElement | null>(null);

  const adaptiveLayout = useAdaptiveLayout(uiDensity);
  const resolvedTheme = useTheme(uiTheme);

  // Auto-save bench & CMV drafts (debounced + iOS background flush)
  const latestDraftRef = useRef({ form, editingBatchId });
  latestDraftRef.current = { form, editingBatchId };

  const latestCmvDraftRef = useRef({ form: cmvForm, editingSheetId: editingCmvId });
  latestCmvDraftRef.current = { form: cmvForm, editingSheetId: editingCmvId };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveDraftToStorage(latestDraftRef.current);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [form, editingBatchId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveCmvDraftToStorage(latestCmvDraftRef.current);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [cmvForm, editingCmvId]);

  useEffect(() => {
    const flushAllDrafts = () => {
      saveDraftToStorage(latestDraftRef.current);
      saveCmvDraftToStorage(latestCmvDraftRef.current);
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushAllDrafts();
      }
    };
    window.addEventListener('pagehide', flushAllDrafts);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', flushAllDrafts);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  // Unified 6-second undo snackbar
  const [snackbar, setSnackbar] = useState<SnackbarState | null>(null);
  const snackbarTimerRef = useRef<number | null>(null);

  const [printOverride, setPrintOverride] = useState<PrintPayload | null>(null);

  const isOnline = useOnlineStatus();
  const result = useMemo(() => calculateInfusion(form), [form]);
  const cmvResult = useMemo(() => calculateCmv(cmvForm), [cmvForm]);

  const editingBatch = useMemo(
    () => (editingBatchId ? batches.find((b) => b.id === editingBatchId) ?? null : null),
    [editingBatchId, batches]
  );

  const editingBatchLabel = useMemo(
    () => (editingBatch ? formatBatchDisplayName(editingBatch.form) : null),
    [editingBatch]
  );

  const editingCmvSheet = useMemo(
    () => (editingCmvId ? cmvSheets.find((s) => s.id === editingCmvId) ?? null : null),
    [editingCmvId, cmvSheets]
  );

  const editingCmvLabel = useMemo(
    () => (editingCmvSheet ? editingCmvSheet.form.name.trim() || 'Ficha sem nome' : null),
    [editingCmvSheet]
  );

  const activePrintPayload: PrintPayload | null = useMemo(() => {
    if (printOverride) return printOverride;
    if (activeTab === 'calculadora') {
      return { form, result };
    }
    return null;
  }, [printOverride, activeTab, form, result]);

  useEffect(() => {
    if (activePrintPayload) {
      document.body.classList.add('lagarto-has-print-sheet');
    } else {
      document.body.classList.remove('lagarto-has-print-sheet');
    }
    return () => {
      document.body.classList.remove('lagarto-has-print-sheet');
    };
  }, [activePrintPayload]);

  useEffect(() => {
    const handleAfterPrint = () => {
      setPrintOverride(null);
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => window.removeEventListener('afterprint', handleAfterPrint);
  }, []);

  const dismissSnackbar = useCallback(() => {
    if (snackbarTimerRef.current !== null) {
      window.clearTimeout(snackbarTimerRef.current);
      snackbarTimerRef.current = null;
    }
    setSnackbar(null);
  }, []);

  const showSnackbar = useCallback(
    (message: string, options?: { undoLabel?: string; onUndo?: () => void; durationMs?: number }) => {
      if (snackbarTimerRef.current !== null) {
        window.clearTimeout(snackbarTimerRef.current);
      }
      const id = Date.now();
      const duration = options?.durationMs ?? (options?.onUndo ? 6000 : 3200);
      setSnackbar({
        id,
        message,
        undoLabel: options?.undoLabel,
        onUndo: options?.onUndo,
      });
      snackbarTimerRef.current = window.setTimeout(() => {
        setSnackbar((current) => (current?.id === id ? null : current));
        snackbarTimerRef.current = null;
      }, duration);
    },
    []
  );

  const triggerPrint = useCallback(
    (override?: PrintPayload) => {
      if (!canUseDirectPrint()) {
        showSnackbar('Impressão direta indisponível neste ambiente. Use "Baixar PDF".');
        return;
      }

      const runPrint = () => {
        try {
          window.print();
        } catch {
          showSnackbar('Impressão direta indisponível neste ambiente. Use "Baixar PDF".');
        }
      };

      if (override) {
        setPrintOverride(override);
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(runPrint);
        });
      } else {
        runPrint();
      }
    },
    [showSnackbar]
  );

  useEffect(() => {
    return () => {
      if (snackbarTimerRef.current !== null) {
        window.clearTimeout(snackbarTimerRef.current);
      }
    };
  }, []);

  // Theme & Density handlers
  const handleChangeUiDensity = (next: UiDensityPreference) => {
    setUiDensity(next);
    if (!saveUiDensityToStorage(next)) {
      showSnackbar(STORAGE_WRITE_ERROR_MESSAGE);
    }
  };

  const handleChangeUiTheme = (next: UiThemePreference) => {
    setUiTheme(next);
    if (!saveUiThemeToStorage(next)) {
      showSnackbar(STORAGE_WRITE_ERROR_MESSAGE);
    }
  };

  const handleQuickToggleTheme = () => {
    const next: UiThemePreference = resolvedTheme === 'dark' ? 'light' : 'dark';
    handleChangeUiTheme(next);
  };

  // Fruit Library mutations
  const handleAddBotanical = (item: BotanicalItem) => {
    const next = [item, ...library];
    setLibrary(next);
    if (!saveLibraryToStorage(next)) {
      showSnackbar(STORAGE_WRITE_ERROR_MESSAGE);
      return;
    }
    showSnackbar(`"${item.name}" adicionado à Biblioteca.`);
  };

  const handleUpdateBotanical = (updated: BotanicalItem) => {
    const next = library.map((b) => (b.id === updated.id ? updated : b));
    setLibrary(next);
    if (!saveLibraryToStorage(next)) {
      showSnackbar(STORAGE_WRITE_ERROR_MESSAGE);
      return;
    }
    showSnackbar(`"${updated.name}" atualizado.`);
  };

  const handleDeleteBotanical = (id: string) => {
    const idx = library.findIndex((b) => b.id === id);
    if (idx === -1) return;
    const removed = library[idx];
    const next = library.filter((b) => b.id !== id);
    setLibrary(next);
    if (!saveLibraryToStorage(next)) {
      showSnackbar(STORAGE_WRITE_ERROR_MESSAGE);
      return;
    }

    showSnackbar(`"${removed.name}" removido da Biblioteca.`, {
      undoLabel: 'Desfazer',
      durationMs: 6000,
      onUndo: () => {
        setLibrary((curr) => {
          if (curr.some((b) => b.id === removed.id)) return curr;
          const restored = [...curr];
          restored.splice(Math.min(idx, restored.length), 0, removed);
          if (!saveLibraryToStorage(restored)) {
            showSnackbar(STORAGE_WRITE_ERROR_MESSAGE);
          }
          return restored;
        });
      },
    });
  };

  const handleRestoreDefaultBotanicals = () => {
    const fresh = [...DEFAULT_BOTANICALS];
    setLibrary(fresh);
    if (!saveLibraryToStorage(fresh)) {
      showSnackbar(STORAGE_WRITE_ERROR_MESSAGE);
      return;
    }
    showSnackbar('Frutas restauradas para os 15 padrões de fábrica.');
  };

  // Base Library mutations
  const handleAddBase = (item: BaseLiquidItem) => {
    const next = [item, ...bases];
    setBases(next);
    if (!saveBasesToStorage(next)) {
      showSnackbar(STORAGE_WRITE_ERROR_MESSAGE);
      return;
    }
    showSnackbar(`Base "${item.name}" adicionada à Biblioteca.`);
  };

  const handleUpdateBase = (updated: BaseLiquidItem) => {
    const next = bases.map((b) => (b.id === updated.id ? updated : b));
    setBases(next);
    if (!saveBasesToStorage(next)) {
      showSnackbar(STORAGE_WRITE_ERROR_MESSAGE);
      return;
    }
    showSnackbar(`Base "${updated.name}" atualizada.`);
  };

  const handleDeleteBase = (id: string) => {
    const idx = bases.findIndex((b) => b.id === id);
    if (idx === -1) return;
    const removed = bases[idx];
    const next = bases.filter((b) => b.id !== id);
    setBases(next);
    if (!saveBasesToStorage(next)) {
      showSnackbar(STORAGE_WRITE_ERROR_MESSAGE);
      return;
    }

    showSnackbar(`Base "${removed.name}" removida da Biblioteca.`, {
      undoLabel: 'Desfazer',
      durationMs: 6000,
      onUndo: () => {
        setBases((curr) => {
          if (curr.some((b) => b.id === removed.id)) return curr;
          const restored = [...curr];
          restored.splice(Math.min(idx, restored.length), 0, removed);
          if (!saveBasesToStorage(restored)) {
            showSnackbar(STORAGE_WRITE_ERROR_MESSAGE);
          }
          return restored;
        });
      },
    });
  };

  const handleRestoreDefaultBases = () => {
    const fresh = [...DEFAULT_BASES];
    setBases(fresh);
    if (!saveBasesToStorage(fresh)) {
      showSnackbar(STORAGE_WRITE_ERROR_MESSAGE);
      return;
    }
    showSnackbar(`Bases restauradas para os ${DEFAULT_BASES.length} padrões de fábrica.`);
  };

  const handleSavePreferences = (next: BenchPreferences) => {
    const normalized = normalizeBenchPreferences(next);
    setPreferences(normalized);
    if (!savePreferencesToStorage(normalized)) {
      showSnackbar(STORAGE_WRITE_ERROR_MESSAGE);
      return;
    }
    showSnackbar('Preferências salvas. Aplicadas em novas levas e ao Limpar.');
  };

  // Infusion Recipe Scaler
  const handleApplyScale = (factor: number, description: string) => {
    setForm((prev) => scaleBatchForm(prev, factor));
    showSnackbar(description);
  };

  // Infusion Batch CRUD
  const buildBatchRecord = (
    clonedForm: BatchFormState,
    id: string,
    status: BatchStatus
  ): SavedBatch => ({
    id,
    savedAt: new Date().toISOString(),
    status,
    predictedFilterDateIso: result.predictedFilterDateIso,
    benchNotes: clonedForm.benchNotes.trim(),
    form: clonedForm,
    summary: {
      estimatedAbv: result.estimatedAbv,
      roundedAbv: result.roundedAbv,
      theoreticalTotalMl: result.theoreticalTotalMl,
      addedSweetnessGPerL: result.addedSweetnessGPerL,
      sweetnessProfile: result.sweetnessProfile,
      recoveredVolumeMl: result.yieldStats ? result.yieldStats.recoveredVolumeMl : null,
      fullBottles: result.yieldStats ? result.yieldStats.fullBottles : null,
      remainderMl: result.yieldStats ? result.yieldStats.remainderMl : null,
      fruitsLabel: buildFruitsSummaryList(clonedForm),
    },
  });

  const handleSaveBatch = () => {
    if (!result.hasValidVolume || result.issues.some((i) => i.severity === 'error')) {
      return;
    }

    const clonedForm = cloneBatchForm(form);
    const newId = `batch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newBatch = buildBatchRecord(clonedForm, newId, 'macerando');

    const next = [newBatch, ...batches];
    setBatches(next);
    if (!saveBatchesToStorage(next)) {
      showSnackbar(STORAGE_WRITE_ERROR_MESSAGE);
      return;
    }

    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 2000);
    showSnackbar(`${formatBatchDisplayName(clonedForm)} salvo no histórico.`);
  };

  const handleUpdateBatch = () => {
    if (
      !editingBatch ||
      !result.hasValidVolume ||
      result.issues.some((i) => i.severity === 'error')
    ) {
      return;
    }

    const clonedForm = cloneBatchForm(form);
    const updatedBatch = buildBatchRecord(clonedForm, editingBatch.id, editingBatch.status);

    const next = batches.map((b) => (b.id === editingBatch.id ? updatedBatch : b));
    setBatches(next);
    if (!saveBatchesToStorage(next)) {
      showSnackbar(STORAGE_WRITE_ERROR_MESSAGE);
      return;
    }

    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 2000);
    showSnackbar(`${formatBatchDisplayName(clonedForm)} atualizado.`);
  };

  const handleSaveAsCopy = () => {
    if (!result.hasValidVolume || result.issues.some((i) => i.severity === 'error')) {
      return;
    }

    const clonedForm = cloneBatchForm(form);
    const newId = `batch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const copiedBatch = buildBatchRecord(clonedForm, newId, 'macerando');

    const next = [copiedBatch, ...batches];
    setBatches(next);
    if (!saveBatchesToStorage(next)) {
      showSnackbar(STORAGE_WRITE_ERROR_MESSAGE);
      return;
    }

    setEditingBatchId(newId);
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 2000);
    showSnackbar(`Cópia salva no histórico (${formatBatchDisplayName(clonedForm)}).`);
  };

  // CMV Sheet CRUD
  const buildCmvSheetRecord = (cloned: CmvRecipeForm, id: string): SavedCmvSheet => {
    const calc = calculateCmv(cloned);
    return {
      id,
      savedAt: new Date().toISOString(),
      form: cloned,
      summary: {
        totalBatchCostBrl: calc.totalBatchCostBrl,
        costPerServingBrl: calc.costPerServingBrl,
        salePriceBrl: calc.salePriceBrl,
        cmvPercent: calc.cmvPercent,
        grossProfitBrl: calc.grossProfitBrl,
        suggestedPriceBrl: calc.suggestedPriceBrl,
        healthLabel: calc.healthLabel,
        yieldVolumeMl: calc.yieldVolumeMl,
        costPerLiterBrl: calc.costPerLiterBrl,
      },
    };
  };

  const handleSaveCmvSheet = () => {
    if (cmvResult.issues.some((i) => i.severity === 'error')) return;
    const cloned = cloneCmvForm(cmvForm);
    const newId = `cmv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const record = buildCmvSheetRecord(cloned, newId);
    const next = [record, ...cmvSheets];
    setCmvSheets(next);
    if (!saveCmvSheetsToStorage(next)) {
      showSnackbar(STORAGE_WRITE_ERROR_MESSAGE);
      return;
    }
    setJustSavedCmv(true);
    window.setTimeout(() => setJustSavedCmv(false), 2000);
    showSnackbar(`Ficha CMV "${cloned.name.trim() || 'sem nome'}" salva.`);
  };

  const handleUpdateCmvSheet = () => {
    if (!editingCmvSheet || cmvResult.issues.some((i) => i.severity === 'error')) return;
    const cloned = cloneCmvForm(cmvForm);
    const updated = buildCmvSheetRecord(cloned, editingCmvSheet.id);
    const next = cmvSheets.map((s) => (s.id === editingCmvSheet.id ? updated : s));
    setCmvSheets(next);
    if (!saveCmvSheetsToStorage(next)) {
      showSnackbar(STORAGE_WRITE_ERROR_MESSAGE);
      return;
    }
    setJustSavedCmv(true);
    window.setTimeout(() => setJustSavedCmv(false), 2000);
    showSnackbar(`Ficha CMV "${cloned.name.trim() || 'sem nome'}" atualizada.`);
  };

  const handleSaveCmvSheetAsCopy = () => {
    if (cmvResult.issues.some((i) => i.severity === 'error')) return;
    const cloned = cloneCmvForm(cmvForm);
    const newId = `cmv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const record = buildCmvSheetRecord(cloned, newId);
    const next = [record, ...cmvSheets];
    setCmvSheets(next);
    if (!saveCmvSheetsToStorage(next)) {
      showSnackbar(STORAGE_WRITE_ERROR_MESSAGE);
      return;
    }
    setEditingCmvId(newId);
    setJustSavedCmv(true);
    window.setTimeout(() => setJustSavedCmv(false), 2000);
    showSnackbar(`Cópia da ficha CMV salva.`);
  };

  const handleEditCmvSheet = (sheet: SavedCmvSheet) => {
    setCmvForm(normalizeCmvRecipeForm(sheet.form));
    setEditingCmvId(sheet.id);
    mainScrollRef.current?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  };

  const handleDuplicateCmvSheet = (sheet: SavedCmvSheet) => {
    const cloned = normalizeCmvRecipeForm(sheet.form);
    cloned.name = cloned.name ? `${cloned.name} (cópia)` : '';
    setCmvForm(cloned);
    setEditingCmvId(null);
    mainScrollRef.current?.scrollTo(0, 0);
    window.scrollTo(0, 0);
    showSnackbar('Ficha CMV carregada como nova cópia.');
  };

  const handleDeleteCmvSheet = (id: string) => {
    const idx = cmvSheets.findIndex((s) => s.id === id);
    if (idx === -1) return;
    const removed = cmvSheets[idx];
    const wasEditing = editingCmvId === id;
    const next = cmvSheets.filter((s) => s.id !== id);
    setCmvSheets(next);
    if (!saveCmvSheetsToStorage(next)) {
      showSnackbar(STORAGE_WRITE_ERROR_MESSAGE);
      return;
    }
    if (wasEditing) setEditingCmvId(null);

    showSnackbar(`Ficha CMV "${removed.form.name.trim() || 'sem nome'}" excluída.`, {
      undoLabel: 'Desfazer',
      durationMs: 6000,
      onUndo: () => {
        setCmvSheets((curr) => {
          if (curr.some((s) => s.id === removed.id)) return curr;
          const restored = [...curr];
          restored.splice(Math.min(idx, restored.length), 0, removed);
          if (!saveCmvSheetsToStorage(restored)) {
            showSnackbar(STORAGE_WRITE_ERROR_MESSAGE);
          }
          return restored;
        });
        if (wasEditing) setEditingCmvId(removed.id);
      },
    });
  };

  const handleClearCmvForm = () => {
    const snapForm = cloneCmvForm(cmvForm);
    const snapEditing = editingCmvId;
    setCmvForm(createInitialCmvForm(cmvForm.mode));
    setEditingCmvId(null);
    showSnackbar('Campos de CMV limpos.', {
      undoLabel: 'Desfazer',
      durationMs: 6000,
      onUndo: () => {
        setCmvForm(snapForm);
        setEditingCmvId(snapEditing);
      },
    });
  };

  // Bridge: Open current infusion or saved batch directly in CMV tab
  const handleCalculateActiveInfusionCmv = () => {
    const imported = buildCmvFromInfusionBatch(form, result, bases, library);
    setCmvForm(imported);
    setEditingCmvId(null);
    setActiveTab('cmv');
    mainScrollRef.current?.scrollTo(0, 0);
    window.scrollTo(0, 0);
    showSnackbar('Leva atual enviada para a calculadora de CMV.');
  };

  const handleCalculateBatchCmv = (batch: SavedBatch) => {
    const calc = calculateInfusion(batch.form);
    const imported = buildCmvFromInfusionBatch(batch.form, calc, bases, library);
    setCmvForm(imported);
    setEditingCmvId(null);
    setActiveTab('cmv');
    mainScrollRef.current?.scrollTo(0, 0);
    window.scrollTo(0, 0);
    showSnackbar(`Lote "${imported.name}" aberto na calculadora de CMV.`);
  };

  // Desktop Ctrl/Cmd + S shortcut
  const saveActionRef = useRef<() => void>(() => {});
  saveActionRef.current =
    activeTab === 'cmv'
      ? editingCmvSheet
        ? handleUpdateCmvSheet
        : handleSaveCmvSheet
      : editingBatch
        ? handleUpdateBatch
        : handleSaveBatch;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        if ((activeTab !== 'calculadora' && activeTab !== 'cmv') || settingsOpen || mobileSheetOpen) {
          return;
        }
        e.preventDefault();
        saveActionRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeTab, settingsOpen, mobileSheetOpen]);

  const handleEditBatch = (batch: SavedBatch) => {
    const normalized = normalizeBatchForm(batch.form);
    normalized.benchNotes = batch.benchNotes || normalized.benchNotes;
    setForm(normalized);
    setEditingBatchId(batch.id);
    setActiveTab('calculadora');
    mainScrollRef.current?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  };

  const handleDuplicateBatchToBench = (batch: SavedBatch) => {
    const normalized = normalizeBatchForm(batch.form);
    normalized.benchNotes = batch.benchNotes || normalized.benchNotes;
    normalized.batchCode = '';
    normalized.startDate = getTodayIsoDate();
    normalized.recoveredVolumeMl = '';
    setForm(normalized);
    setEditingBatchId(null);
    setActiveTab('calculadora');
    mainScrollRef.current?.scrollTo(0, 0);
    window.scrollTo(0, 0);
    showSnackbar('Receita carregada na bancada como nova leva.');
  };

  const handleExitEditMode = () => {
    setEditingBatchId(null);
    setForm(createInitialBatchForm(preferences, bases));
    showSnackbar('Modo edição encerrado.');
  };

  const handleUpdateBatchStatus = (id: string, status: BatchStatus) => {
    const next = batches.map((b) => (b.id === id ? { ...b, status } : b));
    setBatches(next);
    if (!saveBatchesToStorage(next)) {
      showSnackbar(STORAGE_WRITE_ERROR_MESSAGE);
    }
  };

  const handleDeleteBatch = (id: string) => {
    const idx = batches.findIndex((b) => b.id === id);
    if (idx === -1) return;
    const removed = batches[idx];
    const wasEditing = editingBatchId === id;

    const next = batches.filter((b) => b.id !== id);
    setBatches(next);
    if (!saveBatchesToStorage(next)) {
      showSnackbar(STORAGE_WRITE_ERROR_MESSAGE);
      return;
    }
    if (wasEditing) {
      setEditingBatchId(null);
    }

    const displayLabel = formatBatchDisplayName(removed.form);
    showSnackbar(`${displayLabel} excluído.`, {
      undoLabel: 'Desfazer',
      durationMs: 6000,
      onUndo: () => {
        setBatches((curr) => {
          if (curr.some((b) => b.id === removed.id)) return curr;
          const restored = [...curr];
          restored.splice(Math.min(idx, restored.length), 0, removed);
          if (!saveBatchesToStorage(restored)) {
            showSnackbar(STORAGE_WRITE_ERROR_MESSAGE);
          }
          return restored;
        });
        if (wasEditing) {
          setEditingBatchId(removed.id);
        }
      },
    });
  };

  const handleImportBackup = (payload: BackupPayload) => {
    const prevSnapshot = {
      library,
      bases,
      preferences,
      batches,
      cmvSheets,
      editingBatchId,
      editingCmvId,
    };

    const nextLibrary =
      payload.library.length > 0 ? payload.library : [...DEFAULT_BOTANICALS];
    const nextBases = payload.bases.length > 0 ? payload.bases : [...DEFAULT_BASES];
    const nextPrefs = payload.preferences
      ? normalizeBenchPreferences(payload.preferences)
      : preferences;
    const sortedBatches = [...payload.batches].sort((a, b) =>
      b.savedAt.localeCompare(a.savedAt)
    );
    const nextCmvSheets =
      payload.cmvSheets !== undefined
        ? [...payload.cmvSheets].sort((a, b) => b.savedAt.localeCompare(a.savedAt))
        : cmvSheets;

    setLibrary(nextLibrary);
    setBases(nextBases);
    if (payload.preferences) {
      setPreferences(nextPrefs);
    }
    setBatches(sortedBatches);
    setEditingBatchId(null);
    if (payload.cmvSheets !== undefined) {
      setCmvSheets(nextCmvSheets);
      setEditingCmvId(null);
    }

    const savedAll =
      saveLibraryToStorage(nextLibrary) &&
      saveBasesToStorage(nextBases) &&
      (!payload.preferences || savePreferencesToStorage(nextPrefs)) &&
      saveBatchesToStorage(sortedBatches) &&
      (payload.cmvSheets === undefined || saveCmvSheetsToStorage(nextCmvSheets));

    if (!savedAll) {
      showSnackbar(STORAGE_WRITE_ERROR_MESSAGE);
      return;
    }

    showSnackbar(
      `Backup restaurado (${sortedBatches.length} ${
        sortedBatches.length === 1 ? 'lote' : 'lotes'
      }).`,
      {
        undoLabel: 'Desfazer',
        durationMs: 6000,
        onUndo: () => {
          setLibrary(prevSnapshot.library);
          setBases(prevSnapshot.bases);
          setPreferences(prevSnapshot.preferences);
          setBatches(prevSnapshot.batches);
          setCmvSheets(prevSnapshot.cmvSheets);
          setEditingBatchId(prevSnapshot.editingBatchId);
          setEditingCmvId(prevSnapshot.editingCmvId);
          saveLibraryToStorage(prevSnapshot.library);
          saveBasesToStorage(prevSnapshot.bases);
          savePreferencesToStorage(prevSnapshot.preferences);
          saveBatchesToStorage(prevSnapshot.batches);
          saveCmvSheetsToStorage(prevSnapshot.cmvSheets);
        },
      }
    );
  };

  const handleInstantClear = () => {
    const snapshotForm = cloneBatchForm(form);
    const snapshotEditingId = editingBatchId;

    setForm(createInitialBatchForm(preferences, bases));
    setEditingBatchId(null);

    showSnackbar('Campos da bancada limpos.', {
      undoLabel: 'Desfazer',
      durationMs: 6000,
      onUndo: () => {
        setForm(snapshotForm);
        setEditingBatchId(snapshotEditingId);
      },
    });
  };

  const handleTabChange = (tab: AppTab) => {
    setActiveTab(tab);
    setMobileSheetOpen(false);
    mainScrollRef.current?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  };

  const navItems: { id: AppTab; label: string; count?: number }[] = [
    { id: 'calculadora', label: 'Infusões' },
    { id: 'cmv', label: 'CMV', count: cmvSheets.length > 0 ? cmvSheets.length : undefined },
    { id: 'biblioteca', label: 'Biblioteca', count: library.length + bases.length },
    { id: 'lotes', label: 'Lotes', count: batches.length },
  ];

  const cmvCanSave =
    (cmvForm.name.trim().length > 0 || cmvForm.ingredients.length > 0) &&
    !cmvResult.issues.some((i) => i.severity === 'error');

  return (
    <div className="lagarto-app-shell min-h-[100dvh] overflow-x-clip bg-paper text-ink flex flex-col">
      {/* Top Bar (solid theme-synced header preserving iOS standalone safe-area inset) */}
      <header className="lagarto-header shrink-0 md:sticky md:top-0 z-30 border-b border-hairline">
        <div className="max-w-7xl mx-auto lagarto-safe-x min-h-[44px] flex items-center justify-between gap-3">
          {/* Brand Wordmark */}
          <button
            type="button"
            onClick={() => handleTabChange('calculadora')}
            className="flex items-center gap-2.5 text-left min-w-0 shrink-0 cursor-pointer"
          >
            <LagartoMark className="w-7 h-7 sm:w-8 sm:h-8 text-accent shrink-0" />
            <span className="flex flex-col leading-none">
              <span className="font-display text-xl sm:text-2xl font-extrabold uppercase tracking-[0.06em] text-ink leading-none">
                LAGARTO
              </span>
              <span className="mt-0.5 text-[11px] font-sans font-medium text-muted leading-tight whitespace-nowrap">
                Infusões &amp; CMV
              </span>
            </span>
          </button>

          {/* Desktop Navigation + Quick Actions */}
          <div className="hidden md:flex items-center gap-5 ml-auto">
            <nav
              aria-label="Navegação principal"
              role="tablist"
              className="flex items-center gap-5"
            >
              {navItems.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => handleTabChange(tab.id)}
                    className={`relative min-h-[44px] py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active ? 'text-ink font-semibold' : 'text-muted hover:text-ink'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {typeof tab.count === 'number' && (
                      <span className="ml-1.5 font-mono text-xs text-muted tabular-nums">
                        ({tab.count})
                      </span>
                    )}
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 right-0 bottom-0 h-[2.5px] rounded-full bg-accent"
                      />
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="flex items-center gap-2 pl-3 border-l border-hairline">
              {activeTab === 'calculadora' && (
                <button
                  type="button"
                  onClick={handleInstantClear}
                  className="min-h-[44px] px-3 py-1.5 rounded-lg border border-hairline bg-elevated text-muted hover:border-strong hover:text-ink text-xs font-mono flex items-center gap-1.5 transition-colors duration-150 whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Limpar
                </button>
              )}
              <PWAInstallButton />
              <button
                type="button"
                onClick={handleQuickToggleTheme}
                aria-label={resolvedTheme === 'dark' ? 'Ativar tema claro' : 'Ativar modo escuro'}
                title={resolvedTheme === 'dark' ? 'Tema claro' : 'Modo escuro de balcão'}
                className="min-h-[44px] min-w-[44px] rounded-lg border border-hairline bg-elevated text-ink hover:border-strong flex items-center justify-center transition-colors duration-150 shrink-0 cursor-pointer"
              >
                {resolvedTheme === 'dark' ? (
                  <Sun className="w-4 h-4 text-accent" aria-hidden="true" />
                ) : (
                  <Moon className="w-4 h-4 text-muted" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                aria-label="Configurações e Sobre"
                title="Configurações e Sobre"
                className="min-h-[44px] min-w-[44px] rounded-lg border border-hairline bg-elevated text-ink hover:border-strong flex items-center justify-center transition-colors duration-150 shrink-0 cursor-pointer"
              >
                <Settings className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Mobile Header Right Slot */}
          <div className="flex md:hidden items-center gap-1.5 shrink-0">
            {activeTab === 'calculadora' && (
              <button
                type="button"
                onClick={handleInstantClear}
                className="min-h-[44px] px-2.5 py-1.5 rounded-lg border border-hairline bg-elevated text-muted hover:border-strong hover:text-ink text-xs font-mono flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                Limpar
              </button>
            )}
            <button
              type="button"
              onClick={handleQuickToggleTheme}
              aria-label={resolvedTheme === 'dark' ? 'Ativar tema claro' : 'Ativar modo escuro'}
              className="min-h-[44px] min-w-[44px] rounded-lg border border-hairline bg-elevated text-ink hover:border-strong flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="w-4 h-4 text-accent" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4 text-muted" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Configurações e Sobre"
              title="Configurações e Sobre"
              className="min-h-[44px] min-w-[44px] rounded-lg border border-hairline bg-elevated text-ink hover:border-strong flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            >
              <Settings className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Quiet Offline Banner */}
      {!isOnline && (
        <div
          role="status"
          className="shrink-0 bg-inv text-inv-ink text-xs font-mono py-2 lagarto-safe-x text-center flex items-center justify-center gap-2"
        >
          <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Modo offline ativo: cálculos e registros locais funcionando normalmente.</span>
        </div>
      )}

      {/* Fixed Top Mobile / Tablet Live HUD */}
      {activeTab === 'calculadora' && (
        <BenchHud
          result={result}
          variant="mobile"
          onOpenSheet={() => setMobileSheetOpen(true)}
        />
      )}

      {activeTab === 'cmv' && (
        <CmvHud
          result={cmvResult}
          canSave={cmvCanSave}
          isEditing={editingCmvSheet !== null}
          onQuickSave={editingCmvSheet ? handleUpdateCmvSheet : handleSaveCmvSheet}
        />
      )}

      {/* Main Content Workspace */}
      <main
        ref={mainScrollRef}
        className="lagarto-scroll-area flex-1 min-h-0 max-w-7xl w-full mx-auto lagarto-safe-x pt-0 lg:pt-6 md:pb-12"
      >
        {activeTab === 'calculadora' ? (
          <h1 className="sr-only">LAGARTO | Calculadora de Infusões</h1>
        ) : activeTab === 'cmv' ? (
          <h1 className="sr-only">LAGARTO | Calculadora de CMV de Bebidas</h1>
        ) : (
          <div className="pt-5 lg:pt-0 mb-5 max-w-6xl mx-auto">
            <h1 className="font-display text-3xl sm:text-4xl font-bold uppercase tracking-[0.04em] text-ink leading-none">
              {activeTab === 'biblioteca' ? 'Biblioteca' : 'Lotes Salvos'}
            </h1>
          </div>
        )}

        {activeTab === 'calculadora' && (
          <CalculatorTab
            form={form}
            setForm={setForm}
            result={result}
            library={library}
            bases={bases}
            brandName={preferences.brandName}
            editingBatchLabel={editingBatchLabel}
            mobileSheetOpen={mobileSheetOpen}
            onCloseMobileSheet={() => setMobileSheetOpen(false)}
            onExitEditMode={handleExitEditMode}
            onCreateBotanical={handleAddBotanical}
            onCreateBase={handleAddBase}
            onApplyScale={handleApplyScale}
            onSaveBatch={handleSaveBatch}
            onUpdateBatch={handleUpdateBatch}
            onSaveAsCopy={handleSaveAsCopy}
            onCalculateCmv={handleCalculateActiveInfusionCmv}
            onPrintSheet={() => triggerPrint()}
            onNotify={(msg) => showSnackbar(msg)}
            justSaved={justSaved}
          />
        )}

        {activeTab === 'cmv' && (
          <CmvTab
            form={cmvForm}
            setForm={setCmvForm}
            result={cmvResult}
            sheets={cmvSheets}
            editingSheetLabel={editingCmvLabel}
            activeInfusionForm={form}
            activeInfusionResult={result}
            savedBatches={batches}
            bases={bases}
            library={library}
            brandName={preferences.brandName}
            onSaveSheet={handleSaveCmvSheet}
            onUpdateSheet={handleUpdateCmvSheet}
            onSaveSheetAsCopy={handleSaveCmvSheetAsCopy}
            onEditSheet={handleEditCmvSheet}
            onDuplicateSheet={handleDuplicateCmvSheet}
            onDeleteSheet={handleDeleteCmvSheet}
            onExitEditMode={() => {
              setEditingCmvId(null);
              setCmvForm(createInitialCmvForm(cmvForm.mode));
              showSnackbar('Modo edição CMV encerrado.');
            }}
            onClearForm={handleClearCmvForm}
            onNotify={(msg) => showSnackbar(msg)}
            justSaved={justSavedCmv}
          />
        )}

        {activeTab === 'biblioteca' && (
          <FruitLibraryTab
            library={library}
            bases={bases}
            onAdd={handleAddBotanical}
            onUpdate={handleUpdateBotanical}
            onDelete={handleDeleteBotanical}
            onRestoreDefaults={handleRestoreDefaultBotanicals}
            onAddBase={handleAddBase}
            onUpdateBase={handleUpdateBase}
            onDeleteBase={handleDeleteBase}
            onRestoreDefaultBases={handleRestoreDefaultBases}
          />
        )}

        {activeTab === 'lotes' && (
          <SavedBatchesTab
            batches={batches}
            cmvSheets={cmvSheets}
            library={library}
            bases={bases}
            preferences={preferences}
            onEditBatch={handleEditBatch}
            onDuplicateBatch={handleDuplicateBatchToBench}
            onCalculateBatchCmv={handleCalculateBatchCmv}
            onUpdateBatchStatus={handleUpdateBatchStatus}
            onDeleteBatch={handleDeleteBatch}
            onImportBackup={handleImportBackup}
            onPrintBatch={(payload) => triggerPrint(payload)}
            onNotify={(msg) => showSnackbar(msg)}
            onGoToCalculator={() => handleTabChange('calculadora')}
          />
        )}
      </main>

      {/* Unified 6-Second Undo Snackbar */}
      {snackbar && (
        <div
          role="status"
          aria-live="polite"
          data-testid="undo-snackbar"
          className="no-print fixed bottom-20 md:bottom-6 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-md z-40 rounded-xl bg-inv text-inv-ink px-4 py-3 flex items-center justify-between gap-4 shadow-xl animate-sheet-up"
        >
          <span className="text-xs font-mono leading-snug">{snackbar.message}</span>
          {snackbar.onUndo && (
            <button
              type="button"
              onClick={() => {
                const fn = snackbar.onUndo;
                dismissSnackbar();
                fn?.();
              }}
              className="min-h-[44px] px-3 py-1 rounded-lg bg-accent text-accent-ink text-xs font-mono font-bold flex items-center gap-1.5 hover:bg-accent-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              {snackbar.undoLabel ?? 'Desfazer'}
            </button>
          )}
        </div>
      )}

      {/* Mobile 4-Tab Bottom Navigation */}
      <nav
        aria-label="Navegação inferior"
        role="tablist"
        className="lagarto-mobile-tabbar no-print md:hidden shrink-0 z-30 bg-card border-t border-hairline pb-safe"
      >
        <div
          className="grid grid-cols-4 h-[56px]"
          style={{
            paddingLeft: 'env(safe-area-inset-left, 0px)',
            paddingRight: 'env(safe-area-inset-right, 0px)',
          }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'calculadora'}
            onClick={() => handleTabChange('calculadora')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
              activeTab === 'calculadora'
                ? 'text-accent font-semibold bg-accent-soft/55'
                : 'text-muted'
            }`}
          >
            <Calculator className="w-5 h-5" aria-hidden="true" />
            <span className="text-[11px] leading-none whitespace-nowrap">Infusões</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'cmv'}
            onClick={() => handleTabChange('cmv')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-1 border-l border-hairline/60 transition-colors cursor-pointer ${
              activeTab === 'cmv' ? 'text-accent font-semibold bg-accent-soft/55' : 'text-muted'
            }`}
          >
            <Coins className="w-5 h-5" aria-hidden="true" />
            <span className="text-[11px] leading-none whitespace-nowrap">CMV</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'biblioteca'}
            onClick={() => handleTabChange('biblioteca')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-1 border-x border-hairline/60 transition-colors cursor-pointer ${
              activeTab === 'biblioteca'
                ? 'text-accent font-semibold bg-accent-soft/55'
                : 'text-muted'
            }`}
          >
            <BookOpen className="w-5 h-5" aria-hidden="true" />
            <span className="text-[11px] leading-none whitespace-nowrap">Biblioteca</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'lotes'}
            onClick={() => handleTabChange('lotes')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
              activeTab === 'lotes' ? 'text-accent font-semibold bg-accent-soft/55' : 'text-muted'
            }`}
          >
            <Archive className="w-5 h-5" aria-hidden="true" />
            <span className="text-[11px] leading-none whitespace-nowrap">
              Lotes ({batches.length})
            </span>
          </button>
        </div>
      </nav>

      {/* Unified Settings & About Modal */}
      <SettingsAboutModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        preferences={preferences}
        bases={bases}
        onSavePreferences={handleSavePreferences}
        uiDensity={uiDensity}
        adaptiveInfo={adaptiveLayout}
        onChangeUiDensity={handleChangeUiDensity}
        uiTheme={uiTheme}
        resolvedTheme={resolvedTheme}
        onChangeUiTheme={handleChangeUiTheme}
      />

      {/* Single Dedicated A4 Print Portal */}
      {typeof document !== 'undefined' &&
        activePrintPayload &&
        createPortal(
          <div className="lagarto-print-only bg-[#FFFFFF] text-[#111111] p-2">
            <CompleteSheetContent
              form={activePrintPayload.form}
              result={activePrintPayload.result}
              brandName={preferences.brandName}
              statusLabel={activePrintPayload.statusLabel}
              variant="print"
              hideTestId
            />
          </div>,
          document.body
        )}
    </div>
  );
}
