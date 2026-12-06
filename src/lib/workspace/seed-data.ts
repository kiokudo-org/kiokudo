import { getAllJPD133Slots } from '@/core/curriculum/jpd133-manifest';
import type {
  KiokudoWorkspaceState,
  LearningGoal,
  Material,
  StudyActivityInterval,
  StudyWeek,
  VocabularyItem,
  WeekImportPayload,
} from './types';

export const REFERENCE_TODAY = '2026-12-06'; // Discovery baseline date (Asia/Ho_Chi_Minh)

function buildSeedVocabularyCatalog(): VocabularyItem[] {
  const slots = getAllJPD133Slots();
  const catalog: VocabularyItem[] = [];

  // Map a rich curated subset of real JPD133/Minna vocabulary with stable IDs
  const examplesByKanji: Record<string, { e: string; ev: string }> = {
    '父': { e: '父は医者です。', ev: 'Bố tôi là bác sĩ.' },
    '母': { e: '母は先生です。', ev: 'Mẹ tôi là giáo viên.' },
    '兄': { e: '兄は会社員です。', ev: 'Anh trai tôi là nhân viên công ty.' },
    '姉': { e: '姉は東京に住んでいます。', ev: 'Chị gái tôi sống ở Tokyo.' },
    '弟': { e: '弟は大学生です。', ev: 'Em trai tôi là sinh viên đại học.' },
    '妹': { e: '妹は高校生です。', ev: 'Em gái tôi là học sinh cấp ba.' },
  };

  for (const slot of slots) {
    // Take up to 8 representative entries per slot so demo stays crisp yet real
    for (const item of slot.vocabularyList.slice(0, 8)) {
      const ex = examplesByKanji[item.kanji] ?? {
        e: `「${item.kanji}」は Minna / JPD133 Slot ${slot.slotNumber} の語彙です。`,
        ev: `"${item.vietnameseMeaning}" — từ vựng thuộc ${slot.titleVn} (Slot ${slot.slotNumber}).`,
      };
      catalog.push({
        id: item.id,
        kanji: item.kanji,
        reading: item.reading || item.kanji,
        meaning: item.vietnameseMeaning,
        example: ex.e,
        exampleVi: ex.ev,
        slot: slot.slotNumber,
        topic: item.topic || slot.titleVn,
        lessonRef: `Minna / JPD133 · Slot ${slot.slotNumber}`,
        sourceLabel: `jpd133_vocab.json (Trang ${item.sourcePage})`,
      });
    }
  }

  return catalog;
}

export const SEED_VOCABULARY_CATALOG: VocabularyItem[] = buildSeedVocabularyCatalog();

const slot1VocabIds = SEED_VOCABULARY_CATALOG.filter((v) => v.slot === 1).slice(0, 5).map((v) => v.id);
const slot3VocabIds = SEED_VOCABULARY_CATALOG.filter((v) => v.slot === 3).slice(0, 5).map((v) => v.id);
const slot4VocabIds = SEED_VOCABULARY_CATALOG.filter((v) => v.slot === 4).slice(0, 4).map((v) => v.id);

export const SEED_GOALS: LearningGoal[] = [
  {
    id: 'goal-jp-n2',
    subject: 'japanese',
    title: 'Tiếng Nhật · Minna no Nihongo → JLPT N2',
    startLevel: 'N5',
    targetLevel: 'N2',
    startDate: '2026-12-06',
    targetDate: '2028-12-06',
    horizonLabel: '2 năm từ mốc 06/12/2026',
    curriculumName: 'Minna no Nihongo (tài liệu N2 bổ sung sau)',
    isRoadmapEmpty: false,
    note: 'Ngày 06/12/2028 là ngày đích quy đổi theo khoảng thời gian 2 năm, chưa phải lịch thi đã đăng ký.',
  },
  {
    id: 'goal-ielts-75',
    subject: 'ielts',
    title: 'IELTS · Lộ trình tự soạn → Band 7.5',
    startLevel: '4.0',
    targetLevel: '7.5',
    startDate: '2026-12-06',
    targetDate: '2027-12-06',
    horizonLabel: '1 năm từ mốc 06/12/2026',
    curriculumName: 'Chưa có lộ trình (để trống chờ người dùng cung cấp)',
    isRoadmapEmpty: true,
    note: 'Ngày 06/12/2027 là ngày đích quy đổi 1 năm. Lộ trình IELTS cố ý để trống để bạn tự biên soạn.',
  },
];

