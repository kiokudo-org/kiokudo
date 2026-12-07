import type { VerbItem, EvaluationResult } from '@/lib/conjugation-engine';
import { formatDateInHCM, calculateMergedMinutesInDateRange } from './time-tracker';
import { getLearnedVocabularyIds, getMissedStudyItems, isItemCompletedLate } from './learned-vocab';
import type {
  AIConversation,
  AgentTraceStep,
  ConjugationAttemptRecord,
  LearningGoal,
  Material,
  PlanSuggestion,
  PlanSuggestionItem,
  ProgressReport,
  ReviewSessionRecord,
  SourceCitation,
  StudyActivityInterval,
  StudyWeek,
} from './types';

export type TutorSimulationMode =
  | 'auto'
  | 'insufficient_source'
  | 'retrieval_error'
  | 'verifier_error';

export interface TutorQueryInput {
  question: string;
  materials: Material[];
  contextItemId?: string;
  selectedMaterialId?: string;
  selectedFragmentId?: string;
  selectedText?: string;
  simulationMode?: TutorSimulationMode;
}

/**
 * SPEC-FR-007 & SPEC-FR-012:
 * Simulated 3-agent Tutor pipeline:
 *   1. Agent truy xuất (searches ALL ready materials, including unlearned ones; never mutates learned state)
 *   2. Agent giải thích (separates source-backed explanation vs general knowledge, zero fake citations)
 *   3. Agent kiểm chứng (verifies source claims; surfaces error + retry state on failure)
 */
