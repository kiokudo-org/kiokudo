/**
 * Canonical business entities for Kiokudo Personal Learning System
 * Aligned with Blueprint Section 9.4 (Structure before import file format).
 */

export type Subject = 'japanese' | 'ielts';

export type MaterialType =
  | 'pdf'
  | 'image'
  | 'audio'
  | 'video'
  | 'web'
  | 'note'
  | 'notebooklm'
  | 'google_docs'
  | 'google_slides';

export type MaterialStatus =
  | 'pending'
  | 'processing'
  | 'ready'
  | 'permission_required'
  | 'source_error'
  | 'unsupported_extraction';

export type StudyItemStatus = 'pending' | 'completed';

export type OpenQuestionCode =
  | 'OQ-01'
  | 'OQ-02'
  | 'OQ-03'
  | 'OQ-04'
  | 'OQ-05'
  | 'OQ-06'
  | 'OQ-07';

export interface LearningGoal {
  id: string;
  subject: Subject;
  title: string;
  startLevel: string;
  targetLevel: string;
  startDate: string; // YYYY-MM-DD (Asia/Ho_Chi_Minh)
  targetDate: string; // YYYY-MM-DD (Converted display target, not registered exam)
  horizonLabel: string;
  curriculumName: string;
  isRoadmapEmpty?: boolean;
  note: string;
}

export interface VocabularyItem {
  id: string; // Stable ID across study items
  kanji: string;
  reading: string;
  meaning: string;
  example: string;
  exampleVi: string;
  slot: number;
  topic: string;
  lessonRef: string;
  sourceLabel: string;
}

export interface KnowledgeUnit {
  id: string;
  kind: 'vocabulary' | 'grammar' | 'content';
  title: string;
  lessonRef: string;
  summary: string;
  vocabularyIds?: string[];
  linkedItemIds: string[];
}

export interface SourceFragment {
  id: string;
  materialId: string;
  locationLabel: string; // e.g., "Trang 2 · Đoạn 1", "01:12 - 01:48", "OCR Khung 2"
  text: string;
  keywords: string[];
  knowledgeLessonRef?: string;
  isUnlearnedKnowledge?: boolean;
}

export interface Material {
  id: string;
  type: MaterialType;
  title: string;
  sourceRef: string; // URL or local file label
  isLinkInput: boolean;
  subject: Subject;
  curriculumRef: string;
  status: MaterialStatus;
  errorMessage?: string;
  extractionNote?: string;
  linkedItemIds: string[];
  fragments: SourceFragment[];
  updatedAt: string;
  isDemoData?: boolean;
}

export interface LinkedPracticeRef {
  kind: 'dobai' | 'conjugation' | 'grammar' | 'ielts';
  label: string;
  href: string;
}

export interface StudyItem {
  id: string;
  weekId: string;
  plannedDate: string; // YYYY-MM-DD in Asia/Ho_Chi_Minh
  subject: Subject;
  title: string;
  goal: string;
  knowledgeSummary: string[];
  knowledgeUnitIds: string[];
  vocabularyIds: string[];
  materialIds: string[];
  plannedMinutes: number;
  linkedPractices: LinkedPracticeRef[];
  status: StudyItemStatus;
  completedAt: string | null; // ISO timestamp of actual completion
  completionCount: number; // Guarded: marking multiple times still counts as 1 completed item
  isDemoData?: boolean;
}

export interface StudyDay {
  date: string; // YYYY-MM-DD (Asia/Ho_Chi_Minh)
  dayLabel: string; // e.g. "Thứ 2"
  items: StudyItem[];
}

export interface StudyWeek {
  id: string;
  label: string;
  startDate: string; // Monday YYYY-MM-DD (OQ-07 proposal)
  endDate: string; // Sunday YYYY-MM-DD
  sourcePackageName: string;
  version: number;
  importedAt: string;
  days: StudyDay[];
  isDemoData?: boolean;
}

export interface StudyActivityInterval {
  id: string;
  tabId: string;
  startMs: number;
  endMs: number;
  screen: string;
  itemId?: string;
}

export interface ReviewSessionRecord {
  id: string;
  completedAt: string;
  mode: 'fw' | 'rv';
  slotFilter: number;
  totalCards: number;
  rememberedCount: number;
  debtCount: number;
  avgLatencySec: number;
}

