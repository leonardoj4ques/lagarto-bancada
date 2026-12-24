import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialBatchForm } from './infusionMath';
import { getMacerationCountdown, sortSavedBatches } from './batchTimeline';
import type { SavedBatch } from '../types/infusion';

function makeBatch(overrides: Partial<SavedBatch>): SavedBatch {
  const form = createInitialBatchForm();
  return {
    id: overrides.id ?? 'b-1',
    savedAt: overrides.savedAt ?? '2026-03-10T12:00:00.000Z',
    status: overrides.status ?? 'macerando',
    predictedFilterDateIso:
      overrides.predictedFilterDateIso !== undefined
        ? overrides.predictedFilterDateIso
        : '2026-03-30',
    benchNotes: '',
    form,
    summary: {
      estimatedAbv: overrides.summary?.estimatedAbv ?? 35,
      roundedAbv: Math.round(overrides.summary?.estimatedAbv ?? 35),
      theoreticalTotalMl: 1000,
      addedSweetnessGPerL: 0,
      sweetnessProfile: 'Seco',
      recoveredVolumeMl: null,
      fullBottles: null,
      remainderMl: null,
      fruitsLabel: 'Butiá',
    },
  };
}

test('getMacerationCountdown classifies upcoming, today, overdue, and non-macerating batches', () => {
  assert.deepEqual(getMacerationCountdown('2026-03-30', 'macerando', '2026-03-25'), {
    kind: 'upcoming',
    daysDiff: 5,
    label: 'Faltam 5 dias',
  });

  assert.deepEqual(getMacerationCountdown('2026-03-30', 'macerando', '2026-03-29'), {
    kind: 'upcoming',
    daysDiff: 1,
    label: 'Falta 1 dia',
  });

  assert.deepEqual(getMacerationCountdown('2026-03-30', 'macerando', '2026-03-30'), {
    kind: 'today',
    daysDiff: 0,
    label: 'Coar hoje',
  });

  assert.deepEqual(getMacerationCountdown('2026-03-28', 'macerando', '2026-03-30'), {
    kind: 'overdue',
    daysDiff: -2,
    label: 'Pronto há 2 dias',
  });

  assert.equal(getMacerationCountdown('2026-03-30', 'filtrado', '2026-03-25'), null);
  assert.equal(getMacerationCountdown(null, 'macerando', '2026-03-25'), null);
});

test('sortSavedBatches orders by recent, upcoming filter date, and ABV descending', () => {
  const b1 = makeBatch({
    id: 'b1',
    savedAt: '2026-03-01T10:00:00.000Z',
    status: 'macerando',
    predictedFilterDateIso: '2026-03-25',
    summary: { ...makeBatch({}).summary, estimatedAbv: 32 },
  });
  const b2 = makeBatch({
    id: 'b2',
    savedAt: '2026-03-05T10:00:00.000Z',
    status: 'filtrado',
    predictedFilterDateIso: '2026-03-20',
    summary: { ...makeBatch({}).summary, estimatedAbv: 41 },
  });
  const b3 = makeBatch({
    id: 'b3',
    savedAt: '2026-03-03T10:00:00.000Z',
    status: 'macerando',
    predictedFilterDateIso: '2026-03-22',
    summary: { ...makeBatch({}).summary, estimatedAbv: 37 },
  });

  assert.deepEqual(
    sortSavedBatches([b1, b2, b3], 'recent').map((b) => b.id),
    ['b2', 'b3', 'b1']
  );
  assert.deepEqual(
    sortSavedBatches([b1, b2, b3], 'filter_date').map((b) => b.id),
    ['b3', 'b1', 'b2']
  );
  assert.deepEqual(
    sortSavedBatches([b1, b2, b3], 'abv_desc').map((b) => b.id),
    ['b2', 'b3', 'b1']
  );
});
