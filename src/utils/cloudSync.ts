import type { User } from 'firebase/auth';
import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  BaseLiquidItem,
  BenchPreferences,
  BotanicalItem,
  SavedBatch,
  SavedCmvSheet,
  SavedPreBatchRecipe,
} from '../types/infusion';
import type {
  ActiveWorkspaceSelection,
  BarInvitePreview,
  BarMemberRole,
  BarWorkspace,
} from '../types/workspace';
import { normalizeSavedCmvSheet } from './cmvMath';
import {
  normalizeBaseLiquidItem,
  normalizeBenchPreferences,
  normalizeBotanicalItem,
  normalizeSavedBatch,
} from './infusionMath';
import { normalizeSavedPreBatchRecipe } from './preBatchMath';

export interface CloudWorkspaceScope {
  kind: 'personal' | 'bar';
  uid: string;
  barId?: string;
}

export interface LocalWorkspaceSnapshot {
  library: BotanicalItem[];
  bases: BaseLiquidItem[];
  preferences: BenchPreferences;
  batches: SavedBatch[];
  preBatchRecipes: SavedPreBatchRecipe[];
  cmvSheets: SavedCmvSheet[];
}

function resolveScopePrefix(scope: CloudWorkspaceScope): string {
  if (scope.kind === 'bar' && scope.barId) {
    return `bars/${scope.barId}`;
  }
  return `users/${scope.uid}`;
}

function sanitizeForFirestore<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function generateInviteCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let code = '';
  for (let i = 0; i < bytes.length; i += 1) {
    code += alphabet[bytes[i] % alphabet.length];
  }
  return code;
}

export function normalizeInviteCodeInput(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12);
}

export async function ensureUserProfile(
  user: User,
  defaultPreferences: BenchPreferences
): Promise<void> {
  const userPath = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    const displayName = (user.displayName || 'Bartender').trim().slice(0, 120);
    const photoURL = (user.photoURL || '').slice(0, 2048);

    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        photoURL,
        preferences: sanitizeForFirestore(normalizeBenchPreferences(defaultPreferences)),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName,
        photoURL,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }
}

export async function saveUserPreferencesToCloud(
  uid: string,
  preferences: BenchPreferences
): Promise<void> {
  const userPath = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      preferences: sanitizeForFirestore(normalizeBenchPreferences(preferences)),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, userPath);
  }
}

function normalizeBarDoc(id: string, raw: Record<string, unknown>): BarWorkspace {
  const memberIds = Array.isArray(raw.memberIds)
    ? raw.memberIds.filter((x): x is string => typeof x === 'string')
    : [];
  const rawRoles =
    raw.memberRoles && typeof raw.memberRoles === 'object'
      ? (raw.memberRoles as Record<string, unknown>)
      : {};
  const memberRoles: Record<string, BarMemberRole> = {};
  Object.entries(rawRoles).forEach(([k, v]) => {
    if (v === 'admin' || v === 'bartender') {
      memberRoles[k] = v;
    }
  });

  const rawNames =
    raw.memberNames && typeof raw.memberNames === 'object'
      ? (raw.memberNames as Record<string, unknown>)
      : {};
  const memberNames: Record<string, string> = {};
  Object.entries(rawNames).forEach(([k, v]) => {
    if (typeof v === 'string') {
      memberNames[k] = v;
    }
  });

  return {
    id,
    name: typeof raw.name === 'string' ? raw.name : 'Bar sem nome',
    ownerId: typeof raw.ownerId === 'string' ? raw.ownerId : '',
    memberIds,
    memberRoles,
    memberNames,
    allowTeamCmv: raw.allowTeamCmv === true,
    inviteCode: typeof raw.inviteCode === 'string' ? raw.inviteCode : '',
  };
}

export function subscribeUserBars(
  uid: string,
  onBars: (bars: BarWorkspace[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'bars'), where('memberIds', 'array-contains', uid));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => normalizeBarDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
      onBars(list);
    },
    (err) => {
      onError(err);
    }
  );
}

export interface WorkspaceSubscriptionCallbacks {
  onCatalog: (data: {
    library: BotanicalItem[] | null;
    bases: BaseLiquidItem[] | null;
    preferences: BenchPreferences | null;
    exists: boolean;
  }) => void;
  onBatches: (batches: SavedBatch[]) => void;
  onPreBatchRecipes: (recipes: SavedPreBatchRecipe[]) => void;
  onCmvSheets: (sheets: SavedCmvSheet[]) => void;
  onError: (err: unknown) => void;
}