export interface ConjugationAttemptRecord {
  id: string;
  timestamp: string;
  verbId: string;
  verbKanji: string;
  group: 1 | 2 | 3;
  targetForm: 'te' | 'ru';
  userInput: string;
  expectedHiragana: string;
  isCorrect: boolean;
}

export type AgentStepStatus = 'pending' | 'running' | 'done' | 'warning' | 'error';

export interface AgentTraceStep {
  role: 'retriever' | 'explainer' | 'verifier' | 'aggregator' | 'advisor';
  label: string;
  status: AgentStepStatus;
  detail: string;
}

export interface SourceCitation {
  materialId: string;
  materialTitle: string;
  materialType: MaterialType;
  fragmentId: string;
  locationLabel: string;
  excerpt: string;
  isUnlearnedSource?: boolean;
}

export interface AIConversation {
  id: string;
  createdAt: string;
  question: string;
  contextItemId?: string;
  selectedMaterialId?: string;
  selectedFragmentId?: string;
  selectedText?: string;
  sourceBackedAnswer: string | null;
  citations: SourceCitation[];
  generalKnowledgeAnswer: string | null;
  retrievalError?: string | null;
  verificationStatus: 'verified' | 'unverified_error' | 'partial_general';
  verificationNote: string;
  steps: AgentTraceStep[];
  isSimulated: true;
}

export interface ProgressReport {
  id: string;
  period: 'day' | 'week' | 'custom';
  startDate: string;
  endDate: string;
  generatedAt: string;
  validMinutes: number;
  plannedMinutes: number;
  completedItemIds: string[];
  completedOnTimeCount: number;
  completedLateCount: number;
  missedItemIds: string[];
  activeDaysCount: number;
  learnedVocabCount: number;
  reviewSessionsCount: number;
  conjugationAttemptsCount: number;
  observedSummary: string[];
  assessmentText: string;
  missingDataCaveats: string[];
  certaintyLabel: string;
  steps: AgentTraceStep[];
  isSimulated: true;
}

export interface PlanSuggestionItem {
  id: string;
  subject: Subject;
  actionType: 'increase' | 'reduce' | 'prioritize' | 'prepare_content';
  title: string;
  rationale: string;
  evidenceBasis: string;
}

export interface PlanSuggestion {
  id: string;
  reportId: string;
  createdAt: string;
  headline: string;
  advisoryNotice: string;
  recommendations: PlanSuggestionItem[];
  steps: AgentTraceStep[];
  isSimulated: true;
}

export interface WeekImportPayload {
  weekId: string;
  label: string;
  startDate: string;
  sourcePackageName: string;
  version?: number;
  days: Array<{
    date: string;
    dayLabel?: string;
    items: Array<{
      id?: string;
      subject?: string;
      title?: string;
      goal?: string;
      knowledgeSummary?: string[];
      vocabularyIds?: string[];
      materialIds?: string[];
      plannedMinutes?: number;
      linkedPractices?: LinkedPracticeRef[];
    }>;
  }>;
}

export interface WeekImportValidationError {
  dayIndex: number;
  dayDate: string;
  itemIndex: number | null;
  field: string;
  message: string;
}

export interface WeekImportPreview {
  isValid: boolean;
  errors: WeekImportValidationError[];
  duplicateItemIds: string[];
  preservedCompletedIds: string[];
  changedCompletedIds: string[];
  totalItems: number;
  totalPlannedMinutes: number;
  japaneseItems: number;
  ieltsItems: number;
  normalizedWeek: StudyWeek | null;
}

export interface KiokudoWorkspaceState {
  referenceToday: string; // '2026-12-06' (Asia/Ho_Chi_Minh discovery date)
  goals: LearningGoal[];
  week: StudyWeek;
  vocabularyCatalog: VocabularyItem[];
  materials: Material[];
  activityIntervals: StudyActivityInterval[];
  reviewSessions: ReviewSessionRecord[];
  conjugationAttempts: ConjugationAttemptRecord[];
  aiConversations: AIConversation[];
  latestReport: ProgressReport | null;
  latestSuggestion: PlanSuggestion | null;
}