export const SEED_MATERIALS: Material[] = [
  {
    id: 'mat-minna-pdf',
    type: 'pdf',
    title: 'Minna no Nihongo I · Bài 8 & Bài 9 (Tính từ & Sở thích)',
    sourceRef: 'Minna_no_Nihongo_I_Bai8_9.pdf',
    isLinkInput: false,
    subject: 'japanese',
    curriculumRef: 'Minna no Nihongo · Bài 8–9',
    status: 'ready',
    linkedItemIds: ['item-w49-mon-1', 'item-w49-sun-1'],
    updatedAt: '2026-12-01T09:00:00+07:00',
    isDemoData: true,
    fragments: [
      {
        id: 'frag-pdf-1',
        materialId: 'mat-minna-pdf',
        locationLabel: 'Trang 64 · Mục Ngữ pháp 1',
        text: 'Tính từ đuôi い (い形容詞) kết thúc bằng い khi bổ nghĩa trực tiếp cho danh từ và chia phủ định thành くないです (ví dụ: 高い → 高くないです). Tính từ đuôi な (な形容詞) giữ nguyên な khi đứng trước danh từ (ví dụ: 静かな町) và chia phủ định thành じゃありません.',
        keywords: ['tính từ', 'い', 'な', 'phủ định', 'くない', '静か', 'minna', 'bài 8'],
        knowledgeLessonRef: 'Minna Bài 8',
      },
      {
        id: 'frag-pdf-2',
        materialId: 'mat-minna-pdf',
        locationLabel: 'Trang 72 · Mục Ngữ pháp 2',
        text: 'Trong Bài 9 Minna no Nihongo, các tính từ và động từ chỉ sở thích, năng lực, sở hữu (好き・嫌い・上手・下手・わかります・あります) bắt buộc dùng trợ từ が cho đối tượng (ví dụ: 私はイタリア料理が好きです), không dùng trợ từ を.',
        keywords: ['trợ từ', 'が', 'を', '好き', '上手', 'わかります', 'sở thích', 'bài 9'],
        knowledgeLessonRef: 'Minna Bài 9',
      },
      {
        id: 'frag-pdf-3',
        materialId: 'mat-minna-pdf',
        locationLabel: 'Trang 74 · Mục Liên kết nguyên nhân から',
        text: 'Mẫu câu S1 から、S2 dùng để nêu lý do ở mệnh đề S1 dẫn tới kết quả S2. Ví dụ: 時間がありませんから、新聞を読みません (Vì không có thời gian nên tôi không đọc báo).',
        keywords: ['から', 'nguyên nhân', 'lý do', 's1', 's2', 'bài 9'],
        knowledgeLessonRef: 'Minna Bài 9',
      },
    ],
  },
  {
    id: 'mat-te-note',
    type: 'note',
    title: 'Ghi chú chia động từ Thể Te & Thể Ru (Minna Bài 14–18)',
    sourceRef: 'Ghi chú cá nhân · Kiokudo Note',
    isLinkInput: false,
    subject: 'japanese',
    curriculumRef: 'Minna no Nihongo · Bài 14–18 (Chưa học hết)',
    status: 'ready',
    linkedItemIds: ['item-w49-wed-1', 'item-w49-sun-2'],
    updatedAt: '2026-12-02T14:20:00+07:00',
    isDemoData: true,
    fragments: [
      {
        id: 'frag-note-1',
        materialId: 'mat-te-note',
        locationLabel: 'Đoạn 1 · Quy tắc biến âm Thể Te',
        text: 'Động từ Nhóm 1 (Godan) khi chia Thể Te: đuôi う・つ・る → って (âm ngắt), đuôi む・ぶ・ぬ → んで (âm mũi), đuôi く → いて, đuôi ぐ → いで, đuôi す → して. Ngoại lệ quan trọng: 行く (いく) chia là 行って (いって). Động từ Nhóm 2 bỏ る thêm て.',
        keywords: ['thể te', 'biến âm', 'って', 'んで', 'いて', 'nhóm 1', 'nhóm 2', '行く', 'chia động từ'],
        knowledgeLessonRef: 'Minna Bài 14',
        isUnlearnedKnowledge: true,
      },
      {
        id: 'frag-note-2',
        materialId: 'mat-te-note',
        locationLabel: 'Đoạn 2 · Thể từ điển (Thể Ru · Bài 18)',
        text: 'Thể từ điển (辞書形 / Thể Ru) của Nhóm 1 đổi âm hàng い trước ます về hàng う (ví dụ: 書きます → 書く, 飲みます → 飲む). Nhóm 2 bỏ ます thêm る (食べます → 食べる). Nhóm 3: します → する, 来ます → 来る. Dùng trong mẫu V-る ことができます (có thể làm gì).',
        keywords: ['thể ru', 'từ điển', '辞書形', 'nhóm 1', 'nhóm 2', 'nhóm 3', 'ことができます', 'bài 18'],
        knowledgeLessonRef: 'Minna Bài 18',
        isUnlearnedKnowledge: true,
      },
    ],
  },
  {
    id: 'mat-verb-image',
    type: 'image',
    title: 'Ảnh bảng tóm tắt 3 nhóm động từ & ngoại lệ Nhóm 1 đuôi る',
    sourceRef: 'bang_nhom_dong_tu_ocr.jpg',
    isLinkInput: false,
    subject: 'japanese',
    curriculumRef: 'Minna no Nihongo · Tổng hợp động từ',
    status: 'ready',
    extractionNote: 'Văn bản trích xuất bằng OCR để hỗ trợ chọn đoạn hỏi AI (đề xuất OQ-07).',
    linkedItemIds: ['item-w49-sun-2'],
    updatedAt: '2026-12-03T11:00:00+07:00',
    isDemoData: true,
    fragments: [
      {
        id: 'frag-img-1',
        materialId: 'mat-verb-image',
        locationLabel: 'OCR Khung 1 · Ngoại lệ Nhóm 1 đuôi る',
        text: 'Các động từ có đuôi trước る thuộc cột い/え nhưng vẫn là Nhóm 1 (Godan): 帰る (かえる · về), 走る (はしる · chạy), 入る (はいる · vào), 切る (きる · cắt), 知る (しる · biết), 要る (いる · cần). Khi chia thể Te đều biến âm ngắt thành って (帰って, 走って).',
        keywords: ['ngoại lệ', 'nhóm 1', '帰る', '走る', '入る', '切る', '知る', 'thể te', 'ocr'],
        knowledgeLessonRef: 'Minna Bài 14',
        isUnlearnedKnowledge: true,
      },
    ],
  },
  {
    id: 'mat-audio-b8',
    type: 'audio',
    title: 'Audio nghe hiểu Minna Bài 8 · Hội thoại gia đình & đời sống',
    sourceRef: 'minna_bai8_kaiwa.mp3',
    isLinkInput: false,
    subject: 'japanese',
    curriculumRef: 'Minna no Nihongo · Bài 8',
    status: 'ready',
    extractionNote: 'Transcript gắn mốc thời gian để chọn đoạn hỏi AI (đề xuất OQ-07).',
    linkedItemIds: ['item-w49-sun-1'],
    updatedAt: '2026-12-04T08:15:00+07:00',
    isDemoData: true,
    fragments: [
      {
        id: 'frag-audio-1',
        materialId: 'mat-audio-b8',
        locationLabel: '00:14 – 00:42 · Transcript hội thoại',
        text: 'A: 日本の生活はどうですか。B: 毎日とても楽しいです。でも、仕事はちょっと忙しいです。(Cuộc sống ở Nhật thế nào? — Mỗi ngày đều rất vui. Nhưng công việc hơi bận một chút.)',
        keywords: ['どうですか', '楽しい', '忙しい', 'hội thoại', 'audio', 'bài 8'],
        knowledgeLessonRef: 'Minna Bài 8',
      },
      {
        id: 'frag-audio-2',
        materialId: 'mat-audio-b8',
        locationLabel: '00:43 – 01:15 · Transcript phân biệt cách xưng hô',
        text: 'Khi nói về bố mẹ mình với người ngoài dùng 父 (ちち) và 母 (はは); khi hỏi về gia đình người đối diện dùng お父さん (おとうさん) và お母さん (おかあさん).',
        keywords: ['父', '母', 'gia đình', 'xưng hô', 'từ vựng'],
        knowledgeLessonRef: 'Minna / JPD133 Slot 1',
      },
    ],
  },
  {
    id: 'mat-video-te',
    type: 'video',
    title: 'Video bài giảng: Cách nhớ bài hát chia Thể Te trong 5 phút',
    sourceRef: 'https://video.example.edu/minna-te-form',
    isLinkInput: true,
    subject: 'japanese',
    curriculumRef: 'Minna no Nihongo · Bài 14',
    status: 'ready',
    extractionNote: 'Transcript video gắn mốc thời gian (đề xuất OQ-07).',
    linkedItemIds: ['item-w49-sun-2'],
    updatedAt: '2026-12-04T19:30:00+07:00',
    isDemoData: true,
    fragments: [
      {
        id: 'frag-video-1',
        materialId: 'mat-video-te',
        locationLabel: '01:05 – 02:10 · Transcript đoạn biến âm',
        text: 'Mẹo đọc nhanh nhịp điệu cho Nhóm 1: “い・ち・り → って; み・び・に → んで; き → いて; ぎ → いで; し → して”. Lưu ý đọc rõ âm ngắt っ bằng một phách dừng ngắn khi phát âm.',
        keywords: ['bài hát', 'thể te', 'って', 'んで', 'いて', 'phát âm', 'video'],
        knowledgeLessonRef: 'Minna Bài 14',
        isUnlearnedKnowledge: true,
      },
    ],
  },
  {
    id: 'mat-web-particles',
    type: 'web',
    title: 'Bài viết web: Phân biệt trợ từ が và を trong câu biểu cảm',
    sourceRef: 'https://nihongo-guide.example.org/ga-vs-wo',
    isLinkInput: true,
    subject: 'japanese',
    curriculumRef: 'Tài liệu bổ trợ N5–N4',
    status: 'ready',
    linkedItemIds: ['item-w49-thu-1'],
    updatedAt: '2026-12-05T10:10:00+07:00',
    isDemoData: true,
    fragments: [
      {
        id: 'frag-web-1',
        materialId: 'mat-web-particles',
        locationLabel: 'Mục 2 · Tránh lỗi dịch từng từ từ tiếng Việt',
        text: 'Người Việt hay viết nhầm 「音楽を好きです」 vì dịch sát chữ “thích âm nhạc”. Trong tiếng Nhật, 好き là tính từ miêu tả trạng thái cảm nhận, nên đối tượng gây ra cảm xúc đi với が: 「音楽が好きです」.',
        keywords: ['が', 'を', '好き', 'lỗi hay gặp', 'trợ từ', 'tiếng việt'],
        knowledgeLessonRef: 'Minna Bài 9',
      },
    ],
  },
  {
    id: 'mat-notebooklm-locked',
    type: 'notebooklm',
    title: 'NotebookLM · Tổng hợp ngữ pháp Minna N5 → N4',
    sourceRef: 'https://notebooklm.google.com/notebook/kiokudo-minna-n5-n4',
    isLinkInput: true,
    subject: 'japanese',
    curriculumRef: 'Minna no Nihongo · Tổng hợp',
    status: 'permission_required',
    errorMessage: 'Không thể truy cập nguồn NotebookLM này. Vui lòng mở quyền chia sẻ cho tài khoản kết nối rồi bấm "Thử lại truy cập".',
    linkedItemIds: ['item-w49-sat-1'],
    updatedAt: '2026-12-05T15:00:00+07:00',
    isDemoData: true,
    fragments: [],
  },
  {
    id: 'mat-gdocs-b10',
    type: 'google_docs',
    title: 'Google Docs · Soạn câu ví dụ Minna Bài 10 (います / あります)',
    sourceRef: 'https://docs.google.com/document/d/kiokudo-minna-b10',
    isLinkInput: true,
    subject: 'japanese',
    curriculumRef: 'Minna no Nihongo · Bài 10',
    status: 'processing',
    extractionNote: 'Đang đồng bộ và trích xuất các đoạn từ liên kết Google Docs (OQ-02).',
    linkedItemIds: ['item-w49-fri-1'],
    updatedAt: '2026-12-06T07:30:00+07:00',
    isDemoData: true,
    fragments: [],
  },
  {
    id: 'mat-gslides-slot3',
    type: 'google_slides',
    title: 'Google Slides · Slide lớp JPD133 Slot 3 (Cho / Nhận)',
    sourceRef: 'https://docs.google.com/presentation/d/kiokudo-jpd133-slot3',
    isLinkInput: true,
    subject: 'japanese',
    curriculumRef: 'JPD133 · Slot 3',
    status: 'unsupported_extraction',
    extractionNote: 'Liên kết đã được lưu để mở tham khảo, nhưng định dạng slide hình ảnh chưa hỗ trợ trích xuất tự động cho AI RAG (OQ-02).',
    linkedItemIds: ['item-w49-fri-1'],
    updatedAt: '2026-12-05T20:00:00+07:00',
    isDemoData: true,
    fragments: [],
  },
];