export function runTutorMultiAgentPipeline(input: TutorQueryInput): AIConversation {
  const nowIso = new Date().toISOString();
  const mode = input.simulationMode ?? 'auto';
  const queryLower = `${input.question} ${input.selectedText ?? ''}`.toLowerCase();

  // Only materials with status === 'ready' can be retrieved for RAG (SPEC-FR-005)
  const readyMaterials = input.materials.filter((m) => m.status === 'ready');

  // 1. Handle simulated retrieval failure
  if (mode === 'retrieval_error') {
    const steps: AgentTraceStep[] = [
      {
        role: 'retriever',
        label: '1. Agent truy xuất',
        status: 'error',
        detail: 'Không thể kết nối chỉ mục tài liệu nguồn (lỗi truy xuất mô phỏng).',
      },
      {
        role: 'explainer',
        label: '2. Agent giải thích',
        status: 'warning',
        detail: 'Chuyển sang giải thích tạm từ kiến thức chung và đánh dấu rõ ràng.',
      },
      {
        role: 'verifier',
        label: '3. Agent kiểm chứng',
        status: 'warning',
        detail: 'Không có đoạn trích nguồn để đối chiếu — không gắn trích dẫn giả.',
      },
    ];

    return {
      id: `ai-${Date.now()}`,
      createdAt: nowIso,
      question: input.question,
      contextItemId: input.contextItemId,
      selectedMaterialId: input.selectedMaterialId,
      selectedFragmentId: input.selectedFragmentId,
      selectedText: input.selectedText,
      sourceBackedAnswer: null,
      citations: [],
      generalKnowledgeAnswer:
        `[Kiến thức chung — không từ kho tài liệu] Do bước truy xuất tài liệu đang gặp sự cố, phần giải thích này chỉ dựa trên kiến thức tiếng Nhật tổng quát cho câu hỏi "${input.question}". Hãy bấm "Thử lại" khi nguồn ổn định để đối chiếu với tài liệu Minna no Nihongo của bạn.`,
      retrievalError: 'Lỗi truy xuất kho tài liệu: chưa thể đọc các đoạn trích từ thư viện. Bạn có thể bấm Thử lại.',
      verificationStatus: 'partial_general',
      verificationNote: 'Chưa thể kiểm chứng bằng nguồn vì bước truy xuất lỗi. Không có trích dẫn tài liệu nào được gắn.',
      steps,
      isSimulated: true,
    };
  }

  // Score fragments across ALL ready materials (learned AND unlearned)
  const scored: Array<{ material: Material; fragment: Material['fragments'][number]; score: number }> = [];
  const tokens = queryLower
    .replace(/[.,?!()「」『』]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  for (const material of readyMaterials) {
    for (const fragment of material.fragments) {
      let score = 0;
      if (input.selectedFragmentId && fragment.id === input.selectedFragmentId) {
        score += 10;
      } else if (input.selectedMaterialId && material.id === input.selectedMaterialId) {
        score += 3;
      }

      const haystack = `${material.title} ${fragment.text} ${fragment.keywords.join(' ')}`.toLowerCase();
      for (const kw of fragment.keywords) {
        if (queryLower.includes(kw.toLowerCase())) score += 4;
      }
      for (const token of tokens) {
        if (haystack.includes(token)) score += 1;
      }

      if (score > 0) {
        scored.push({ material, fragment, score });
      }
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const topMatches = mode === 'insufficient_source' ? [] : scored.slice(0, 2);

  const citations: SourceCitation[] = topMatches.map(({ material, fragment }) => ({
    materialId: material.id,
    materialTitle: material.title,
    materialType: material.type,
    fragmentId: fragment.id,
    locationLabel: fragment.locationLabel,
    excerpt: fragment.text.slice(0, 170) + (fragment.text.length > 170 ? '…' : ''),
    isUnlearnedSource: Boolean(fragment.isUnlearnedKnowledge),
  }));

  // 2. Handle verifier error scenario
  if (mode === 'verifier_error') {
    const steps: AgentTraceStep[] = [
      {
        role: 'retriever',
        label: '1. Agent truy xuất',
        status: 'done',
        detail: citations.length
          ? `Đã tìm thấy ${citations.length} đoạn trích phù hợp từ kho sẵn sàng.`
          : 'Đã quét kho tài liệu sẵn sàng.',
      },
      {
        role: 'explainer',
        label: '2. Agent giải thích',
        status: 'done',
        detail: 'Đã dựng bản nháp giải thích tiếng Việt kèm ví dụ.',
      },
      {
        role: 'verifier',
        label: '3. Agent kiểm chứng',
        status: 'error',
        detail: 'Bước đối chiếu khẳng định với nguồn không hoàn tất (timeout/lỗi kiểm chứng mô phỏng).',
      },
    ];

    return {
      id: `ai-${Date.now()}`,
      createdAt: nowIso,
      question: input.question,
      contextItemId: input.contextItemId,
      selectedMaterialId: input.selectedMaterialId,
      selectedFragmentId: input.selectedFragmentId,
      selectedText: input.selectedText,
      sourceBackedAnswer: citations.length
        ? `Bản nháp tham chiếu "${citations[0].materialTitle}" (${citations[0].locationLabel}), nhưng CHƯA được Agent kiểm chứng xác nhận. Không nên coi là kết luận đã đối chiếu.`
        : null,
      citations,
      generalKnowledgeAnswer: null,
      retrievalError: null,
      verificationStatus: 'unverified_error',
      verificationNote: 'Bước kiểm chứng gặp lỗi — phản hồi hiện ở trạng thái chưa kiểm chứng. Vui lòng bấm Thử lại.',
      steps,
      isSimulated: true,
    };
  }

  // 3. Insufficient source -> automatic general knowledge fallback clearly marked, ZERO fake citations
  if (citations.length === 0) {
    const steps: AgentTraceStep[] = [
      {
        role: 'retriever',
        label: '1. Agent truy xuất',
        status: 'warning',
        detail: `Đã quét ${readyMaterials.length} tài liệu sẵn sàng nhưng không có đoạn nào trực tiếp trả lời câu hỏi này.`,
      },
      {
        role: 'explainer',
        label: '2. Agent giải thích',
        status: 'done',
        detail: 'Tự động bổ sung câu trả lời bằng kiến thức chung và tách biệt rõ nhãn nguồn.',
      },
      {
        role: 'verifier',
        label: '3. Agent kiểm chứng',
        status: 'done',
        detail: 'Xác nhận không gắn bất kỳ trích dẫn nguồn giả nào cho phần kiến thức chung.',
      },
    ];

    return {
      id: `ai-${Date.now()}`,
      createdAt: nowIso,
      question: input.question,
      contextItemId: input.contextItemId,
      selectedMaterialId: input.selectedMaterialId,
      selectedFragmentId: input.selectedFragmentId,
      selectedText: input.selectedText,
      sourceBackedAnswer: null,
      citations: [],
      generalKnowledgeAnswer:
        `Kho tài liệu đã nạp hiện chưa có đoạn giải thích trực tiếp cho "${input.question}". Theo kiến thức chung về tiếng Nhật (Minna no Nihongo / JLPT): hãy xác định rõ loại từ (tính từ đuôi い/な hoặc nhóm động từ 1/2/3), sau đó đối chiếu trợ từ đi kèm (が cho sở thích/năng lực, を cho tân ngữ trực tiếp) và thử đặt một câu ví dụ ngắn.`,
      retrievalError: null,
      verificationStatus: 'partial_general',
      verificationNote: 'Kho tài liệu chưa đủ dữ kiện; câu trả lời được bổ sung hoàn toàn từ kiến thức chung (không gắn nguồn tài liệu).',
      steps,
      isSimulated: true,
    };
  }

  // 4. Normal grounded response (may include unlearned material + optional general knowledge expansion)
  const hasUnlearned = citations.some((c) => c.isUnlearnedSource);
  const selectedContextLine = input.selectedText
    ? `Dựa trên đoạn bạn chọn ("${input.selectedText.slice(0, 90)}${input.selectedText.length > 90 ? '…' : ''}"): `
    : '';

  const primary = citations[0];
  const secondary = citations[1];

  const sourceBackedAnswer =
    `${selectedContextLine}Tài liệu "${primary.materialTitle}" (${primary.locationLabel}) nêu rõ: ${primary.excerpt}` +
    (secondary
      ? ` Ngoài ra, "${secondary.materialTitle}" (${secondary.locationLabel}) bổ sung góc nhìn liên quan giúp kết nối quy tắc khi luyện tập.`
      : '') +
    (hasUnlearned
      ? ' (Lưu ý: hệ thống có tham chiếu kiến thức thuộc phần chưa học trong kho để giải thích đầy đủ; trạng thái đã học của mục đó vẫn giữ nguyên.)'
      : '');

  const needsGeneralSupplement = queryLower.includes('so sánh') || queryLower.includes('n2') || queryLower.includes('mở rộng');
  const generalKnowledgeAnswer = needsGeneralSupplement
    ? 'Phần mở rộng thêm ngoài tài liệu đã nạp: khi chuyển lên mức N3–N2, mẫu này thường kết hợp thêm với thể ngắn (普通形) trong hội thoại tự nhiên và văn viết báo chí.'
    : null;

  const steps: AgentTraceStep[] = [
    {
      role: 'retriever',
      label: '1. Agent truy xuất',
      status: 'done',
      detail: `Tìm thấy ${citations.length} đoạn trích từ ${readyMaterials.length} nguồn sẵn sàng${hasUnlearned ? ' (bao gồm kiến thức chưa học có liên quan)' : ''}.`,
    },
    {
      role: 'explainer',
      label: '2. Agent giải thích',
      status: 'done',
      detail: generalKnowledgeAnswer
        ? 'Đã soạn giải thích từ tài liệu và tách riêng phần kiến thức chung bổ sung.'
        : 'Đã soạn giải thích tiếng Việt bám sát đoạn trích nguồn.',
    },
    {
      role: 'verifier',
      label: '3. Agent kiểm chứng',
      status: 'done',
      detail: 'Đã đối chiếu mọi khẳng định dựa trên tài liệu với đoạn trích gốc; không phát hiện trích dẫn sai lệch.',
    },
  ];

  return {
    id: `ai-${Date.now()}`,
    createdAt: nowIso,
    question: input.question,
    contextItemId: input.contextItemId,
    selectedMaterialId: input.selectedMaterialId,
    selectedFragmentId: input.selectedFragmentId,
    selectedText: input.selectedText,
    sourceBackedAnswer,
    citations,
    generalKnowledgeAnswer,
    retrievalError: null,
    verificationStatus: generalKnowledgeAnswer ? 'partial_general' : 'verified',
    verificationNote: 'Khẳng định theo tài liệu đã được đối chiếu với nguồn có thể mở trực tiếp.',
    steps,
    isSimulated: true,
  };
}

/**
 * SPEC-FR-009: On-demand AI explanation for Verb Conjugation.
 * Never alters existing evaluation result; always returns rule, analysis, example, and citation.
 */
export interface ConjugationAIExplanation {
  verbKanji: string;
  targetForm: 'te' | 'ru';
  ruleBreakdown: string;
  answerAnalysis: string;
  examples: Array<{ ja: string; vi: string }>;
  citations: SourceCitation[];
  generalKnowledgeNote: string | null;
  steps: AgentTraceStep[];
  isSimulated: true;
}

export function buildConjugationAIExplanation(params: {
  verb: VerbItem;
  targetForm: 'te' | 'ru';
  userInput: string;
  evaluation: EvaluationResult | null;
  materials: Material[];
}): ConjugationAIExplanation {
  const { verb, targetForm, userInput, evaluation, materials } = params;
  const targetDetail = targetForm === 'te' ? verb.te_form : verb.ru_form;
  const readyMaterials = materials.filter((m) => m.status === 'ready');

  // Search library for verb conjugation references (notes/video/image OCR)
  const citations: SourceCitation[] = [];
  for (const m of readyMaterials) {
    for (const f of m.fragments) {
      const text = `${f.text} ${f.keywords.join(' ')}`.toLowerCase();
      const matchTe = targetForm === 'te' && (text.includes('thể te') || text.includes('biến âm') || text.includes('って'));
      const matchRu = targetForm === 'ru' && (text.includes('thể ru') || text.includes('từ điển') || text.includes('nhóm 1'));
      if (matchTe || matchRu) {
        citations.push({
          materialId: m.id,
          materialTitle: m.title,
          materialType: m.type,
          fragmentId: f.id,
          locationLabel: f.locationLabel,
          excerpt: f.text.slice(0, 150) + (f.text.length > 150 ? '…' : ''),
          isUnlearnedSource: Boolean(f.isUnlearnedKnowledge),
        });
      }
      if (citations.length >= 2) break;
    }
    if (citations.length >= 2) break;
  }

  let ruleBreakdown = '';
  if (targetForm === 'te') {
    if (verb.id === 'v3' || verb.kanji === '行く') {
      ruleBreakdown = `Động từ ${verb.kanji} (${verb.hiragana}) thuộc Nhóm 1 nhưng là NGOẠI LỆ kinh điển của thể Te: thay vì đổi く → いて, ta dùng âm ngắt 行って (いって).`;
    } else if (verb.group === 1) {
      const ending = verb.hiragana.slice(-1);
      ruleBreakdown = `Động từ Nhóm 1 (Godan) kết thúc bằng 「${ending}」. Áp dụng bảng biến âm thể Te (音便): ${verb.hiragana} → ${targetDetail.hiragana} (${targetDetail.kanji}).`;
    } else if (verb.group === 2) {
      ruleBreakdown = `Động từ Nhóm 2 (Ichidan): giữ nguyên gốc trước 「る」, bỏ 「る」 rồi ghép 「て」: ${verb.hiragana} → ${targetDetail.hiragana} (${targetDetail.kanji}).`;
    } else {
      ruleBreakdown = `Động từ Nhóm 3 (Bất quy tắc): cần ghi nhớ trực tiếp dạng chia ${verb.kanji} (${verb.hiragana}) → ${targetDetail.kanji} (${targetDetail.hiragana}).`;
    }
  } else {
    ruleBreakdown = `Thể từ điển (辞書形 / Thể Ru) là dạng nguyên mẫu tra từ điển của ${verb.kanji} (Nhóm ${verb.group}): ${targetDetail.kanji} (${targetDetail.hiragana}).`;
  }

  let answerAnalysis = '';
  if (!evaluation) {
    answerAnalysis = userInput.trim()
      ? `Bạn đang nhập "${userInput}" nhưng chưa bấm Kiểm tra. Đáp án chuẩn cho ${targetForm === 'te' ? 'Thể Te' : 'Thể Ru'} là ${targetDetail.kanji} (${targetDetail.hiragana}).`
      : `Bạn chưa nhập đáp án. Hãy xác định nhóm động từ (Nhóm ${verb.group}) và đuôi 「${verb.hiragana.slice(-1)}」 trước khi đổi sang ${targetDetail.hiragana}.`;
  } else if (evaluation.isCorrect) {
    answerAnalysis = `Đáp án "${userInput}" (khớp theo ${evaluation.matchType}) hoàn toàn CHÍNH XÁC. Bạn đã nhận diện đúng Nhóm ${verb.group}${verb.isException ? ' (ngoại lệ)' : ''} và biến đổi đúng sang ${targetDetail.hiragana}.`;
  } else {
    answerAnalysis = `Đáp án bạn nhập là "${userInput}" (chuyển Kana: ${evaluation.userHiragana || '—'}), chưa khớp với đáp án chuẩn ${targetDetail.kanji} (${targetDetail.hiragana}). Lỗi thường gặp là nhầm nhóm động từ hoặc quên quy tắc biến âm đuôi 「${verb.hiragana.slice(-1)}」.`;
  }

  const examples = [
    { ja: verb.example.sentence, vi: verb.example.meaning },
    targetForm === 'te'
      ? {
          ja: `${targetDetail.kanji}ください。`,
          vi: `Xin hãy ${verb.meaning_vi.toLowerCase()} (mẫu nhờ vả V-て ください).`,
        }
      : {
          ja: `${targetDetail.kanji}ことができます。`,
          vi: `Có thể ${verb.meaning_vi.toLowerCase()} (mẫu khả năng V-る ことができます).`,
        },
  ];

  return {
    verbKanji: verb.kanji,
    targetForm,
    ruleBreakdown,
    answerAnalysis,
    examples,
    citations,
    generalKnowledgeNote:
      citations.length === 0
        ? 'Kho tài liệu hiện chưa có ghi chú sẵn sàng cho quy tắc này; giải thích đang dùng kiến thức ngữ pháp tiếng Nhật chung (không gắn nguồn giả).'
        : 'Ví dụ bổ sung V-てください / V-ることができます được tổng hợp từ kiến thức chung để minh họa ứng dụng.',
    steps: [
      {
        role: 'retriever',
        label: '1. Truy xuất quy tắc từ kho',
        status: citations.length > 0 ? 'done' : 'warning',
        detail: citations.length > 0 ? `Tìm thấy ${citations.length} nguồn ghi chú/video trong thư viện.` : 'Chưa có nguồn sẵn sàng khớp trực tiếp.',
      },
      {
        role: 'explainer',
        label: '2. Phân tích đáp án & quy tắc',
        status: 'done',
        detail: `Giải thích chi tiết cho ${verb.kanji} (${targetForm === 'te' ? 'Thể Te' : 'Thể Ru'}).`,
      },
      {
        role: 'verifier',
        label: '3. Đối chiếu nguồn',
        status: 'done',
        detail: 'Đã bảo toàn kết quả chấm gốc của module chia động từ và kiểm tra trích dẫn.',
      },
    ],
    isSimulated: true,
  };
}

/**
 * SPEC-FR-010, SPEC-FR-011, SPEC-FR-012:
 * Advisor multi-agent pipeline:
 *   1. Aggregator collects real tracked minutes, completed/missed/late items, practice logs.
 *   2. Advisor produces evidence-based report + advisory-only plan suggestions.
 *   NEVER invents an IELTS band or JLPT level from study hours; NEVER mutates StudyWeek.
 */
export function generateProgressReportAndAdvice(params: {
  period: 'day' | 'week' | 'custom';
  startDate: string;
  endDate: string;
  referenceToday: string;
  week: StudyWeek;
  goals: LearningGoal[];
  intervals: StudyActivityInterval[];
  reviewSessions: ReviewSessionRecord[];
  conjugationAttempts: ConjugationAttemptRecord[];
}): { report: ProgressReport; suggestion: PlanSuggestion } {
  const { period, startDate, endDate, referenceToday, week, goals, intervals, reviewSessions, conjugationAttempts } = params;

  const allItems = week.days.flatMap((d) => d.items);
  const itemsInPlannedRange = allItems.filter((i) => i.plannedDate >= startDate && i.plannedDate <= endDate);
  const plannedMinutes = itemsInPlannedRange.reduce((sum, i) => sum + i.plannedMinutes, 0);

  // Actual completed items whose actual completedAt date (Asia/Ho_Chi_Minh) is inside [startDate, endDate]
  const completedInPeriod = allItems.filter((item) => {
    if (item.status !== 'completed' || !item.completedAt) return false;
    const actualDate = formatDateInHCM(item.completedAt);
    return actualDate >= startDate && actualDate <= endDate;
  });

  const uniqueCompletedIds = Array.from(new Set(completedInPeriod.map((i) => i.id)));
  let completedOnTimeCount = 0;
  let completedLateCount = 0;
  for (const item of completedInPeriod) {
    const actualDate = item.completedAt ? formatDateInHCM(item.completedAt) : null;
    if (isItemCompletedLate(item, actualDate)) completedLateCount += 1;
    else completedOnTimeCount += 1;
  }

  const missedItems = getMissedStudyItems(week, referenceToday).filter(
    (i) => i.plannedDate >= startDate && i.plannedDate <= endDate
  );

  const validMinutes = calculateMergedMinutesInDateRange(intervals, startDate, endDate);

  // Active days with either valid activity or actual item completion in period
  const activeDays = new Set<string>();
  for (const iv of intervals) {
    const d = formatDateInHCM(iv.startMs);
    if (d >= startDate && d <= endDate && iv.endMs - iv.startMs >= 10_000) activeDays.add(d);
  }
  for (const item of completedInPeriod) {
    if (item.completedAt) activeDays.add(formatDateInHCM(item.completedAt));
  }

  const learnedVocabCount = getLearnedVocabularyIds(week).length;
  const reviewsInPeriod = reviewSessions.filter((r) => {
    const d = formatDateInHCM(r.completedAt);
    return d >= startDate && d <= endDate;
  });
  const conjugationsInPeriod = conjugationAttempts.filter((c) => {
    const d = formatDateInHCM(c.timestamp);
    return d >= startDate && d <= endDate;
  });

  const ieltsGoal = goals.find((g) => g.subject === 'ielts');
  const ieltsPlannedItems = itemsInPlannedRange.filter((i) => i.subject === 'ielts');

  const observedSummary = [
    `Thời gian học hợp lệ (đã hợp nhất nhiều tab): ${validMinutes} phút so với kế hoạch ${plannedMinutes} phút.`,
    `Hoàn thành thực tế trong kỳ: ${uniqueCompletedIds.length} mục (${completedOnTimeCount} đúng ngày, ${completedLateCount} hoàn thành muộn); còn ${missedItems.length} mục quá ngày kế hoạch chưa hoàn thành.`,
    `Từ vựng đã ghi nhận đã học: ${learnedVocabCount} từ; hoạt động luyện tập: ${reviewsInPeriod.length} phiên Dò bài, ${conjugationsInPeriod.length} lượt chia động từ.`,
    `Độ đều đặn: có hoạt động học trong ${activeDays.size} ngày thuộc kỳ báo cáo (${startDate} → ${endDate}, múi giờ Asia/Ho_Chi_Minh).`,
  ];

  const missingDataCaveats = [
    'Chưa có định mức số giờ/tuần chuẩn cho mục tiêu N5 → N2 (2 năm) và IELTS 4.0 → 7.5 (1 năm) (OQ-04).',
    'Chưa có bài kiểm tra trình độ đầu vào hoặc điểm thi thử chính thức nên KHÔNG suy ra trình độ JLPT hay band IELTS từ số phút học.',
    ...(ieltsGoal?.isRoadmapEmpty || ieltsPlannedItems.length === 0
      ? ['Lộ trình và tài liệu IELTS hiện đang để trống, chờ người dùng tự soạn.']
      : []),
  ];

  const ratio = plannedMinutes > 0 ? validMinutes / plannedMinutes : 0;
  let assessmentText = '';
  if (validMinutes === 0 && uniqueCompletedIds.length === 0) {
    assessmentText =
      'Chưa ghi nhận đủ dữ liệu học thực tế trong kỳ này để đánh giá nhịp độ. Dựa trên kế hoạch hiện có, bạn nên hoàn thành mục từ vựng ưu tiên trước để kích hoạt vòng lặp Dò bài.';
  } else if (ratio < 0.7 || missedItems.length > 0) {
    assessmentText =
      `Khối lượng hoàn thành và thời gian thực tế (${validMinutes}p / ${plannedMinutes}p kế hoạch) đang thấp hơn dự kiến, kèm ${missedItems.length} mục bỏ lỡ. Với mốc 2 năm lên N2 và 1 năm lên IELTS 7.5, cần ưu tiên giữ nhịp đều mỗi ngày thay vì dồn buổi dài.`;
  } else {
    assessmentText =
      `Nhịp độ trong kỳ bám sát kế hoạch (${validMinutes}p / ${plannedMinutes}p kế hoạch). Dữ liệu cho thấy độ đều đặn tích cực, tuy nhiên vẫn cần kết hợp kiểm tra trình độ định kỳ để đo khoảng cách thực tế tới N2 và IELTS 7.5.`;
  }

  const reportSteps: AgentTraceStep[] = [
    {
      role: 'aggregator',
      label: '1. Agent tổng hợp dữ liệu',
      status: 'done',
      detail: `Tổng hợp ${uniqueCompletedIds.length} mục hoàn thành, ${missedItems.length} mục bỏ lỡ và ${validMinutes} phút hợp lệ (${startDate} → ${endDate}).`,
    },
    {
      role: 'advisor',
      label: '2. Agent đánh giá tiến độ',
      status: 'done',
      detail: 'Đối chiếu dữ liệu quan sát với mục tiêu và ghi rõ giới hạn dữ liệu (OQ-04).',
    },
  ];

  const reportId = `rep-${Date.now()}`;
  const generatedAt = new Date().toISOString();

  const report: ProgressReport = {
    id: reportId,
    period,
    startDate,
    endDate,
    generatedAt,
    validMinutes,
    plannedMinutes,
    completedItemIds: uniqueCompletedIds,
    completedOnTimeCount,
    completedLateCount,
    missedItemIds: missedItems.map((m) => m.id),
    activeDaysCount: activeDays.size,
    learnedVocabCount,
    reviewSessionsCount: reviewsInPeriod.length,
    conjugationAttemptsCount: conjugationsInPeriod.length,
    observedSummary,
    assessmentText,
    missingDataCaveats,
    certaintyLabel: 'Độ chắc chắn thấp–trung bình (thiếu bài đo trình độ & định mức giờ học · OQ-04)',
    steps: reportSteps,
    isSimulated: true,
  };

  const recommendations: PlanSuggestionItem[] = [];

  if (missedItems.length > 0) {
    recommendations.push({
      id: 'rec-missed',
      subject: 'japanese',
      actionType: 'reduce',
      title: `Giảm tải 15–20 phút/ngày ở gói tuần sau để bù ${missedItems.length} mục đang bỏ lỡ`,
      rationale: 'Giữ nguyên ngày kế hoạch cũ giúp nhìn rõ độ trễ, nhưng tuần tới nên dành 1 khung gọn để chốt các mục Minna còn tồn.',
      evidenceBasis: `Căn cứ: ${missedItems.length} mục quá ngày kế hoạch (${missedItems.map((m) => m.plannedDate).join(', ')}).`,
    });
  }

  if (learnedVocabCount === 0) {
    recommendations.push({
      id: 'rec-vocab',
      subject: 'japanese',
      actionType: 'prioritize',
      title: 'Ưu tiên hoàn thành 1 mục từ vựng Minna trước khi mở Dò bài',
      rationale: 'Dò bài chỉ lấy từ đã học; hoàn thành mục từ vựng sẽ kích hoạt ngay phản xạ ôn tập hàng ngày.',
      evidenceBasis: 'Căn cứ: Tập từ vựng đã học hiện tại = 0 từ.',
    });
  } else {
    recommendations.push({
      id: 'rec-dobai',
      subject: 'japanese',
      actionType: 'prioritize',
      title: `Duy trì 10 phút Dò bài mỗi ngày cho ${learnedVocabCount} từ đã học`,
      rationale: 'Ôn ngắt quãng ngắn trên laptop giúp giữ trí nhớ bền vững mà không ảnh hưởng lịch học ở trường.',
      evidenceBasis: `Căn cứ: ${learnedVocabCount} từ đã học, ${reviewsInPeriod.length} phiên Dò bài trong kỳ.`,
    });
  }

  recommendations.push({
    id: 'rec-ielts',
    subject: 'ielts',
    actionType: 'prepare_content',
    title: 'Bổ sung 2 mục IELTS nền tảng vào gói tuần sau (Reading / Writing)',
    rationale: 'Mục tiêu IELTS 4.0 → 7.5 có thời hạn 1 năm (06/12/2027), ngắn hơn mục tiêu N2 nên cần sớm đưa học liệu vào kế hoạch.',
    evidenceBasis: 'Căn cứ: Lộ trình IELTS hiện đang để trống chờ người dùng soạn.',
  });

  const suggestion: PlanSuggestion = {
    id: `sug-${Date.now()}`,
    reportId,
    createdAt: generatedAt,
    headline: 'Đề xuất điều chỉnh khối lượng tuần tới (chỉ để tham khảo)',
    advisoryNotice: 'Kế hoạch 7 ngày hiện tại được giữ nguyên — hệ thống không tự thay đổi lịch học từ đề xuất của Cố vấn.',
    recommendations,
    steps: [
      ...reportSteps,
      {
        role: 'advisor',
        label: '3. Tạo đề xuất tham khảo',
        status: 'done',
        detail: `Đề xuất ${recommendations.length} hướng điều chỉnh dựa trên báo cáo ${reportId} mà không sửa lịch hiện tại.`,
      },
    ],
    isSimulated: true,
  };

  return { report, suggestion };
}
