import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateMergedDurationMs,
  calculateMergedMinutesInDateRange,
  formatDateInHCM,
  getMondayWeekRange,
  mergeActivityIntervals,
  sanitizeActiveSlice,
} from '../src/lib/workspace/time-tracker';
import {
  getAvailableLearnedSlots,
  getLearnedVocabularyIds,
  getLearnedVocabularyItems,
  getMissedStudyItems,
  isItemCompletedLate,
  markStudyItemCompleted,
  toDobaiCards,
} from '../src/lib/workspace/learned-vocab';
import { validateAndPreviewWeekImport } from '../src/lib/workspace/week-importer';
import {
  buildConjugationAIExplanation,
  generateProgressReportAndAdvice,
  runTutorMultiAgentPipeline,
} from '../src/lib/workspace/rag-agents';
import {
  createInitialWorkspaceState,
  SAMPLE_IMPORT_PACKAGES,
} from '../src/lib/workspace/seed-data';
import { evaluateConjugation, getAllVerbs } from '../src/lib/conjugation-engine';

test('SPEC-FR-004: Multi-tab overlapping intervals are merged and counted once', () => {
  const t0 = new Date('2026-12-06T09:00:00+07:00').getTime();
  const merged = mergeActivityIntervals([
    { startMs: t0, endMs: t0 + 10 * 60_000 }, // 10 min tab A
    { startMs: t0 + 2 * 60_000, endMs: t0 + 8 * 60_000 }, // overlapping tab B
    { startMs: t0 + 5 * 60_000, endMs: t0 + 15 * 60_000 }, // overlapping tab C extending +5 min
  ]);
  assert.equal(merged.length, 1);
  assert.equal(calculateMergedDurationMs(merged), 15 * 60_000);
});

test('SPEC-FR-004: Sleep/frozen tab slices are capped and Asia/Ho_Chi_Minh Monday week is accurate', () => {
  const t0 = new Date('2026-12-06T09:00:00+07:00').getTime();
  const clamped = sanitizeActiveSlice(t0, t0 + 600_000, 35_000);
  assert.ok(clamped);
  assert.equal(clamped.endMs - clamped.startMs, 35_000);
  assert.equal(formatDateInHCM(t0), '2026-12-06');
  const range = getMondayWeekRange('2026-12-06');
  assert.deepEqual(range, { startDate: '2026-11-30', endDate: '2026-12-06' });
});

test('SPEC-FR-002 & SPEC-FR-003 & SPEC-FR-008: Learned vocab starts empty, populates on vocab item completion, and stays idempotent', () => {
  const state = createInitialWorkspaceState();
  // Initial seed: no vocab items completed yet -> Dò bài learned pool is empty
  assert.equal(getLearnedVocabularyIds(state.week).length, 0);

  // Missed past items stay anchored on their plannedDate
  const missed = getMissedStudyItems(state.week, state.referenceToday);
  assert.ok(missed.length >= 1);
  assert.equal(missed[0].plannedDate, '2026-12-03');

  // Late completed item preserves plannedDate 2026-12-01 while completedAt is 2026-12-03
  const tueItem = state.week.days[1].items[0];
  assert.equal(tueItem.plannedDate, '2026-12-01');
  assert.equal(isItemCompletedLate(tueItem, formatDateInHCM(tueItem.completedAt!)), true);

  // Completing today's vocab item adds all its words to learned set
  const updatedOnce = markStudyItemCompleted(state.week, 'item-w49-sun-1', '2026-12-06T10:00:00+07:00');
  const learnedAfterOnce = getLearnedVocabularyItems(updatedOnce, state.vocabularyCatalog);
  assert.equal(learnedAfterOnce.length, 5);

  const dobaiCards = toDobaiCards(learnedAfterOnce);
  assert.deepEqual(getAvailableLearnedSlots(dobaiCards), [1]);

  // Marking the same item completed again is idempotent (still 1 completion, original timestamp kept)
  const updatedTwice = markStudyItemCompleted(updatedOnce, 'item-w49-sun-1', '2026-12-06T12:00:00+07:00');
  const sunItem = updatedTwice.days[6].items[0];
  assert.equal(sunItem.completionCount, 1);
  assert.equal(sunItem.completedAt, '2026-12-06T10:00:00+07:00');
});