/**
 * Current 7-day Study Week (Monday 2026-11-30 → Sunday 2026-12-06, Asia/Ho_Chi_Minh).
 * Designed intentionally so EVERY Gherkin scenario in Section 9.7 works cleanly out of the box:
 * - Completed on-time item (Mon)
 * - Completed late item (Tue planned, completed Thu)
 * - Missed item (Thu planned, still pending -> stays anchored on Thu!)
 * - Pending Vocabulary item today (Sun 2026-12-06) -> initial learned vocab set = 0 so Dò bài shows Empty State first,
 *   and marking today's vocab item complete immediately populates Dò bài with real JPD133 Slot 1 words!
 */
export const SEED_WEEK: StudyWeek = {
  id: 'week-2026-w49',
  label: 'Tuần 49 · 30/11 – 06/12/2026 (Minna Bài 8–10)',
  startDate: '2026-11-30',
  endDate: '2026-12-06',
  sourcePackageName: 'goi-tuan-49-minna-loc-truoc.json',
  version: 1,
  importedAt: '2026-11-30T07:00:00+07:00',
  isDemoData: true,
  days: [
    {
      date: '2026-11-30',
      dayLabel: 'Thứ 2',
      items: [
        {
          id: 'item-w49-mon-1',
          weekId: 'week-2026-w49',
          plannedDate: '2026-11-30',
          subject: 'japanese',
          title: 'Ngữ pháp Minna Bài 8 · Tính từ đuôi い và な',
          goal: 'Phân biệt cách nối danh từ và phủ định của tính từ い/な không nhầm lẫn.',
          knowledgeSummary: ['N は A(い)/A(な) です', 'Phủ định A(い)くない / A(な)じゃありません', 'Phó từ とても / あまり'],
          knowledgeUnitIds: ['ku-b8-adj'],
          vocabularyIds: [],
          materialIds: ['mat-minna-pdf'],
          plannedMinutes: 35,
          linkedPractices: [{ kind: 'grammar', label: 'Mở Ngữ pháp Bài 8', href: '/grammar' }],
          status: 'completed',
          completedAt: '2026-11-30T20:15:00+07:00',
          completionCount: 1,
          isDemoData: true,
        },
      ],
    },
    {
      date: '2026-12-01',
      dayLabel: 'Thứ 3',
      items: [
        {
          id: 'item-w49-tue-1',
          weekId: 'week-2026-w49',
          plannedDate: '2026-12-01',
          subject: 'japanese',
          title: 'Đọc hiểu & trợ từ が / を (Minna Bài 9)',
          goal: 'Đặt đúng trợ từ が với 好き・嫌い・上手・わかります trong 5 câu ví dụ.',
          knowledgeSummary: ['N が 好き / 嫌い です', 'N が 上手 / 下手 です', 'Lỗi phổ biến của người Việt với を'],
          knowledgeUnitIds: ['ku-b9-ga'],
          vocabularyIds: [],
          materialIds: ['mat-minna-pdf', 'mat-web-particles'],
          plannedMinutes: 30,
          linkedPractices: [{ kind: 'grammar', label: 'Luyện bài tập ngữ pháp', href: '/grammar/practice' }],
          status: 'completed',
          // Completed late on 2026-12-03 while retaining plannedDate 2026-12-01 (SPEC-FR-002)
          completedAt: '2026-12-03T21:10:00+07:00',
          completionCount: 1,
          isDemoData: true,
        },
      ],
    },
    {
      date: '2026-12-02',
      dayLabel: 'Thứ 4',
      items: [
        {
          id: 'item-w49-wed-1',
          weekId: 'week-2026-w49',
          plannedDate: '2026-12-02',
          subject: 'japanese',
          title: 'Làm quen sơ đồ 3 nhóm động từ & quy tắc biến âm',
          goal: 'Nhận diện được Nhóm 1, 2, 3 trước khi luyện chia thể Te ở cuối tuần.',
          knowledgeSummary: ['Phân loại Nhóm 1 (Godan), Nhóm 2 (Ichidan), Nhóm 3', 'Nhận diện ngoại lệ 行く / 帰る'],
          knowledgeUnitIds: ['ku-verb-groups'],
          vocabularyIds: [],
          materialIds: ['mat-te-note', 'mat-verb-image'],
          plannedMinutes: 25,
          linkedPractices: [{ kind: 'conjugation', label: 'Luyện chia động từ', href: '/conjugation' }],
          status: 'completed',
          completedAt: '2026-12-02T21:00:00+07:00',
          completionCount: 1,
          isDemoData: true,
        },
      ],
    },
    {
      date: '2026-12-03',
      dayLabel: 'Thứ 5',
      items: [
        {
          id: 'item-w49-thu-1',
          weekId: 'week-2026-w49',
          plannedDate: '2026-12-03',
          subject: 'japanese',
          title: 'Từ vựng Minna / JPD133 Slot 3 · Đồ vật & Cho/Nhận',
          goal: 'Nắm 5 từ cốt lõi chủ đề cho/nhận để bổ sung vào kho Dò bài.',
          knowledgeSummary: ['Từ vựng JPD133 Slot 3 (5 từ có định danh ổn định)', 'Câu ví dụ ngắn chủ đề tặng/cho mượn'],
          knowledgeUnitIds: ['ku-slot3-vocab'],
          vocabularyIds: slot3VocabIds,
          materialIds: ['mat-gslides-slot3'],
          plannedMinutes: 30,
          linkedPractices: [{ kind: 'dobai', label: 'Dò bài sau khi hoàn thành', href: '/dobai' }],
          // Intentionally pending on past date -> demonstrates Missed Item anchored on planned date!
          status: 'pending',
          completedAt: null,
          completionCount: 0,
          isDemoData: true,
        },
      ],
    },
    {
      date: '2026-12-04',
      dayLabel: 'Thứ 6',
      items: [
        {
          id: 'item-w49-fri-1',
          weekId: 'week-2026-w49',
          plannedDate: '2026-12-04',
          subject: 'japanese',
          title: 'Từ vựng Minna / JPD133 Slot 4 · Sở thích & Hoạt động',
          goal: 'Ghi nhớ nhóm từ sở thích đi kèm mẫu N が 好きです.',
          knowledgeSummary: ['Từ vựng JPD133 Slot 4 (4 từ cốt lõi)', 'Liên kết Google Docs Bài 10'],
          knowledgeUnitIds: ['ku-slot4-vocab'],
          vocabularyIds: slot4VocabIds,
          materialIds: ['mat-gdocs-b10'],
          plannedMinutes: 25,
          linkedPractices: [{ kind: 'dobai', label: 'Dò bài từ vựng', href: '/dobai' }],
          status: 'pending',
          completedAt: null,
          completionCount: 0,
          isDemoData: true,
        },
      ],
    },
    {
      date: '2026-12-05',
      dayLabel: 'Thứ 7',
      items: [
        {
          id: 'item-w49-sat-1',
          weekId: 'week-2026-w49',
          plannedDate: '2026-12-05',
          subject: 'japanese',
          title: 'Tổng ôn Bài 8–9 qua nguồn NotebookLM',
          goal: 'Kiểm tra quyền truy cập liên kết NotebookLM và tổng hợp lỗi sai trợ từ.',
          knowledgeSummary: ['Ôn mẫu câu S1 から、S2', 'Kiểm tra nguồn tổng hợp NotebookLM'],
          knowledgeUnitIds: ['ku-b9-review'],
          vocabularyIds: [],
          materialIds: ['mat-notebooklm-locked', 'mat-minna-pdf'],
          plannedMinutes: 30,
          linkedPractices: [{ kind: 'grammar', label: 'Luyện tập ngữ pháp', href: '/grammar/practice' }],
          status: 'pending',
          completedAt: null,
          completionCount: 0,
          isDemoData: true,
        },
      ],
    },
    {
      date: '2026-12-06',
      dayLabel: 'Chủ nhật',
      items: [
        {
          id: 'item-w49-sun-1',
          weekId: 'week-2026-w49',
          plannedDate: '2026-12-06',
          subject: 'japanese',
          title: 'Từ vựng Minna / JPD133 Slot 1 · Gia đình & Nơi ở',
          goal: 'Hoàn thành mục từ vựng hôm nay để đưa toàn bộ 5 từ Slot 1 vào tập từ đã học cho Dò bài.',
          knowledgeSummary: ['5 từ vựng Slot 1 có định danh ổn định', 'Nghe Audio hội thoại Bài 8 (00:43–01:15)'],
          knowledgeUnitIds: ['ku-slot1-vocab'],
          vocabularyIds: slot1VocabIds,
          materialIds: ['mat-audio-b8', 'mat-minna-pdf'],
          plannedMinutes: 35,
          linkedPractices: [{ kind: 'dobai', label: 'Mở Bàn Dò Bài', href: '/dobai' }],
          status: 'pending',
          completedAt: null,
          completionCount: 0,
          isDemoData: true,
        },
        {
          id: 'item-w49-sun-2',
          weekId: 'week-2026-w49',
          plannedDate: '2026-12-06',
          subject: 'japanese',
          title: 'Luyện phản xạ chia động từ Thể Te & Thể Ru',
          goal: 'Luyện 10 câu chia thể Te/Ru và dùng nút Giải thích bằng AI cho các ngoại lệ khó nhớ.',
          knowledgeSummary: ['Quy tắc biến âm Thể Te (Nhóm 1, 2, 3)', 'Thể từ điển Thể Ru'],
          knowledgeUnitIds: ['ku-te-ru-drill'],
          vocabularyIds: [],
          materialIds: ['mat-te-note', 'mat-video-te', 'mat-verb-image'],
          plannedMinutes: 25,
          linkedPractices: [{ kind: 'conjugation', label: 'Vào luyện Chia động từ', href: '/conjugation' }],
          status: 'pending',
          completedAt: null,
          completionCount: 0,
          isDemoData: true,
        },
      ],
    },
  ],
};

