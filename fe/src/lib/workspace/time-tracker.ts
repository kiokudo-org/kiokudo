import type { StudyActivityInterval } from './types';

export const APP_TIMEZONE = 'Asia/Ho_Chi_Minh';
export const MAX_CONTINUOUS_SLICE_MS = 35_000; // Guard against sleep/freeze hanging timer

/**
 * Format a timestamp or Date as YYYY-MM-DD in Asia/Ho_Chi_Minh timezone.
 */
export function formatDateInHCM(input: number | Date | string): string {
  const date = input instanceof Date ? input : new Date(input);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '12';
  const d = parts.find((p) => p.type === 'day')?.value ?? '06';
  return `${y}-${m}-${d}`;
}

export function formatTimeInHCM(input: number | Date | string): string {
  const date = input instanceof Date ? input : new Date(input);
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: APP_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
  }).format(date);
}

/**
 * Given a YYYY-MM-DD date string, return Monday..Sunday range (OQ-07 proposal).
 */
export function getMondayWeekRange(dateStr: string): { startDate: string; endDate: string } {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const dayOfWeek = utc.getUTCDay(); // 0=Sun, 1=Mon..6=Sat
  const offsetToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(utc.getTime() + offsetToMonday * 86_400_000);
  const sunday = new Date(monday.getTime() + 6 * 86_400_000);
  const fmt = (dt: Date) => dt.toISOString().slice(0, 10);
  return { startDate: fmt(monday), endDate: fmt(sunday) };
}

/**
 * Clamp a single interval slice so laptop sleep / frozen tab never inflates study time.
 */
export function sanitizeActiveSlice(
  startMs: number,
  endMs: number,
  maxSliceMs: number = MAX_CONTINUOUS_SLICE_MS
): { startMs: number; endMs: number } | null {
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return null;
  }
  const duration = endMs - startMs;
  if (duration > maxSliceMs) {
    return { startMs, endMs: startMs + maxSliceMs };
  }
  return { startMs, endMs };
}

/**
 * Merge overlapping [startMs, endMs] intervals across multiple browser tabs.
 * SPEC-FR-004: Concurrent open tabs are unified and counted ONCE.
 */
export function mergeActivityIntervals(
  intervals: Array<Pick<StudyActivityInterval, 'startMs' | 'endMs'>>
): Array<{ startMs: number; endMs: number }> {
  const valid = intervals
    .filter((i) => Number.isFinite(i.startMs) && Number.isFinite(i.endMs) && i.endMs > i.startMs)
    .map((i) => ({ startMs: i.startMs, endMs: i.endMs }))
    .sort((a, b) => a.startMs - b.startMs);

  if (valid.length === 0) return [];

  const merged: Array<{ startMs: number; endMs: number }> = [valid[0]];
  for (let idx = 1; idx < valid.length; idx++) {
    const current = valid[idx];
    const last = merged[merged.length - 1];
    if (current.startMs <= last.endMs) {
      last.endMs = Math.max(last.endMs, current.endMs);
    } else {
      merged.push({ ...current });
    }
  }
  return merged;
}

/**
 * Calculate total merged duration in milliseconds across all intervals.
 */
export function calculateMergedDurationMs(
  intervals: Array<Pick<StudyActivityInterval, 'startMs' | 'endMs'>>
): number {
  return mergeActivityIntervals(intervals).reduce((sum, seg) => sum + (seg.endMs - seg.startMs), 0);
}

/**
 * Filter intervals whose Asia/Ho_Chi_Minh date falls within [startDate, endDate] inclusive,
 * then return total merged minutes (rounded to 1 decimal or whole minutes).
 */
export function calculateMergedMinutesInDateRange(
  intervals: StudyActivityInterval[],
  startDate: string,
  endDate: string
): number {
  const matching = intervals.filter((interval) => {
    const d = formatDateInHCM(interval.startMs);
    return d >= startDate && d <= endDate;
  });
  const totalMs = calculateMergedDurationMs(matching);
  return Math.round(totalMs / 60_000);
}

/**
 * Format duration nicely in Vietnamese ("1g 25p" or "42 phút").
 */
export function formatMinutesVi(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  if (safe < 60) return `${safe} phút`;
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  return mins === 0 ? `${hours} giờ` : `${hours}g ${mins}p`;
}