interface PricingEntry {
  purchasePriceBrl?: number;
  purchasePackageSize?: number;
}

interface BarPricingMap {
  botanicalPrices: Record<string, PricingEntry>;
  basePrices: Record<string, PricingEntry>;
}

function stripBotanicalPricing(item: BotanicalItem): BotanicalItem {
  const { purchasePriceBrl: _p, purchasePackageSize: _s, ...rest } = item;
  void _p;
  void _s;
  return rest;
}

function stripBasePricing(item: BaseLiquidItem): BaseLiquidItem {
  const { purchasePriceBrl: _p, purchasePackageSize: _s, ...rest } = item;
  void _p;
  void _s;
  return rest;
}

function extractBarPricingMap(library: BotanicalItem[], bases: BaseLiquidItem[]): BarPricingMap {
  const botanicalPrices: Record<string, PricingEntry> = {};
  library.forEach((item) => {
    if (item.purchasePriceBrl !== undefined || item.purchasePackageSize !== undefined) {
      botanicalPrices[item.id] = {
        ...(item.purchasePriceBrl !== undefined ? { purchasePriceBrl: item.purchasePriceBrl } : {}),
        ...(item.purchasePackageSize !== undefined
          ? { purchasePackageSize: item.purchasePackageSize }
          : {}),
      };
    }
  });
  const basePrices: Record<string, PricingEntry> = {};
  bases.forEach((item) => {
    if (item.purchasePriceBrl !== undefined || item.purchasePackageSize !== undefined) {
      basePrices[item.id] = {
        ...(item.purchasePriceBrl !== undefined ? { purchasePriceBrl: item.purchasePriceBrl } : {}),
        ...(item.purchasePackageSize !== undefined
          ? { purchasePackageSize: item.purchasePackageSize }
          : {}),
      };
    }
  });
  return { botanicalPrices, basePrices };
}

function applyPricingToCatalog(
  library: BotanicalItem[] | null,
  bases: BaseLiquidItem[] | null,
  pricing: BarPricingMap | null
): { library: BotanicalItem[] | null; bases: BaseLiquidItem[] | null } {
  if (!pricing) return { library, bases };
  const mergedLibrary = library
    ? library.map((item) => {
        const entry = pricing.botanicalPrices[item.id];
        if (!entry) return item;
        return {
          ...item,
          ...(entry.purchasePriceBrl !== undefined
            ? { purchasePriceBrl: entry.purchasePriceBrl }
            : {}),
          ...(entry.purchasePackageSize !== undefined
            ? { purchasePackageSize: entry.purchasePackageSize }
            : {}),
        };
      })
    : null;
  const mergedBases = bases
    ? bases.map((item) => {
        const entry = pricing.basePrices[item.id];
        if (!entry) return item;
        return {
          ...item,
          ...(entry.purchasePriceBrl !== undefined
            ? { purchasePriceBrl: entry.purchasePriceBrl }
            : {}),
          ...(entry.purchasePackageSize !== undefined
            ? { purchasePackageSize: entry.purchasePackageSize }
            : {}),
        };
      })
    : null;
  return { library: mergedLibrary, bases: mergedBases };
}