/**
 * Deterministic historical activity intervals (in Asia/Ho_Chi_Minh) to populate Dashboard & Reports.
 * Includes two overlapping intervals on 2026-12-02 from 2 tabs to prove deduplication!
 */
export const SEED_ACTIVITY_INTERVALS: StudyActivityInterval[] = [
  {
    id: 'iv-seed-1',
    tabId: 'tab-seed-a',
    startMs: new Date('2026-11-30T19:40:00+07:00').getTime(),
    endMs: new Date('2026-11-30T20:15:00+07:00').getTime(), // 35m
    screen: '/study',
    itemId: 'item-w49-mon-1',
  },
  {
    id: 'iv-seed-2',
    tabId: 'tab-seed-a',
    startMs: new Date('2026-12-02T20:35:00+07:00').getTime(),
    endMs: new Date('2026-12-02T21:00:00+07:00').getTime(), // 25m
    screen: '/conjugation',
    itemId: 'item-w49-wed-1',
  },
  {
    // Overlapping second tab on 2026-12-02: must NOT add extra minutes!
    id: 'iv-seed-2-tab-b',
    tabId: 'tab-seed-b',
    startMs: new Date('2026-12-02T20:40:00+07:00').getTime(),
    endMs: new Date('2026-12-02T20:55:00+07:00').getTime(),
    screen: '/library',
  },
  {
    id: 'iv-seed-3',
    tabId: 'tab-seed-a',
    startMs: new Date('2026-12-03T20:42:00+07:00').getTime(),
    endMs: new Date('2026-12-03T21:10:00+07:00').getTime(), // 28m
    screen: '/study',
    itemId: 'item-w49-tue-1',
  },
  {
    id: 'iv-seed-4',
    tabId: 'tab-seed-a',
    startMs: new Date('2026-12-06T08:10:00+07:00').getTime(),
    endMs: new Date('2026-12-06T08:22:00+07:00').getTime(), // 12m today
    screen: '/',
  },
];

