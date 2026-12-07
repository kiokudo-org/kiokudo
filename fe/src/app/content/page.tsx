'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';

interface OverviewData {
  grammar: { lessons: number; patterns: number; exercises: number };
  vocab: { totalCards: number; decks: Array<{ id: string; name: string; description: string }> };
  ielts: { materials: number; vocab: number };
}

interface VocabCardItem {
  id: string;
  deckId: string;
  type: string;
  front: string;
  reading: string | null;
  meaning: string;
  pitch: string | null;
  sentence: string | null;
  tags: (string | number)[];
}

interface PatternItem {
  id: string;
  lessonId: string;
  patternNumber: number;
  jlptLevel: string;
  difficultyScore: number;
  patternTemplate: string;
  structureSlots: Array<{ slot: string; type: string }>;
  meaningVi: string;
  meaningJa: string | null;
  usageNote: string | null;
  examples: Array<{ ja: string; vi?: string }>;
}

interface ExerciseItem {
  id: string;
  patternId: string;
  exerciseType: string;
  difficulty: number;
  question: string;
  sentenceWithCloze: string | null;
  optionA: string | null;
  optionB: string | null;
  optionC: string | null;
  optionD: string | null;
  correctOption: string | null;
  answerText: string | null;
  explanationVi: string | null;
}

