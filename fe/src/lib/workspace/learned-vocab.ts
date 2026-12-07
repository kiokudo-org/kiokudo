import type { StudyItem, StudyWeek, VocabularyItem } from './types';

export interface DobaiLearnedCard {
  id: string;
  k: string;
  r: string;
  v: string;
  e: string;
  ev: string;
  s: number;
  t: string;
  lessonRef: string;
}

/**
 * SPEC-FR-003: Derive the set of learned vocabulary strictly from completed study items.
 * - Opening or importing a material NEVER marks words as learned.
 * - Words shared across multiple completed items are deduplicated by stable ID.
 */
export function getLearnedVocabularyIds(week: StudyWeek): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];

  for (const day of week.days) {
    for (const item of day.items) {
      if (item.status !== 'completed') continue;
      for (const vocabId of item.vocabularyIds) {
        if (!seen.has(vocabId)) {
          seen.add(vocabId);
          ordered.push(vocabId);
        }
      }
    }
  }
  return ordered;
}

export function getLearnedVocabularyItems(
  week: StudyWeek,
  catalog: VocabularyItem[]
): VocabularyItem[] {
  const learnedSet = new Set(getLearnedVocabularyIds(week));
  return catalog.filter((word) => learnedSet.has(word.id));
}

export function toDobaiCards(vocabItems: VocabularyItem[]): DobaiLearnedCard[] {
  return vocabItems.map((word) => ({
    id: word.id,
    k: word.kanji,
    r: word.reading,
    v: word.meaning,
    e: word.example,
    ev: word.exampleVi,
    s: word.slot,
    t: word.topic,
    lessonRef: word.lessonRef,
  }));
}

/**
 * SPEC-FR-008: Available slot filters in Dò bài must be strictly bounded
 * to slots that actually exist in the learned vocabulary pool.
 */
export function getAvailableLearnedSlots(cards: DobaiLearnedCard[]): number[] {
  const slots = new Set<number>();
  for (const card of cards) {
    slots.add(card.s);
  }
  return Array.from(slots).sort((a, b) => a - b);
}

/**
 * SPEC-FR-002: Mark a study item completed idempotently.
 * - Preserves original plannedDate.
 * - Records actual completedAt timestamp on first completion.
 * - Marking an already completed item does NOT inflate completion counts.
 */
export function markStudyItemCompleted(
  week: StudyWeek,
  itemId: string,
  completedAtIso: string
): StudyWeek {
  return {
    ...week,
    days: week.days.map((day) => ({
      ...day,
      items: day.items.map((item): StudyItem => {
        if (item.id !== itemId) return item;
        if (item.status === 'completed') {
          return item; // Idempotent: never double-count or overwrite first completedAt
        }
        return {
          ...item,
          status: 'completed',
          completedAt: completedAtIso,
          completionCount: 1,
        };
      }),
    })),
  };
}

/**
 * Identify missed items: plannedDate < referenceToday AND status === 'pending'.
 * SPEC-FR-002: Missed items remain attached to their original plannedDate.
 */
export function getMissedStudyItems(week: StudyWeek, referenceToday: string): StudyItem[] {
  const missed: StudyItem[] = [];
  for (const day of week.days) {
    for (const item of day.items) {
      if (item.status === 'pending' && item.plannedDate < referenceToday) {
        missed.push(item);
      }
    }
  }
  return missed;
}

/**
 * Determine whether a completed item was finished after its planned date.
 */
export function isItemCompletedLate(item: StudyItem, actualCompletedDate: string | null): boolean {
  if (item.status !== 'completed' || !actualCompletedDate) return false;
  return actualCompletedDate > item.plannedDate;
}