export function createInitialWorkspaceState(): KiokudoWorkspaceState {
  return {
    referenceToday: REFERENCE_TODAY,
    goals: SEED_GOALS,
    week: SEED_WEEK,
    vocabularyCatalog: SEED_VOCABULARY_CATALOG,
    materials: SEED_MATERIALS,
    activityIntervals: SEED_ACTIVITY_INTERVALS,
    reviewSessions: [],
    conjugationAttempts: [
      {
        id: 'conj-seed-1',
        timestamp: '2026-12-02T20:50:00+07:00',
        verbId: 'v3',
        verbKanji: '行く',
        group: 1,
        targetForm: 'te',
        userInput: 'いいて',
        expectedHiragana: 'いって',
        isCorrect: false,
      },
      {
        id: 'conj-seed-2',
        timestamp: '2026-12-02T20:52:00+07:00',
        verbId: 'v1',
        verbKanji: '食べる',
        group: 2,
        targetForm: 'te',
        userInput: 'たべて',
        expectedHiragana: 'たべて',
        isCorrect: true,
      },
    ],
    aiConversations: [],
    latestReport: null,
    latestSuggestion: null,
  };
}

/**
 * Sample 7-day import packages for /import screen (SPEC-FR-001 & OQ-01).
 */
export const SAMPLE_IMPORT_PACKAGES: Record<'valid_next_week' | 'with_errors' | 'reimport_same_week', { label: string; description: string; payload: WeekImportPayload }> = {
  valid_next_week: {
    label: 'Gói tuần hợp lệ (Tuần 50 · Minna Bài 10–11)',
    description: 'Đủ 7 ngày, có mục từ vựng Minna, luyện chia động từ và giữ trống lộ trình IELTS.',
    payload: {
      weekId: 'week-2026-w50',
      label: 'Tuần 50 · 07/12 – 13/12/2026 (Minna Bài 10–11)',
      startDate: '2026-12-07',
      sourcePackageName: 'goi-tuan-50-minna-b10-b11.json',
      version: 1,
      days: [
        {
          date: '2026-12-07',
          dayLabel: 'Thứ 2',
          items: [
            {
              id: 'item-w50-mon-1',
              subject: 'japanese',
              title: 'Từ vựng Minna Bài 10 · Vị trí & Tồn tại (います/あります)',
              goal: 'Ghi nhớ nhóm từ vựng Slot 1 & vị trí không gian để đưa vào Dò bài.',
              knowledgeSummary: ['Động từ います / あります', 'Từ vựng Slot 1 ôn củng cố'],
              vocabularyIds: slot1VocabIds,
              materialIds: ['mat-gdocs-b10'],
              plannedMinutes: 30,
              linkedPractices: [{ kind: 'dobai', label: 'Dò bài từ vựng', href: '/dobai' }],
            },
          ],
        },
        {
          date: '2026-12-08',
          dayLabel: 'Thứ 3',
          items: [
            {
              id: 'item-w50-tue-1',
              subject: 'japanese',
              title: 'Luyện chia động từ Thể Te · Ngoại lệ Nhóm 1',
              goal: 'Đạt 80% câu đúng với nhóm ngoại lệ đuôi る (帰る, 走る, 入る).',
              knowledgeSummary: ['Ngoại lệ Nhóm 1 đuôi る', 'Biến âm 行く → 行って'],
              vocabularyIds: [],
              materialIds: ['mat-te-note', 'mat-verb-image'],
              plannedMinutes: 25,
              linkedPractices: [{ kind: 'conjugation', label: 'Chia động từ', href: '/conjugation' }],
            },
          ],
        },
        {
          date: '2026-12-09',
          dayLabel: 'Thứ 4',
          items: [
            {
              id: 'item-w50-wed-1',
              subject: 'japanese',
              title: 'Từ vựng Minna / JPD133 Slot 3 · Đồ vật & Cho/Nhận',
              goal: 'Hoàn thành 5 từ chủ đề cho/nhận.',
              knowledgeSummary: ['Từ vựng Slot 3 (5 từ)'],
              vocabularyIds: slot3VocabIds,
              materialIds: ['mat-gslides-slot3'],
              plannedMinutes: 30,
              linkedPractices: [{ kind: 'dobai', label: 'Dò bài', href: '/dobai' }],
            },
          ],
        },
        {
          date: '2026-12-10',
          dayLabel: 'Thứ 5',
          items: [
            {
              id: 'item-w50-thu-1',
              subject: 'japanese',
              title: 'Nghe hiểu Minna Bài 8 & đối chiếu transcript',
              goal: 'Nghe và hỏi AI về đoạn phân biệt cách xưng hô trong hội thoại.',
              knowledgeSummary: ['Audio Bài 8 (00:14–01:15)', 'Cách dùng 父/母 vs お父さん/お母さん'],
              vocabularyIds: [],
              materialIds: ['mat-audio-b8'],
              plannedMinutes: 25,
              linkedPractices: [{ kind: 'grammar', label: 'Ngữ pháp', href: '/grammar' }],
            },
          ],
        },
        {
          date: '2026-12-11',
          dayLabel: 'Thứ 6',
          items: [
            {
              id: 'item-w50-fri-1',
              subject: 'japanese',
              title: 'Từ vựng JPD133 Slot 4 · Sở thích & Hoạt động',
              goal: 'Ôn tập và đánh dấu thuộc 4 từ chủ đề sở thích.',
              knowledgeSummary: ['Từ vựng Slot 4 (4 từ)'],
              vocabularyIds: slot4VocabIds,
              materialIds: ['mat-web-particles'],
              plannedMinutes: 25,
              linkedPractices: [{ kind: 'dobai', label: 'Dò bài', href: '/dobai' }],
            },
          ],
        },
        {
          date: '2026-12-12',
          dayLabel: 'Thứ 7',
          items: [
            {
              id: 'item-w50-sat-1',
              subject: 'japanese',
              title: 'Tổng hợp mẫu câu Bài 8–10 & hỏi đáp AI theo đoạn',
              goal: 'Giải quyết các điểm còn nhầm lẫn giữa が, を và から.',
              knowledgeSummary: ['So sánh が và を', 'Mẫu câu nguyên nhân から'],
              vocabularyIds: [],
              materialIds: ['mat-minna-pdf', 'mat-web-particles'],
              plannedMinutes: 35,
              linkedPractices: [{ kind: 'grammar', label: 'Luyện tập ngữ pháp', href: '/grammar/practice' }],
            },
          ],
        },
        {
          date: '2026-12-13',
          dayLabel: 'Chủ nhật',
          items: [
            {
              id: 'item-w50-sun-1',
              subject: 'japanese',
              title: 'Kiểm tra tiến độ cuối tuần & xem đề xuất Cố vấn',
              goal: 'Đối chiếu thời gian học thực tế và chuẩn bị gói Tuần 51.',
              knowledgeSummary: ['Tổng kết tiến độ tuần 50', 'Chuẩn bị tài liệu IELTS (nếu đã sẵn sàng)'],
              vocabularyIds: [],
              materialIds: [],
              plannedMinutes: 20,
              linkedPractices: [{ kind: 'dobai', label: 'Dò bài tổng hợp', href: '/dobai' }],
            },
          ],
        },
      ],
    },
  },
  with_errors: {
    label: 'Gói mẫu có lỗi dữ liệu (kiểm thử phát hiện lỗi)',
    description: 'Thiếu mục tiêu ở Thứ 2, thời lượng bằng 0 ở Thứ 4 và thiếu kiến thức ở Thứ 6 để kiểm thử cảnh báo từng trường.',
    payload: {
      weekId: 'week-2026-err',
      label: 'Tuần kiểm thử lỗi nhập liệu',
      startDate: '2026-12-07',
      sourcePackageName: 'goi-tuan-bi-loi.json',
      days: [
        {
          date: '2026-12-07',
          dayLabel: 'Thứ 2',
          items: [
            {
              id: 'err-d1-i1',
              subject: 'japanese',
              title: 'Từ vựng Minna Bài 10',
              goal: '', // Missing goal!
              knowledgeSummary: ['Danh từ chỉ vị trí'],
              plannedMinutes: 30,
            },
          ],
        },
        { date: '2026-12-08', dayLabel: 'Thứ 3', items: [] },
        {
          date: '2026-12-09',
          dayLabel: 'Thứ 4',
          items: [
            {
              id: 'err-d3-i1',
              subject: 'japanese',
              title: 'Luyện chia động từ',
              goal: 'Luyện 15 động từ Nhóm 1',
              knowledgeSummary: ['Biến âm thể Te'],
              plannedMinutes: 0, // Invalid minutes!
            },
          ],
        },
        { date: '2026-12-10', dayLabel: 'Thứ 5', items: [] },
        {
          date: '2026-12-11',
          dayLabel: 'Thứ 6',
          items: [
            {
              id: 'err-d5-i1',
              subject: 'japanese',
              title: '', // Missing title!
              goal: 'Ôn ngữ pháp',
              knowledgeSummary: [], // Empty knowledge!
              plannedMinutes: 25,
            },
          ],
        },
        { date: '2026-12-12', dayLabel: 'Thứ 7', items: [] },
        { date: '2026-12-13', dayLabel: 'Chủ nhật', items: [] },
      ],
    },
  },
  reimport_same_week: {
    label: 'Nạp lại cùng Tuần 49 (kiểm thử chống nhân đôi lịch sử)',
    description: 'Dùng cùng weekId "week-2026-w49" để kiểm chứng việc giữ nguyên trạng thái hoàn thành và cảnh báo thay đổi nội dung (OQ-01).',
    payload: {
      weekId: SEED_WEEK.id,
      label: 'Tuần 49 · 30/11 – 06/12/2026 (Bản cập nhật v2)',
      startDate: SEED_WEEK.startDate,
      sourcePackageName: 'goi-tuan-49-minna-v2.json',
      version: 2,
      days: SEED_WEEK.days.map((day, idx) => ({
        date: day.date,
        dayLabel: day.dayLabel,
        items: day.items.map((item) => ({
          id: item.id,
          subject: item.subject,
          title: idx === 0 ? `${item.title} (bổ sung ví dụ)` : item.title,
          goal: item.goal,
          knowledgeSummary: item.knowledgeSummary,
          vocabularyIds: item.vocabularyIds,
          materialIds: item.materialIds,
          plannedMinutes: item.plannedMinutes,
          linkedPractices: item.linkedPractices,
        })),
      })),
    },
  },
};
