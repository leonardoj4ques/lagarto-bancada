import type { BatchStatus, SavedBatch } from '../types/infusion';
import { getTodayIsoDate } from './infusionMath';

export interface MacerationCountdown {
  kind: 'upcoming' | 'today' | 'overdue';
  daysDiff: number; // positive = remaining, 0 = today, negative = days past due
  label: string;
}

function parseIsoDateUtcMs(isoDate: string | null | undefined): number | null {
  if (!isoDate) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) return null;
  const ms = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isFinite(ms) ? ms : null;
}

const MS_PER_DAY = 86_400_000;

/**
 * Computes maceration filter countdown for batches still in 'macerando' status.
 * Returns null for filtered/bottled batches or batches without a valid filter date.
 */
export function getMacerationCountdown(
  predictedFilterDateIso: string | null | undefined,
  status: BatchStatus,
  todayIso: string = getTodayIsoDate()
): MacerationCountdown | null {
  if (status !== 'macerando') return null;

  const filterMs = parseIsoDateUtcMs(predictedFilterDateIso);
  const todayMs = parseIsoDateUtcMs(todayIso);
  if (filterMs === null || todayMs === null) return null;

  const daysDiff = Math.round((filterMs - todayMs) / MS_PER_DAY);

  if (daysDiff === 0) {
    return {
      kind: 'today',
      daysDiff: 0,
      label: 'Coar hoje',
    };
  }

  if (daysDiff > 0) {
    return {
      kind: 'upcoming',
      daysDiff,
      label: daysDiff === 1 ? 'Falta 1 dia' : `Faltam ${daysDiff} dias`,
    };
  }

  const overdueDays = Math.abs(daysDiff);
  return {
    kind: 'overdue',
    daysDiff,
    label: overdueDays === 1 ? 'Pronto há 1 dia' : `Pronto há ${overdueDays} dias`,
  };
}

export interface MacerationProgress {
  elapsedDays: number;
  totalDays: number;
  percent: number;
  isComplete: boolean;
}

export function getMacerationProgress(
  startDateIso: string | null | undefined,
  predictedFilterDateIso: string | null | undefined,
  status: BatchStatus,
  todayIso: string = getTodayIsoDate()
): MacerationProgress | null {
  if (status !== 'macerando') return null;
  const startMs = parseIsoDateUtcMs(startDateIso);
  const filterMs = parseIsoDateUtcMs(predictedFilterDateIso);
  const todayMs = parseIsoDateUtcMs(todayIso);
  if (startMs === null || filterMs === null || todayMs === null) return null;

  const totalDays = Math.round((filterMs - startMs) / MS_PER_DAY);
  if (totalDays <= 0) return null;

  const rawElapsed = Math.round((todayMs - startMs) / MS_PER_DAY);
  const elapsedDays = Math.max(0, Math.min(totalDays, rawElapsed));
  const percent = Math.max(0, Math.min(100, Math.round((elapsedDays / totalDays) * 100)));

  return {
    elapsedDays,
    totalDays,
    percent,
    isComplete: rawElapsed >= totalDays,
  };
}

export type BatchSortMode = 'recent' | 'filter_date' | 'abv_desc';

export function sortSavedBatches(batches: SavedBatch[], mode: BatchSortMode): SavedBatch[] {
  const copy = [...batches];
  if (mode === 'recent') {
    return copy.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  }
  if (mode === 'abv_desc') {
    return copy.sort(
      (a, b) =>
        b.summary.estimatedAbv - a.summary.estimatedAbv || b.savedAt.localeCompare(a.savedAt)
    );
  }
  // 'filter_date': macerando batches with earliest filter date first, then others
  return copy.sort((a, b) => {
    const aMacerating = a.status === 'macerando' ? 0 : 1;
    const bMacerating = b.status === 'macerando' ? 0 : 1;
    if (aMacerating !== bMacerating) return aMacerating - bMacerating;

    const aDate = a.predictedFilterDateIso ?? '9999-12-31';
    const bDate = b.predictedFilterDateIso ?? '9999-12-31';
    if (aDate !== bDate) return aDate.localeCompare(bDate);
    return b.savedAt.localeCompare(a.savedAt);
  });
}