export default function ContentManagementPage() {
  const [activeTab, setActiveTab] = useState<'overview' | 'vocab' | 'patterns' | 'exercises'>('overview');

  // Overview state
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);

  // Vocab state
  const [vocabItems, setVocabItems] = useState<VocabCardItem[]>([]);
  const [vocabTotal, setVocabTotal] = useState(0);
  const [vocabPage, setVocabPage] = useState(0);
  const [vocabSearch, setVocabSearch] = useState('');
  const [vocabDeck, setVocabDeck] = useState('');
  const [loadingVocab, setLoadingVocab] = useState(false);
  const VOCAB_LIMIT = 20;

  // Patterns state
  const [patterns, setPatterns] = useState<PatternItem[]>([]);
  const [patternsTotal, setPatternsTotal] = useState(0);
  const [patternJlpt, setPatternJlpt] = useState('');
  const [loadingPatterns, setLoadingPatterns] = useState(false);

  // Exercises state
  const [exercises, setExercises] = useState<ExerciseItem[]>([]);
  const [exercisesTotal, setExercisesTotal] = useState(0);
  const [exerciseType, setExerciseType] = useState('');
  const [revealedAnswers, setRevealedAnswers] = useState<Record<string, boolean>>({});
  const [loadingExercises, setLoadingExercises] = useState(false);

  // Error state
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Fetch Overview
  const fetchOverview = useCallback(async () => {
    setLoadingOverview(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/backend/api/v1/content/overview');
      if (!res.ok) throw new Error('Không thể tải dữ liệu tổng quan');
      const data = await res.json();
      setOverview(data);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi kết nối máy chủ');
    } finally {
      setLoadingOverview(false);
    }
  }, []);

  // Fetch Vocab
  const fetchVocab = useCallback(async (page = 0, search = '', deck = '') => {
    setLoadingVocab(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams();
      params.set('limit', String(VOCAB_LIMIT));
      params.set('offset', String(page * VOCAB_LIMIT));
      if (search.trim()) params.set('q', search.trim());
      if (deck) params.set('deckId', deck);

      const res = await fetch(`/api/backend/api/v1/content/vocab?${params.toString()}`);
      if (!res.ok) throw new Error('Không thể tải kho từ vựng');
      const data = await res.json();
      setVocabItems(data.items || []);
      setVocabTotal(data.total || 0);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi tải từ vựng');
    } finally {
      setLoadingVocab(false);
    }
  }, []);

  // Fetch Patterns
  const fetchPatterns = useCallback(async (jlpt = '') => {
    setLoadingPatterns(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams();
      params.set('limit', '50');
      if (jlpt) params.set('jlpt', jlpt);

      const res = await fetch(`/api/backend/api/v1/content/patterns?${params.toString()}`);
      if (!res.ok) throw new Error('Không thể tải danh sách ngữ pháp');
      const data = await res.json();
      setPatterns(data.items || []);
      setPatternsTotal(data.total || 0);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi tải ngữ pháp');
    } finally {
      setLoadingPatterns(false);
    }
  }, []);

  // Fetch Exercises
  const fetchExercises = useCallback(async (type = '') => {
    setLoadingExercises(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams();
      params.set('limit', '50');
      if (type) params.set('type', type);

      const res = await fetch(`/api/backend/api/v1/content/exercises?${params.toString()}`);
      if (!res.ok) throw new Error('Không thể tải ngân hàng bài tập');
      const data = await res.json();
      setExercises(data.items || []);
      setExercisesTotal(data.total || 0);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi tải bài tập');
    } finally {
      setLoadingExercises(false);
    }
  }, []);

  // Initial load
  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  useEffect(() => {
    if (activeTab === 'vocab') {
      fetchVocab(vocabPage, vocabSearch, vocabDeck);
    } else if (activeTab === 'patterns') {
      fetchPatterns(patternJlpt);
    } else if (activeTab === 'exercises') {
      fetchExercises(exerciseType);
    }
  }, [activeTab, vocabPage, vocabDeck, patternJlpt, exerciseType, fetchVocab, fetchPatterns, fetchExercises]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setVocabPage(0);
    fetchVocab(0, vocabSearch, vocabDeck);
  };

  const toggleAnswer = (id: string) => {
    setRevealedAnswers(prev => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div>
      {/* Header */}
      <div className="hd">
        <div>
          <div className="e">管理 · CONTENT MANAGEMENT HUB</div>
          <h1>Quản lý nội dung<small>Tra cứu & xem kho học liệu (Chỉ đọc · Read-only)</small></h1>
        </div>
        <div className="meta">
          <Link href="/#/" className="lnk" style={{ marginRight: '14px' }}>← Về Trang chủ</Link>
          <span>Quyền truy cập: <b>Khám phá & Tra cứu</b></span>
        </div>
      </div>

      {/* Tabs navigation */}
      <div style={{ marginBottom: '20px', borderBottom: '1px solid var(--line)', paddingBottom: '10px' }}>
        <button
          className={`chip ${activeTab === 'overview' ? 'on' : ''}`}
          onClick={() => setActiveTab('overview')}
        >
          📊 Tổng quan học liệu
        </button>
        <button
          className={`chip ${activeTab === 'vocab' ? 'on' : ''}`}
          onClick={() => setActiveTab('vocab')}
        >
          🎴 Từ vựng JPD133 ({overview?.vocab.totalCards ?? '...'})
        </button>
        <button
          className={`chip ${activeTab === 'patterns' ? 'on' : ''}`}
          onClick={() => setActiveTab('patterns')}
        >
          文 Cấu trúc ngữ pháp ({overview?.grammar.patterns ?? '...'})
        </button>
        <button
          className={`chip ${activeTab === 'exercises' ? 'on' : ''}`}
          onClick={() => setActiveTab('exercises')}
        >
          ✍️ Ngân hàng bài tập ({overview?.grammar.exercises ?? '...'})
        </button>
      </div>

      {/* Error Banner */}
      {errorMsg && (
        <div className="box" style={{ borderColor: 'var(--shu)', color: 'var(--shu)', marginBottom: '18px' }}>
          <b>Lưu ý:</b> {errorMsg}
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 1: TỔNG QUAN HỌC LIỆU */}
      {/* ============================================================== */}
      {activeTab === 'overview' && (
        <div>
          {loadingOverview && <p className="meta">Đang tải số liệu tổng quan...</p>}

          <div className="row r4" style={{ marginBottom: '24px' }}>
            <div className="box fr">
              <div className="meta" style={{ letterSpacing: '.15em' }}>TỪ VỰNG JPD133</div>
              <div style={{ fontSize: '2.4rem', fontWeight: 700, margin: '8px 0', fontFamily: 'var(--font-mincho), serif' }}>
                {overview?.vocab.totalCards ?? '—'}
              </div>
              <div className="sub" style={{ fontSize: '.84rem' }}>
                {overview?.vocab.decks.length ?? 0} bộ thẻ đã nạp vào hệ thống
              </div>
              <button
                className="lnk"
                style={{ marginTop: '12px', display: 'inline-block' }}
                onClick={() => setActiveTab('vocab')}
              >
                Xem danh sách từ vựng →
              </button>
            </div>

            <div className="box fr">
              <div className="meta" style={{ letterSpacing: '.15em' }}>NGỮ PHÁP JPD133</div>
              <div style={{ fontSize: '2.4rem', fontWeight: 700, margin: '8px 0', fontFamily: 'var(--font-mincho), serif' }}>
                {overview?.grammar.patterns ?? '—'}
              </div>
              <div className="sub" style={{ fontSize: '.84rem' }}>
                {overview?.grammar.lessons ?? 0} bài học chuẩn hóa N5/N4
              </div>
              <button
                className="lnk"
                style={{ marginTop: '12px', display: 'inline-block' }}
                onClick={() => setActiveTab('patterns')}
              >
                Xem các mẫu câu →
              </button>
            </div>

            <div className="box fr">
              <div className="meta" style={{ letterSpacing: '.15em' }}>BÀI TẬP THỰC HÀNH</div>
              <div style={{ fontSize: '2.4rem', fontWeight: 700, margin: '8px 0', fontFamily: 'var(--font-mincho), serif' }}>
                {overview?.grammar.exercises ?? '—'}
              </div>
              <div className="sub" style={{ fontSize: '.84rem' }}>
                Kho câu hỏi điền từ & trắc nghiệm
              </div>
              <button
                className="lnk"
                style={{ marginTop: '12px', display: 'inline-block' }}
                onClick={() => setActiveTab('exercises')}
              >
                Mở ngân hàng bài tập →
              </button>
            </div>

            <div className="box fr">
              <div className="meta" style={{ letterSpacing: '.15em' }}>HỌC LIỆU IELTS</div>
              <div style={{ fontSize: '2.4rem', fontWeight: 700, margin: '8px 0', fontFamily: 'var(--font-mincho), serif' }}>
                {overview?.ielts.materials ?? '0'}
              </div>
              <div className="sub" style={{ fontSize: '.84rem' }}>
                {overview?.ielts.vocab ?? 0} từ vựng học thuật ghi chú
              </div>
              <Link href="/ielts" className="lnk" style={{ marginTop: '12px', display: 'inline-block' }}>
                Mở phân hệ IELTS →
              </Link>
            </div>
          </div>

          {/* Decks Information */}
          <div className="box" style={{ marginBottom: '24px' }}>
            <h3 style={{ margin: '0 0 12px', fontFamily: 'var(--font-mincho), serif' }}>Danh sách bộ từ vựng (Decks)</h3>
            <div className="tb">
              <table>
                <thead>
                  <tr>
                    <th>MÃ BỘ THẺ</th>
                    <th>TÊN BỘ THẺ</th>
                    <th>MÔ TẢ NGUỒN DỮ LIỆU</th>
                    <th>THAO TÁC</th>
                  </tr>
                </thead>
                <tbody>
                  {overview?.vocab.decks.map(d => (
                    <tr key={d.id}>
                      <td><code>{d.id}</code></td>
                      <td><b>{d.name}</b></td>
                      <td className="sub">{d.description}</td>
                      <td>
                        <button
                          className="lnk"
                          onClick={() => {
                            setVocabDeck(d.id);
                            setActiveTab('vocab');
                          }}
                        >
                          Lọc thẻ thuộc bộ này
                        </button>
                      </td>
                    </tr>
                  ))}
                  {(!overview?.vocab.decks || overview.vocab.decks.length === 0) && (
                    <tr>
                      <td colSpan={4} style={{ textAlign: 'center', padding: '20px' }} className="sub">
                        Chưa có bộ từ vựng nào được nạp.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 2: TỪ VỰNG JPD133 */}
      {/* ============================================================== */}
      {activeTab === 'vocab' && (
        <div>
          {/* Search & Filter Toolbar */}
          <form onSubmit={handleSearchSubmit} style={{ display: 'flex', gap: '10px', marginBottom: '16px', flexWrap: 'wrap' }}>
            <input
              className="in"
              style={{ flex: '1 1 260px' }}
              placeholder="Tìm kiếm theo Kanji, Hiragana, hoặc nghĩa tiếng Việt..."
              value={vocabSearch}
              onChange={e => setVocabSearch(e.target.value)}
            />
            <button type="submit" className="btn p">
              🔍 Tìm kiếm
            </button>
            {vocabSearch && (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setVocabSearch('');
                  setVocabPage(0);
                  fetchVocab(0, '', vocabDeck);
                }}
              >
                Xóa tìm
              </button>
            )}
          </form>

          {/* Deck Filters */}
          <div style={{ marginBottom: '14px' }}>
            <span className="meta" style={{ marginRight: '10px' }}>Bộ thẻ:</span>
            <button
              className={`chip ${vocabDeck === '' ? 'on' : ''}`}
              onClick={() => {
                setVocabDeck('');
                setVocabPage(0);
              }}
            >
              Tất cả
            </button>
            {overview?.vocab.decks.map(d => (
              <button
                key={d.id}
                className={`chip ${vocabDeck === d.id ? 'on' : ''}`}
                onClick={() => {
                  setVocabDeck(d.id);
                  setVocabPage(0);
                }}
              >
                {d.name}
              </button>
            ))}
          </div>

          {/* Vocab Table */}
          <div className="box">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <div className="meta">
                Hiển thị <b>{vocabItems.length}</b> / <b>{vocabTotal}</b> từ vựng
              </div>
              <div className="meta">
                Trang <b>{vocabPage + 1}</b> / <b>{Math.max(1, Math.ceil(vocabTotal / VOCAB_LIMIT))}</b>
              </div>
            </div>

            {loadingVocab ? (
              <div style={{ padding: '30px', textAlign: 'center' }} className="sub">
                Đang tải dữ liệu từ vựng... 🎋
              </div>
            ) : (
              <div className="tb">
                <table>
                  <thead>
                    <tr>
                      <th style={{ width: '40px' }}>#</th>
                      <th style={{ width: '180px' }}>TỪ VỰNG (KANJI)</th>
                      <th style={{ width: '160px' }}>CÁCH ĐỌC (KANA)</th>
                      <th>NGHĨA TIẾNG VIỆT</th>
                      <th>CÂU VÍ DỤ & DỊCH</th>
                      <th style={{ width: '130px' }}>PHÂN LOẠI</th>
                    </tr>
                  </thead>
                  <tbody>
                    {vocabItems.map((item, idx) => (
                      <tr key={item.id}>
                        <td className="meta">{vocabPage * VOCAB_LIMIT + idx + 1}</td>
                        <td>
                          <span className="jp" style={{ fontSize: '1.25rem', fontWeight: 700 }}>
                            {item.front}
                          </span>
                        </td>
                        <td>
                          <span className="jp" style={{ color: 'var(--sub)' }}>
                            {item.reading || '—'}
                          </span>
                        </td>
                        <td>
                          <b>{item.meaning}</b>
                        </td>
                        <td>
                          {item.sentence ? (
                            <div>
                              <div className="jp" style={{ fontSize: '.88rem' }}>{item.sentence}</div>
                            </div>
                          ) : (
                            <span className="sub" style={{ fontSize: '.82rem' }}>—</span>
                          )}
                        </td>
                        <td>
                          {item.tags && item.tags.length > 0 ? (
                            item.tags.filter(t => typeof t === 'string' && !t.endsWith('.json')).map((tag, tIdx) => (
                              <span key={tIdx} className="tag" style={{ marginRight: '4px', display: 'inline-block' }}>
                                {tag}
                              </span>
                            ))
                          ) : (
                            <span className="sub">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                    {vocabItems.length === 0 && (
                      <tr>
                        <td colSpan={6} style={{ textAlign: 'center', padding: '30px' }} className="sub">
                          Không tìm thấy từ vựng nào phù hợp.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination Controls */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px' }}>
              <button
                className="btn"
                disabled={vocabPage === 0 || loadingVocab}
                onClick={() => setVocabPage(p => Math.max(0, p - 1))}
              >
                ← Trang trước
              </button>
              <span className="meta">
                Trang {vocabPage + 1} / {Math.max(1, Math.ceil(vocabTotal / VOCAB_LIMIT))}
              </span>
              <button
                className="btn"
                disabled={(vocabPage + 1) * VOCAB_LIMIT >= vocabTotal || loadingVocab}
                onClick={() => setVocabPage(p => p + 1)}
              >
                Trang sau →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 3: CẤU TRÚC NGỮ PHÁP */}
      {/* ============================================================== */}
      {activeTab === 'patterns' && (
        <div>
          <div style={{ marginBottom: '14px' }}>
            <span className="meta" style={{ marginRight: '10px' }}>Trình độ JLPT:</span>
            <button
              className={`chip ${patternJlpt === '' ? 'on' : ''}`}
              onClick={() => setPatternJlpt('')}
            >
              Tất cả
            </button>
            <button
              className={`chip ${patternJlpt === 'N5' ? 'on' : ''}`}
              onClick={() => setPatternJlpt('N5')}
            >
              N5
            </button>
            <button
              className={`chip ${patternJlpt === 'N4' ? 'on' : ''}`}
              onClick={() => setPatternJlpt('N4')}
            >
              N4
            </button>
          </div>

          {loadingPatterns ? (
            <div className="box" style={{ padding: '30px', textAlign: 'center' }}>
              Đang tải danh sách mẫu câu ngữ pháp...
            </div>
          ) : (
            <div className="row">
              {patterns.map(p => (
                <div key={p.id} className="box" style={{ marginBottom: '14px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
                    <div>
                      <span className="tag" style={{ marginRight: '8px' }}>{p.jlptLevel || 'N5'}</span>
                      <span className="meta" style={{ marginRight: '8px' }}>Mã: <code>{p.id}</code></span>
                      <span className="meta">Bài học: <code>{p.lessonId}</code></span>
                    </div>
                    <span className="meta">Độ khó: {p.difficultyScore}/5</span>
                  </div>

                  <h3 className="jp" style={{ margin: '8px 0', fontSize: '1.25rem', color: 'var(--ink)' }}>
                    {p.patternTemplate}
                  </h3>

                  <p style={{ margin: '6px 0 12px', fontWeight: 600, color: 'var(--sumi-body, #47433E)' }}>
                    💡 {p.meaningVi}
                  </p>

                  {p.structureSlots && p.structureSlots.length > 0 && (
                    <div style={{ marginBottom: '10px' }}>
                      <span className="meta" style={{ display: 'block', marginBottom: '4px' }}>Cấu trúc thành phần:</span>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        {p.structureSlots.map((slot, sIdx) => (
                          <span key={sIdx} className="tag" style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}>
                            {slot.slot}: {slot.type}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {p.examples && p.examples.length > 0 && (
                    <div style={{ background: 'var(--paper)', borderLeft: '3px solid var(--gold)', padding: '10px 14px', marginTop: '10px' }}>
                      <span className="meta" style={{ display: 'block', marginBottom: '4px' }}>Ví dụ minh họa:</span>
                      {p.examples.map((ex, eIdx) => (
                        <div key={eIdx} style={{ marginBottom: '4px' }}>
                          <span className="jp" style={{ fontWeight: 600 }}>{ex.ja}</span>
                          {ex.vi && <span className="sub" style={{ marginLeft: '10px' }}>({ex.vi})</span>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}

              {patterns.length === 0 && (
                <div className="box" style={{ textAlign: 'center', padding: '30px' }}>
                  <p className="sub">Không có mẫu ngữ pháp nào.</p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 4: NGÂN HÀNG BÀI TẬP */}
      {/* ============================================================== */}
      {activeTab === 'exercises' && (
        <div>
          <div style={{ marginBottom: '14px' }}>
            <span className="meta" style={{ marginRight: '10px' }}>Dạng bài:</span>
            <button
              className={`chip ${exerciseType === '' ? 'on' : ''}`}
              onClick={() => setExerciseType('')}
            >
              Tất cả
            </button>
            <button
              className={`chip ${exerciseType === 'fill_in' ? 'on' : ''}`}
              onClick={() => setExerciseType('fill_in')}
            >
              Điền vào chỗ trống (Fill-in)
            </button>
            <button
              className={`chip ${exerciseType === 'multiple_choice' ? 'on' : ''}`}
              onClick={() => setExerciseType('multiple_choice')}
            >
              Trắc nghiệm (Multiple Choice)
            </button>
          </div>

          {loadingExercises ? (
            <div className="box" style={{ padding: '30px', textAlign: 'center' }}>
              Đang tải ngân hàng câu hỏi...
            </div>
          ) : (
            <div className="row">
              {exercises.map((ex, idx) => {
                const isRevealed = Boolean(revealedAnswers[ex.id]);
                return (
                  <div key={ex.id} className="box" style={{ marginBottom: '14px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '6px' }}>
                      <div>
                        <span className="tag" style={{ marginRight: '8px' }}>Câu #{idx + 1}</span>
                        <span className="meta" style={{ marginRight: '8px' }}>Mã: <code>{ex.id}</code></span>
                        <span className="meta">Thuộc mẫu câu: <code>{ex.patternId}</code></span>
                      </div>
                      <span className="tag" style={{ borderColor: 'var(--line)' }}>Dạng: {ex.exerciseType}</span>
                    </div>

                    <div style={{ fontSize: '1.15rem', margin: '10px 0', fontFamily: 'var(--font-mincho), serif' }}>
                      {ex.question}
                    </div>

                    {/* Multiple choice options if present */}
                    {(ex.optionA || ex.optionB || ex.optionC || ex.optionD) && (
                      <div className="row r4" style={{ gap: '8px', margin: '12px 0' }}>
                        {ex.optionA && <div className="box" style={{ padding: '8px 12px' }}>A. {ex.optionA}</div>}
                        {ex.optionB && <div className="box" style={{ padding: '8px 12px' }}>B. {ex.optionB}</div>}
                        {ex.optionC && <div className="box" style={{ padding: '8px 12px' }}>C. {ex.optionC}</div>}
                        {ex.optionD && <div className="box" style={{ padding: '8px 12px' }}>D. {ex.optionD}</div>}
                      </div>
                    )}

                    {/* Answer reveal toggle */}
                    <div style={{ marginTop: '12px', borderTop: '1px dashed var(--line)', paddingTop: '10px' }}>
                      <button
                        className="btn"
                        style={{ fontSize: '.8rem', padding: '6px 14px' }}
                        onClick={() => toggleAnswer(ex.id)}
                      >
                        {isRevealed ? '🙈 Ẩn đáp án' : '👁️ Xem đáp án & giải thích'}
                      </button>

                      {isRevealed && (
                        <div style={{ marginTop: '10px', background: 'var(--paper)', padding: '12px', borderLeft: '3px solid var(--shu)' }}>
                          <div>
                            <b>Đáp án chuẩn: </b>
                            <span className="jp" style={{ color: 'var(--shu)', fontWeight: 700, fontSize: '1.05rem' }}>
                              {ex.answerText || ex.correctOption || '—'}
                            </span>
                          </div>
                          {ex.explanationVi && (
                            <p style={{ margin: '6px 0 0', fontSize: '.88rem' }} className="sub">
                              {ex.explanationVi}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {exercises.length === 0 && (
                <div className="box" style={{ textAlign: 'center', padding: '30px' }}>
                  <p className="sub">Không có câu hỏi nào trong ngân hàng bài tập.</p>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