test('SPEC-FR-001: Week importer catches exact field errors and preserves completed history on re-import', () => {
  const state = createInitialWorkspaceState();

  // Error package reports day, item, and field
  const errPreview = validateAndPreviewWeekImport(SAMPLE_IMPORT_PACKAGES.with_errors.payload, state.week);
  assert.equal(errPreview.isValid, false);
  assert.ok(errPreview.errors.some((e) => e.dayIndex === 0 && e.field === 'goal'));
  assert.ok(errPreview.errors.some((e) => e.dayIndex === 2 && e.field === 'plannedMinutes'));
  assert.ok(errPreview.errors.some((e) => e.dayIndex === 4 && e.field === 'title'));

  // Re-importing same week preserves completed items and flags content change on completed item
  const reimportPreview = validateAndPreviewWeekImport(SAMPLE_IMPORT_PACKAGES.reimport_same_week.payload, state.week);
  assert.equal(reimportPreview.isValid, true);
  assert.ok(reimportPreview.preservedCompletedIds.includes('item-w49-mon-1'));
  assert.ok(reimportPreview.changedCompletedIds.includes('item-w49-mon-1'));
  assert.equal(reimportPreview.normalizedWeek?.days[0].items[0].status, 'completed');
});

test('SPEC-FR-007 & SPEC-FR-012: Tutor RAG retrieves unlearned ready sources, excludes locked links, and handles insufficient/error states', () => {
  const state = createInitialWorkspaceState();

  // 1. Retrieves unlearned ready material (mat-te-note) without changing learned vocab set
  const res = runTutorMultiAgentPipeline({
    question: 'Quy tắc biến âm Thể Te cho động từ 行く là gì?',
    materials: state.materials,
  });
  assert.equal(res.verificationStatus, 'verified');
  assert.ok(res.citations.length >= 1);
  assert.ok(res.citations.some((c) => c.isUnlearnedSource === true));
  // Permission-required material is NEVER cited
  assert.ok(!res.citations.some((c) => c.materialId === 'mat-notebooklm-locked'));

  // 2. Insufficient source -> automatic general knowledge clearly marked, zero fake citations
  const fallback = runTutorMultiAgentPipeline({
    question: 'Giải thích ngữ pháp N2 ざるを得ない',
    materials: state.materials,
    simulationMode: 'insufficient_source',
  });
  assert.equal(fallback.citations.length, 0);
  assert.ok(fallback.generalKnowledgeAnswer);
  assert.equal(fallback.sourceBackedAnswer, null);

  // 3. Verifier error surfaces unverified state
  const verErr = runTutorMultiAgentPipeline({
    question: 'Trợ từ が và を khác nhau ra sao?',
    materials: state.materials,
    simulationMode: 'verifier_error',
  });
  assert.equal(verErr.verificationStatus, 'unverified_error');
});

test('SPEC-FR-009: Conjugation AI explainer preserves engine result and returns rule, analysis, examples, citation', () => {
  const state = createInitialWorkspaceState();
  const iku = getAllVerbs().find((v) => v.kanji === '行く')!;
  const evaluation = evaluateConjugation('いいて', iku, 'te');
  assert.equal(evaluation.isCorrect, false);

  const ai = buildConjugationAIExplanation({
    verb: iku,
    targetForm: 'te',
    userInput: 'いいて',
    evaluation,
    materials: state.materials,
  });
  assert.ok(ai.ruleBreakdown.includes('行って'));
  assert.ok(ai.answerAnalysis.includes('いいて'));
  assert.ok(ai.examples.length >= 2);
  assert.ok(ai.citations.length >= 1);
});

test('SPEC-FR-010 & SPEC-FR-011: Advisor report merges multi-tab time, flags missing data, and never mutates schedule', () => {
  const state = createInitialWorkspaceState();
  const weekSnapshotBefore = JSON.stringify(state.week);

  // Seed has 35m (Mon) + 25m (Wed, with 15m overlapping second tab!) + 28m (Thu) + 12m (Sun) = 100m
  const mergedWeekMinutes = calculateMergedMinutesInDateRange(
    state.activityIntervals,
    state.week.startDate,
    state.week.endDate
  );
  assert.equal(mergedWeekMinutes, 100);

  const { report, suggestion } = generateProgressReportAndAdvice({
    period: 'week',
    startDate: state.week.startDate,
    endDate: state.week.endDate,
    referenceToday: state.referenceToday,
    week: state.week,
    goals: state.goals,
    intervals: state.activityIntervals,
    reviewSessions: state.reviewSessions,
    conjugationAttempts: state.conjugationAttempts,
  });

  assert.equal(report.validMinutes, 100);
  assert.ok(report.missingDataCaveats.some((c) => c.includes('OQ-04')));
  assert.ok(suggestion.advisoryNotice.includes('giữ nguyên'));
  assert.equal(JSON.stringify(state.week), weekSnapshotBefore);
});
