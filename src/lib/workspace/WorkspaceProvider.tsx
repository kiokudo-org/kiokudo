'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import {
  calculateMergedMinutesInDateRange,
  formatDateInHCM,
  sanitizeActiveSlice,
} from './time-tracker';
import {
  getLearnedVocabularyItems,
  markStudyItemCompleted,
} from './learned-vocab';
import { createInitialWorkspaceState } from './seed-data';
import type {
  AIConversation,
  ConjugationAttemptRecord,
  KiokudoWorkspaceState,
  Material,
  MaterialType,
  PlanSuggestion,
  ProgressReport,
  ReviewSessionRecord,
  StudyActivityInterval,
  StudyWeek,
  Subject,
  VocabularyItem,
} from './types';

const STORAGE_KEY = 'kiokudo_personal_workspace_v1';
const TRACKING_TICK_MS = 10_000; // Flush active slice every 10 seconds

export interface WorkspaceContextValue {
  state: KiokudoWorkspaceState;
  hydrated: boolean;
  // Auto time tracking status (SPEC-FR-004: read-only, strictly auto-tracked)
  isTrackingActive: boolean;
  trackingPauseReason: string | null;
  todayValidMinutes: number;
  weekValidMinutes: number;
  // Learned vocabulary derived strictly from completed vocab study items
  learnedVocabulary: VocabularyItem[];
  // Actions
  completeStudyItem: (itemId: string) => void;
  importNormalizedWeek: (week: StudyWeek) => void;
  addMaterial: (input: {
    title: string;
    type: MaterialType;
    sourceRef: string;
    isLinkInput: boolean;
    subject: Subject;
    curriculumRef: string;
    simulatePermissionBlocked?: boolean;
  }) => Material;
  retryMaterialAccess: (materialId: string) => void;
  recordReviewSession: (session: Omit<ReviewSessionRecord, 'id' | 'completedAt'>) => void;
  recordConjugationAttempt: (attempt: Omit<ConjugationAttemptRecord, 'id' | 'timestamp'>) => void;
  addAIConversation: (conversation: AIConversation) => void;
  saveReportAndSuggestion: (report: ProgressReport, suggestion: PlanSuggestion) => void;
  resetPrototypeData: () => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/';
  const [state, setState] = useState<KiokudoWorkspaceState>(() => createInitialWorkspaceState());
  const [hydrated, setHydrated] = useState(false);

  // Auto time tracker state (SPEC-FR-004)
  const [isTrackingActive, setIsTrackingActive] = useState(true);
  const [trackingPauseReason, setTrackingPauseReason] = useState<string | null>(null);
  const tabIdRef = useRef<string>('');
  const activeStartRef = useRef<number | null>(null);
  const pathnameRef = useRef<string>(pathname);
  pathnameRef.current = pathname;