export function subscribeWorkspaceData(
  scope: CloudWorkspaceScope,
  canReadCmv: boolean,
  callbacks: WorkspaceSubscriptionCallbacks
): Unsubscribe {
  const prefix = resolveScopePrefix(scope);
  const unsubs: Unsubscribe[] = [];

  let latestCatalog: {
    library: BotanicalItem[] | null;
    bases: BaseLiquidItem[] | null;
    preferences: BenchPreferences | null;
    exists: boolean;
  } | null = null;
  let latestBarPricing: BarPricingMap | null = null;

  const emitCatalog = () => {
    if (!latestCatalog) return;
    if (!latestCatalog.exists) {
      callbacks.onCatalog(latestCatalog);
      return;
    }
    if (scope.kind === 'bar' && canReadCmv) {
      const merged = applyPricingToCatalog(
        latestCatalog.library,
        latestCatalog.bases,
        latestBarPricing
      );
      callbacks.onCatalog({
        library: merged.library,
        bases: merged.bases,
        preferences: latestCatalog.preferences,
        exists: true,
      });
      return;
    }
    callbacks.onCatalog(latestCatalog);
  };

  // 1. Catalog document
  const catalogRef =
    scope.kind === 'bar' && scope.barId
      ? doc(db, 'bars', scope.barId, 'catalog', 'main')
      : doc(db, 'users', scope.uid, 'catalog', 'main');

  unsubs.push(
    onSnapshot(
      catalogRef,
      (snap) => {
        if (!snap.exists()) {
          latestCatalog = {
            library: null,
            bases: null,
            preferences: null,
            exists: false,
          };
          emitCatalog();
          return;
        }
        const data = snap.data() as Record<string, unknown>;
        const library = Array.isArray(data.library)
          ? data.library
              .map((item, i) => normalizeBotanicalItem(item, `cloud-fruit-${i + 1}`))
              .filter((x): x is BotanicalItem => x !== null)
          : null;
        const bases = Array.isArray(data.bases)
          ? data.bases
              .map((item, i) => normalizeBaseLiquidItem(item, `cloud-base-${i + 1}`))
              .filter((x): x is BaseLiquidItem => x !== null)
          : null;
        const preferences =
          data.preferences && typeof data.preferences === 'object'
            ? normalizeBenchPreferences(data.preferences)
            : null;
        latestCatalog = { library, bases, preferences, exists: true };
        emitCatalog();
      },
      (err) => {
        callbacks.onError(err);
      }
    )
  );

  // 1b. Bar CMV Pricing document (only subscribed when caller has CMV access)
  if (scope.kind === 'bar' && scope.barId && canReadCmv) {
    const pricingRef = doc(db, 'bars', scope.barId, 'cmvPricing', 'main');
    unsubs.push(
      onSnapshot(
        pricingRef,
        (snap) => {
          if (!snap.exists()) {
            latestBarPricing = null;
          } else {
            const data = snap.data() as Record<string, unknown>;
            latestBarPricing = {
              botanicalPrices:
                data.botanicalPrices && typeof data.botanicalPrices === 'object'
                  ? (data.botanicalPrices as Record<string, PricingEntry>)
                  : {},
              basePrices:
                data.basePrices && typeof data.basePrices === 'object'
                  ? (data.basePrices as Record<string, PricingEntry>)
                  : {},
            };
          }
          emitCatalog();
        },
        (err) => {
          callbacks.onError(err);
        }
      )
    );
  }

  // 2. Infusion batches
  const batchesCol =
    scope.kind === 'bar' && scope.barId
      ? collection(db, 'bars', scope.barId, 'batches')
      : collection(db, 'users', scope.uid, 'batches');

  unsubs.push(
    onSnapshot(
      batchesCol,
      (snap) => {
        const list = snap.docs
          .map((d) => normalizeSavedBatch({ id: d.id, ...d.data() }, d.id))
          .filter((x): x is SavedBatch => x !== null)
          .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
        callbacks.onBatches(list);
      },
      (err) => {
        callbacks.onError(err);
      }
    )
  );

  // 3. Pre-Batch recipes
  const pbCol =
    scope.kind === 'bar' && scope.barId
      ? collection(db, 'bars', scope.barId, 'preBatchRecipes')
      : collection(db, 'users', scope.uid, 'preBatchRecipes');

  unsubs.push(
    onSnapshot(
      pbCol,
      (snap) => {
        const list = snap.docs
          .map((d) => normalizeSavedPreBatchRecipe({ id: d.id, ...d.data() }, d.id))
          .filter((x): x is SavedPreBatchRecipe => x !== null)
          .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
        callbacks.onPreBatchRecipes(list);
      },
      (err) => {
        callbacks.onError(err);
      }
    )
  );

  // 4. CMV sheets (only subscribe when caller has CMV permission in this workspace)
  if (canReadCmv) {
    const cmvCol =
      scope.kind === 'bar' && scope.barId
        ? collection(db, 'bars', scope.barId, 'cmvSheets')
        : collection(db, 'users', scope.uid, 'cmvSheets');

    unsubs.push(
      onSnapshot(
        cmvCol,
        (snap) => {
          const list = snap.docs
            .map((d) => normalizeSavedCmvSheet({ id: d.id, ...d.data() }, d.id))
            .filter((x): x is SavedCmvSheet => x !== null)
            .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
          callbacks.onCmvSheets(list);
        },
        (err) => {
          callbacks.onError(err);
        }
      )
    );
  } else {
    callbacks.onCmvSheets([]);
  }

  void prefix;

  return () => {
    unsubs.forEach((fn) => fn());
  };
}

