import type {
  StudyDay,
  StudyItem,
  StudyWeek,
  WeekImportPayload,
  WeekImportPreview,
  WeekImportValidationError,
} from './types';

const DAY_NAMES_VI = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];

function isValidDateString(val: string | undefined): boolean {
  return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val);
}

/**
 * SPEC-FR-001: Validate and preview a 7-day study week package.
 * - Reports exact dayIndex, dayDate, itemIndex, and field for every error.
 * - Recognizes existing items on re-import so completed history is preserved, never duplicated or wiped.
 */
export function validateAndPreviewWeekImport(
  payload: WeekImportPayload,
  existingWeek: StudyWeek | null
): WeekImportPreview {
  const errors: WeekImportValidationError[] = [];
  const duplicateItemIds: string[] = [];
  const preservedCompletedIds: string[] = [];
  const changedCompletedIds: string[] = [];

  if (!payload || typeof payload !== 'object') {
    return {
      isValid: false,
      errors: [{ dayIndex: -1, dayDate: '—', itemIndex: null, field: 'root', message: 'Gói dữ liệu không đúng cấu trúc JSON.' }],
      duplicateItemIds: [],
      preservedCompletedIds: [],
      changedCompletedIds: [],
      totalItems: 0,
      totalPlannedMinutes: 0,
      japaneseItems: 0,
      ieltsItems: 0,
      normalizedWeek: null,
    };
  }

  if (!payload.weekId?.trim()) {
    errors.push({ dayIndex: -1, dayDate: '—', itemIndex: null, field: 'weekId', message: 'Thiếu mã định danh tuần (weekId).' });
  }
  if (!payload.label?.trim()) {
    errors.push({ dayIndex: -1, dayDate: '—', itemIndex: null, field: 'label', message: 'Thiếu tên hiển thị của tuần học.' });
  }
  if (!isValidDateString(payload.startDate)) {
    errors.push({ dayIndex: -1, dayDate: '—', itemIndex: null, field: 'startDate', message: 'Ngày bắt đầu phải theo định dạng YYYY-MM-DD.' });
  }
  if (!Array.isArray(payload.days) || payload.days.length !== 7) {
    errors.push({
      dayIndex: -1,
      dayDate: '—',
      itemIndex: null,
      field: 'days',
      message: `Gói tuần học bắt buộc gồm đủ 7 ngày (hiện có ${Array.isArray(payload.days) ? payload.days.length : 0} ngày).`,
    });
  }

  // Index existing items when re-importing the same weekId
  const existingItemMap = new Map<string, StudyItem>();
  if (existingWeek && existingWeek.id === payload.weekId) {
    for (const day of existingWeek.days) {
      for (const item of day.items) {
        existingItemMap.set(item.id, item);
      }
    }
  }

  const seenIdsInPackage = new Set<string>();
  const normalizedDays: StudyDay[] = [];
  let totalItems = 0;
  let totalPlannedMinutes = 0;
  let japaneseItems = 0;
  let ieltsItems = 0;

  const daysList = Array.isArray(payload.days) ? payload.days : [];
  daysList.forEach((day, dayIndex) => {
    const dayDate = day?.date || `Ngày ${dayIndex + 1}`;
    if (!isValidDateString(day?.date)) {
      errors.push({
        dayIndex,
        dayDate,
        itemIndex: null,
        field: 'date',
        message: 'Ngày lịch không hợp lệ (cần YYYY-MM-DD).',
      });
    }
    if (!Array.isArray(day?.items)) {
      errors.push({
        dayIndex,
        dayDate,
        itemIndex: null,
        field: 'items',
        message: 'Danh sách mục học của ngày phải là một mảng.',
      });
      return;
    }

    const normalizedItems: StudyItem[] = [];

    day.items.forEach((rawItem, itemIndex) => {
      const stableId = rawItem.id?.trim() || `${payload.weekId}-d${dayIndex + 1}-i${itemIndex + 1}`;

      if (seenIdsInPackage.has(stableId)) {
        errors.push({
          dayIndex,
          dayDate,
          itemIndex,
          field: 'id',
          message: `Trùng mã mục học "${stableId}" trong cùng gói nạp.`,
        });
      }
      seenIdsInPackage.add(stableId);

      if (rawItem.subject !== 'japanese' && rawItem.subject !== 'ielts') {
        errors.push({
          dayIndex,
          dayDate,
          itemIndex,
          field: 'subject',
          message: 'Môn học phải là "japanese" hoặc "ielts".',
        });
      }
      if (!rawItem.title?.trim()) {
        errors.push({
          dayIndex,
          dayDate,
          itemIndex,
          field: 'title',
          message: 'Thiếu tiêu đề mục học.',
        });
      }
      if (!rawItem.goal?.trim()) {
        errors.push({
          dayIndex,
          dayDate,
          itemIndex,
          field: 'goal',
          message: 'Thiếu mục tiêu cần đạt của mục học.',
        });
      }
      if (typeof rawItem.plannedMinutes !== 'number' || !Number.isFinite(rawItem.plannedMinutes) || rawItem.plannedMinutes <= 0) {
        errors.push({
          dayIndex,
          dayDate,
          itemIndex,
          field: 'plannedMinutes',
          message: 'Thời lượng dự kiến phải là số phút lớn hơn 0.',
        });
      }
      if (!Array.isArray(rawItem.knowledgeSummary) || rawItem.knowledgeSummary.length === 0) {
        errors.push({
          dayIndex,
          dayDate,
          itemIndex,
          field: 'knowledgeSummary',
          message: 'Cần có ít nhất 1 đầu mục kiến thức trong gói.',
        });
      }

      const prevItem = existingItemMap.get(stableId);
      if (prevItem) {
        duplicateItemIds.push(stableId);
        if (prevItem.status === 'completed') {
          preservedCompletedIds.push(stableId);
          const contentChanged =
            prevItem.title !== rawItem.title?.trim() ||
            JSON.stringify(prevItem.vocabularyIds) !== JSON.stringify(rawItem.vocabularyIds ?? []);
          if (contentChanged) {
            changedCompletedIds.push(stableId);
          }
        }
      }

      const subject = rawItem.subject === 'ielts' ? 'ielts' : 'japanese';
      const minutes = typeof rawItem.plannedMinutes === 'number' && rawItem.plannedMinutes > 0 ? rawItem.plannedMinutes : 0;

      totalItems += 1;
      totalPlannedMinutes += minutes;
      if (subject === 'japanese') japaneseItems += 1;
      else ieltsItems += 1;

      normalizedItems.push({
        id: stableId,
        weekId: payload.weekId,
        plannedDate: day.date || payload.startDate,
        subject,
        title: rawItem.title?.trim() || '',
        goal: rawItem.goal?.trim() || '',
        knowledgeSummary: Array.isArray(rawItem.knowledgeSummary) ? rawItem.knowledgeSummary : [],
        knowledgeUnitIds: [],
        vocabularyIds: Array.isArray(rawItem.vocabularyIds) ? rawItem.vocabularyIds : [],
        materialIds: Array.isArray(rawItem.materialIds) ? rawItem.materialIds : [],
        plannedMinutes: minutes,
        linkedPractices: Array.isArray(rawItem.linkedPractices) ? rawItem.linkedPractices : [],
        // Preserve completion history when re-importing the same package
        status: prevItem ? prevItem.status : 'pending',
        completedAt: prevItem ? prevItem.completedAt : null,
        completionCount: prevItem ? prevItem.completionCount : 0,
        isDemoData: true,
      });
    });

    normalizedDays.push({
      date: day.date,
      dayLabel: day.dayLabel || DAY_NAMES_VI[dayIndex] || `Ngày ${dayIndex + 1}`,
      items: normalizedItems,
    });
  });

  const isValid = errors.length === 0;
  const endDate = normalizedDays[normalizedDays.length - 1]?.date || payload.startDate;

  return {
    isValid,
    errors,
    duplicateItemIds,
    preservedCompletedIds,
    changedCompletedIds,
    totalItems,
    totalPlannedMinutes,
    japaneseItems,
    ieltsItems,
    normalizedWeek: isValid
      ? {
          id: payload.weekId.trim(),
          label: payload.label.trim(),
          startDate: payload.startDate,
          endDate,
          sourcePackageName: payload.sourcePackageName?.trim() || 'manual-week-package.json',
          version: (existingWeek && existingWeek.id === payload.weekId ? existingWeek.version + 1 : payload.version ?? 1),
          importedAt: new Date().toISOString(),
          days: normalizedDays,
          isDemoData: true,
        }
      : null,
  };
}