  // Hydrate from localStorage + listen to cross-tab storage updates
  useEffect(() => {
    tabIdRef.current = `tab-${Math.random().toString(36).slice(2, 9)}`;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<KiokudoWorkspaceState>;
        if (parsed && parsed.week && Array.isArray(parsed.materials)) {
          const base = createInitialWorkspaceState();
          setState({
            ...base,
            ...parsed,
            // Always preserve canonical vocabulary catalog
            vocabularyCatalog: base.vocabularyCatalog,
          });
        }
      }
    } catch {
      // Ignore storage errors in restricted contexts
    }
    setHydrated(true);

    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      try {
        const parsed = JSON.parse(e.newValue) as KiokudoWorkspaceState;
        if (parsed && parsed.week) {
          setState(parsed);
        }
      } catch {}
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Persist to localStorage on state changes after hydration
  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {}
  }, [state, hydrated]);

  // Append an active interval slice cleanly
  const flushActiveSlice = useCallback((nowMs: number) => {
    if (activeStartRef.current === null) return;
    const sanitized = sanitizeActiveSlice(activeStartRef.current, nowMs);
    activeStartRef.current = null;
    if (!sanitized || sanitized.endMs - sanitized.startMs < 1_000) return;

    const newInterval: StudyActivityInterval = {
      id: `iv-${sanitized.startMs}-${Math.random().toString(36).slice(2, 6)}`,
      tabId: tabIdRef.current || 'tab-main',
      startMs: sanitized.startMs,
      endMs: sanitized.endMs,
      screen: pathnameRef.current,
    };

    setState((prev) => ({
      ...prev,
      activityIntervals: [...prev.activityIntervals.slice(-400), newInterval],
    }));
  }, []);

  // SPEC-FR-004: Track ONLY when tab is visible AND window is focused.
  // Reading PDF / watching video without mouse/keyboard clicks continues counting while focused & visible.
  useEffect(() => {
    if (!hydrated) return;

    const evaluateFocus = () => {
      const visible = document.visibilityState === 'visible';
      const focused = document.hasFocus();
      const now = Date.now();

      if (visible && focused) {
        if (activeStartRef.current === null) {
          activeStartRef.current = now;
        }
        setIsTrackingActive(true);
        setTrackingPauseReason(null);
      } else {
        flushActiveSlice(now);
        setIsTrackingActive(false);
        setTrackingPauseReason(!visible ? 'Tạm dừng (đã chuyển tab / thu nhỏ)' : 'Tạm dừng (cửa sổ mất focus)');
      }
    };

    evaluateFocus();

    const intervalId = window.setInterval(() => {
      const visible = document.visibilityState === 'visible';
      const focused = document.hasFocus();
      const now = Date.now();
      if (visible && focused) {
        flushActiveSlice(now);
        activeStartRef.current = now;
      } else {
        flushActiveSlice(now);
      }
    }, TRACKING_TICK_MS);

    window.addEventListener('focus', evaluateFocus);
    window.addEventListener('blur', evaluateFocus);
    document.addEventListener('visibilitychange', evaluateFocus);

    return () => {
      flushActiveSlice(Date.now());
      window.clearInterval(intervalId);
      window.removeEventListener('focus', evaluateFocus);
      window.removeEventListener('blur', evaluateFocus);
      document.removeEventListener('visibilitychange', evaluateFocus);
    };
  }, [hydrated, flushActiveSlice]);

  // Actions
  const completeStudyItem = useCallback((itemId: string) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      week: markStudyItemCompleted(prev.week, itemId, nowIso),
    }));
  }, []);

  const importNormalizedWeek = useCallback((week: StudyWeek) => {
    setState((prev) => ({
      ...prev,
      week,
    }));
  }, []);

  const addMaterial = useCallback(
    (input: {
      title: string;
      type: MaterialType;
      sourceRef: string;
      isLinkInput: boolean;
      subject: Subject;
      curriculumRef: string;
      simulatePermissionBlocked?: boolean;
    }): Material => {
      const isLinkOnlyType =
        input.type === 'notebooklm' || input.type === 'google_docs' || input.type === 'google_slides';
      const blocked = Boolean(input.simulatePermissionBlocked);
      const id = `mat-${Date.now()}`;

      const newMat: Material = {
        id,
        type: input.type,
        title: input.title.trim(),
        sourceRef: input.sourceRef.trim(),
        isLinkInput: input.isLinkInput || isLinkOnlyType,
        subject: input.subject,
        curriculumRef: input.curriculumRef.trim() || (input.subject === 'ielts' ? 'IELTS tự soạn' : 'Minna no Nihongo'),
        status: blocked
          ? 'permission_required'
          : input.type === 'google_slides'
            ? 'unsupported_extraction'
            : 'ready',
        errorMessage: blocked
          ? 'Không truy cập được liên kết này. Vui lòng mở quyền chia sẻ rồi bấm "Thử lại truy cập".'
          : undefined,
        extractionNote:
          input.type === 'google_slides'
            ? 'Liên kết đã được lưu, nhưng trích xuất nội dung slide cần xác minh connector (OQ-02).'
            : input.type === 'audio' || input.type === 'video'
              ? 'Transcript minh họa gắn mốc thời gian để chọn đoạn hỏi AI (OQ-07).'
              : input.type === 'image'
                ? 'Văn bản OCR minh họa để chọn đoạn hỏi AI (OQ-07).'
                : undefined,
        linkedItemIds: [],
        updatedAt: new Date().toISOString(),
        isDemoData: true,
        fragments: blocked || input.type === 'google_slides'
          ? []
          : [
              {
                id: `frag-${id}-1`,
                materialId: id,
                locationLabel:
                  input.type === 'audio' || input.type === 'video'
                    ? '00:00 – 00:45 · Transcript trích xuất'
                    : input.type === 'image'
                      ? 'OCR Khung 1'
                      : 'Đoạn 1 · Nội dung đã nạp',
                text: `Nội dung trích xuất minh họa từ "${input.title.trim()}" (${input.sourceRef.trim()}). Bạn có thể bôi đen hoặc chọn đoạn này để đặt câu hỏi cho Trợ giảng AI.`,
                keywords: input.title.toLowerCase().split(/\s+/).filter((w) => w.length >= 2),
              },
            ],
      };

      setState((prev) => ({
        ...prev,
        materials: [newMat, ...prev.materials],
      }));
      return newMat;
    },
    []
  );

  const retryMaterialAccess = useCallback((materialId: string) => {
    setState((prev) => ({
      ...prev,
      materials: prev.materials.map((m) => {
        if (m.id !== materialId) return m;
        if (m.status !== 'permission_required' && m.status !== 'source_error' && m.status !== 'processing') {
          return m;
        }
        return {
          ...m,
          status: 'ready',
          errorMessage: undefined,
          updatedAt: new Date().toISOString(),
          fragments:
            m.fragments.length > 0
              ? m.fragments
              : [
                  {
                    id: `frag-${m.id}-unlocked`,
                    materialId: m.id,
                    locationLabel: 'Đoạn 1 · Trích xuất sau khi mở quyền',
                    text: `Nguồn "${m.title}" đã mở quyền truy cập thành công và sẵn sàng cho Trợ giảng AI truy xuất. Nội dung tóm tắt: tổng hợp các mẫu câu Minna Bài 8–10, lưu ý trợ từ が cho sở thích/năng lực và quy tắc biến âm thể Te.`,
                    keywords: ['notebooklm', 'minna', 'bài 8', 'bài 9', 'bài 10', 'trợ từ', 'thể te', 'quyền'],
                    knowledgeLessonRef: m.curriculumRef,
                  },
                ],
        };
      }),
    }));
  }, []);

  const recordReviewSession = useCallback(
    (session: Omit<ReviewSessionRecord, 'id' | 'completedAt'>) => {
      const rec: ReviewSessionRecord = {
        ...session,
        id: `rev-${Date.now()}`,
        completedAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        reviewSessions: [rec, ...prev.reviewSessions],
      }));
    },
    []
  );

  const recordConjugationAttempt = useCallback(
    (attempt: Omit<ConjugationAttemptRecord, 'id' | 'timestamp'>) => {
      const rec: ConjugationAttemptRecord = {
        ...attempt,
        id: `conj-${Date.now()}`,
        timestamp: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        conjugationAttempts: [rec, ...prev.conjugationAttempts.slice(0, 199)],
      }));
    },
    []
  );

  const addAIConversation = useCallback((conversation: AIConversation) => {
    setState((prev) => ({
      ...prev,
      aiConversations: [conversation, ...prev.aiConversations.slice(0, 49)],
    }));
  }, []);

  const saveReportAndSuggestion = useCallback((report: ProgressReport, suggestion: PlanSuggestion) => {
    setState((prev) => ({
      ...prev,
      latestReport: report,
      latestSuggestion: suggestion,
    }));
  }, []);

  const resetPrototypeData = useCallback(() => {
    const fresh = createInitialWorkspaceState();
    setState(fresh);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    } catch {}
  }, []);

  const learnedVocabulary = useMemo(
    () => getLearnedVocabularyItems(state.week, state.vocabularyCatalog),
    [state.week, state.vocabularyCatalog]
  );

  const todayDateHCM = formatDateInHCM(Date.now());
  const effectiveToday = todayDateHCM >= state.week.startDate && todayDateHCM <= state.week.endDate
    ? todayDateHCM
    : state.referenceToday;

  const todayValidMinutes = useMemo(
    () => calculateMergedMinutesInDateRange(state.activityIntervals, effectiveToday, effectiveToday),
    [state.activityIntervals, effectiveToday]
  );

  const weekValidMinutes = useMemo(
    () => calculateMergedMinutesInDateRange(state.activityIntervals, state.week.startDate, state.week.endDate),
    [state.activityIntervals, state.week.startDate, state.week.endDate]
  );

  const value: WorkspaceContextValue = {
    state,
    hydrated,
    isTrackingActive,
    trackingPauseReason,
    todayValidMinutes,
    weekValidMinutes,
    learnedVocabulary,
    completeStudyItem,
    importNormalizedWeek,
    addMaterial,
    retryMaterialAccess,
    recordReviewSession,
    recordConjugationAttempt,
    addAIConversation,
    saveReportAndSuggestion,
    resetPrototypeData,
  };

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspace must be used inside WorkspaceProvider');
  }
  return ctx;
}