export async function syncCatalogToCloud(
  scope: CloudWorkspaceScope,
  library: BotanicalItem[],
  bases: BaseLiquidItem[],
  preferences: BenchPreferences,
  canWriteBarPricing = true
): Promise<void> {
  const path = `${resolveScopePrefix(scope)}/catalog/main`;
  const ref =
    scope.kind === 'bar' && scope.barId
      ? doc(db, 'bars', scope.barId, 'catalog', 'main')
      : doc(db, 'users', scope.uid, 'catalog', 'main');
  try {
    const catalogLibrary =
      scope.kind === 'bar' ? library.map(stripBotanicalPricing) : library;
    const catalogBases = scope.kind === 'bar' ? bases.map(stripBasePricing) : bases;

    await setDoc(ref, {
      library: sanitizeForFirestore(catalogLibrary),
      bases: sanitizeForFirestore(catalogBases),
      preferences: sanitizeForFirestore(normalizeBenchPreferences(preferences)),
      updatedBy: scope.uid,
      updatedAt: serverTimestamp(),
    });

    if (scope.kind === 'bar' && scope.barId && canWriteBarPricing) {
      const pricingMap = extractBarPricingMap(library, bases);
      await setDoc(doc(db, 'bars', scope.barId, 'cmvPricing', 'main'), {
        botanicalPrices: sanitizeForFirestore(pricingMap.botanicalPrices),
        basePrices: sanitizeForFirestore(pricingMap.basePrices),
        updatedBy: scope.uid,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function upsertBatchInCloud(
  scope: CloudWorkspaceScope,
  batch: SavedBatch
): Promise<void> {
  const path = `${resolveScopePrefix(scope)}/batches/${batch.id}`;
  const ref =
    scope.kind === 'bar' && scope.barId
      ? doc(db, 'bars', scope.barId, 'batches', batch.id)
      : doc(db, 'users', scope.uid, 'batches', batch.id);
  try {
    await setDoc(ref, {
      ...sanitizeForFirestore(batch),
      updatedBy: scope.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteBatchInCloud(
  scope: CloudWorkspaceScope,
  batchId: string
): Promise<void> {
  const path = `${resolveScopePrefix(scope)}/batches/${batchId}`;
  const ref =
    scope.kind === 'bar' && scope.barId
      ? doc(db, 'bars', scope.barId, 'batches', batchId)
      : doc(db, 'users', scope.uid, 'batches', batchId);
  try {
    await deleteDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function upsertPreBatchInCloud(
  scope: CloudWorkspaceScope,
  recipe: SavedPreBatchRecipe
): Promise<void> {
  const path = `${resolveScopePrefix(scope)}/preBatchRecipes/${recipe.id}`;
  const ref =
    scope.kind === 'bar' && scope.barId
      ? doc(db, 'bars', scope.barId, 'preBatchRecipes', recipe.id)
      : doc(db, 'users', scope.uid, 'preBatchRecipes', recipe.id);
  try {
    await setDoc(ref, {
      ...sanitizeForFirestore(recipe),
      updatedBy: scope.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deletePreBatchInCloud(
  scope: CloudWorkspaceScope,
  recipeId: string
): Promise<void> {
  const path = `${resolveScopePrefix(scope)}/preBatchRecipes/${recipeId}`;
  const ref =
    scope.kind === 'bar' && scope.barId
      ? doc(db, 'bars', scope.barId, 'preBatchRecipes', recipeId)
      : doc(db, 'users', scope.uid, 'preBatchRecipes', recipeId);
  try {
    await deleteDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function upsertCmvSheetInCloud(
  scope: CloudWorkspaceScope,
  sheet: SavedCmvSheet
): Promise<void> {
  const path = `${resolveScopePrefix(scope)}/cmvSheets/${sheet.id}`;
  const ref =
    scope.kind === 'bar' && scope.barId
      ? doc(db, 'bars', scope.barId, 'cmvSheets', sheet.id)
      : doc(db, 'users', scope.uid, 'cmvSheets', sheet.id);
  try {
    await setDoc(ref, {
      ...sanitizeForFirestore(sheet),
      updatedBy: scope.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteCmvSheetInCloud(
  scope: CloudWorkspaceScope,
  sheetId: string
): Promise<void> {
  const path = `${resolveScopePrefix(scope)}/cmvSheets/${sheetId}`;
  const ref =
    scope.kind === 'bar' && scope.barId
      ? doc(db, 'bars', scope.barId, 'cmvSheets', sheetId)
      : doc(db, 'users', scope.uid, 'cmvSheets', sheetId);
  try {
    await deleteDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

/**
 * Uploads a full local snapshot (catalog + saved batches + pre-batch + optional CMV) into the chosen cloud scope.
 */
export async function migrateLocalDataToCloud(
  scope: CloudWorkspaceScope,
  snapshot: LocalWorkspaceSnapshot,
  includeCmv: boolean
): Promise<void> {
  const prefix = resolveScopePrefix(scope);
  try {
    await syncCatalogToCloud(
      scope,
      snapshot.library,
      snapshot.bases,
      snapshot.preferences,
      includeCmv
    );

    const ops: { ref: ReturnType<typeof doc>; data: Record<string, unknown> }[] = [];

    snapshot.batches.forEach((b) => {
      const ref =
        scope.kind === 'bar' && scope.barId
          ? doc(db, 'bars', scope.barId, 'batches', b.id)
          : doc(db, 'users', scope.uid, 'batches', b.id);
      ops.push({
        ref,
        data: { ...sanitizeForFirestore(b), updatedBy: scope.uid, updatedAt: serverTimestamp() },
      });
    });

    snapshot.preBatchRecipes.forEach((r) => {
      const ref =
        scope.kind === 'bar' && scope.barId
          ? doc(db, 'bars', scope.barId, 'preBatchRecipes', r.id)
          : doc(db, 'users', scope.uid, 'preBatchRecipes', r.id);
      ops.push({
        ref,
        data: { ...sanitizeForFirestore(r), updatedBy: scope.uid, updatedAt: serverTimestamp() },
      });
    });

    if (includeCmv) {
      snapshot.cmvSheets.forEach((s) => {
        const ref =
          scope.kind === 'bar' && scope.barId
            ? doc(db, 'bars', scope.barId, 'cmvSheets', s.id)
            : doc(db, 'users', scope.uid, 'cmvSheets', s.id);
        ops.push({
          ref,
          data: { ...sanitizeForFirestore(s), updatedBy: scope.uid, updatedAt: serverTimestamp() },
        });
      });
    }

    // Firestore writeBatch limit is 500 ops; chunk cleanly at 400
    for (let i = 0; i < ops.length; i += 400) {
      const chunk = ops.slice(i, i + 400);
      const batch = writeBatch(db);
      chunk.forEach(({ ref, data }) => {
        batch.set(ref, data);
      });
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, prefix);
  }
}

export async function createBarWorkspace(
  uid: string,
  displayName: string,
  barName: string,
  allowTeamCmv: boolean,
  seedCatalog: { library: BotanicalItem[]; bases: BaseLiquidItem[]; preferences: BenchPreferences }
): Promise<BarWorkspace> {
  const cleanName = barName.trim().slice(0, 100);
  if (!cleanName) {
    throw new Error('Informe o nome do bar ou equipe.');
  }

  const barId = `bar-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const inviteCode = generateInviteCode();
  const cleanMemberName = (displayName || 'Admin').trim().slice(0, 100);

  const barPath = `bars/${barId}`;
  try {
    await setDoc(doc(db, 'bars', barId), {
      id: barId,
      name: cleanName,
      ownerId: uid,
      memberIds: [uid],
      memberRoles: { [uid]: 'admin' },
      memberNames: { [uid]: cleanMemberName },
      allowTeamCmv,
      inviteCode,
      lastJoinCode: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await setDoc(doc(db, 'barInvites', inviteCode), {
      code: inviteCode,
      barId,
      barName: cleanName,
      createdBy: uid,
      active: true,
      createdAt: serverTimestamp(),
    });

    await syncCatalogToCloud(
      { kind: 'bar', uid, barId },
      seedCatalog.library,
      seedCatalog.bases,
      { ...seedCatalog.preferences, brandName: cleanName }
    );

    return {
      id: barId,
      name: cleanName,
      ownerId: uid,
      memberIds: [uid],
      memberRoles: { [uid]: 'admin' },
      memberNames: { [uid]: cleanMemberName },
      allowTeamCmv,
      inviteCode,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, barPath);
  }
}

export async function lookupBarInvite(rawCode: string): Promise<BarInvitePreview | null> {
  const code = normalizeInviteCodeInput(rawCode);
  if (code.length < 6) return null;
  const path = `barInvites/${code}`;
  try {
    const snap = await getDoc(doc(db, 'barInvites', code));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    return {
      code,
      barId: typeof data.barId === 'string' ? data.barId : '',
      barName: typeof data.barName === 'string' ? data.barName : 'Bar',
      active: data.active === true,
    };
  } catch (err) {
    if (
      err &&
      typeof err === 'object' &&
      'code' in err &&
      (err as { code?: unknown }).code === 'permission-denied'
    ) {
      return null;
    }
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function joinBarWithInvite(
  rawCode: string,
  uid: string,
  displayName: string
): Promise<{ barId: string; barName: string }> {
  const invite = await lookupBarInvite(rawCode);
  if (!invite || !invite.active || !invite.barId) {
    throw new Error('Código de convite inválido ou expirado.');
  }

  const barPath = `bars/${invite.barId}`;
  const cleanName = (displayName || 'Bartender').trim().slice(0, 100);
  try {
    await updateDoc(doc(db, 'bars', invite.barId), {
      memberIds: arrayUnion(uid),
      [`memberRoles.${uid}`]: 'bartender',
      [`memberNames.${uid}`]: cleanName,
      lastJoinCode: `${invite.code}:${uid}`,
      updatedAt: serverTimestamp(),
    });
    return { barId: invite.barId, barName: invite.barName };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, barPath);
  }
}

export async function updateBarSettings(
  barId: string,
  updates: { name?: string; allowTeamCmv?: boolean }
): Promise<void> {
  const path = `bars/${barId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (typeof updates.name === 'string' && updates.name.trim()) {
    payload.name = updates.name.trim().slice(0, 100);
  }
  if (typeof updates.allowTeamCmv === 'boolean') {
    payload.allowTeamCmv = updates.allowTeamCmv;
  }
  try {
    await updateDoc(doc(db, 'bars', barId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function rotateBarInviteCode(bar: BarWorkspace, uid: string): Promise<string> {
  const newCode = generateInviteCode();
  const barPath = `bars/${bar.id}`;
  try {
    await setDoc(doc(db, 'barInvites', newCode), {
      code: newCode,
      barId: bar.id,
      barName: bar.name,
      createdBy: uid,
      active: true,
      createdAt: serverTimestamp(),
    });

    await updateDoc(doc(db, 'bars', bar.id), {
      inviteCode: newCode,
      updatedAt: serverTimestamp(),
    });

    if (bar.inviteCode && bar.inviteCode !== newCode) {
      try {
        await updateDoc(doc(db, 'barInvites', bar.inviteCode), { active: false });
      } catch {
        // Ignore if old invite already removed
      }
    }

    return newCode;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, barPath);
  }
}

export async function updateBarMemberRole(
  barId: string,
  targetUid: string,
  role: BarMemberRole
): Promise<void> {
  const path = `bars/${barId}`;
  try {
    await updateDoc(doc(db, 'bars', barId), {
      [`memberRoles.${targetUid}`]: role,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function removeBarMember(barId: string, targetUid: string): Promise<void> {
  const path = `bars/${barId}`;
  try {
    await updateDoc(doc(db, 'bars', barId), {
      memberIds: arrayRemove(targetUid),
      [`memberRoles.${targetUid}`]: deleteField(),
      [`memberNames.${targetUid}`]: deleteField(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function leaveBarWorkspace(barId: string, uid: string): Promise<void> {
  await removeBarMember(barId, uid);
}

export function selectionToCloudScope(
  selection: ActiveWorkspaceSelection,
  uid: string | null
): CloudWorkspaceScope | null {
  if (!uid || selection.kind === 'local') return null;
  if (selection.kind === 'bar') {
    return { kind: 'bar', uid, barId: selection.barId };
  }
  return { kind: 'personal', uid };
}
