'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useWorkspace } from '@/lib/workspace/WorkspaceProvider';
import { runTutorMultiAgentPipeline, type TutorSimulationMode } from '@/lib/workspace/rag-agents';
import type { AIConversation, SourceCitation } from '@/lib/workspace/types';

function StudyRoomContent() {
  const searchParams = useSearchParams();
  const initialMatId = searchParams.get('material') || '';
  const initialFragId = searchParams.get('fragment') || '';
  const contextItemId = searchParams.get('item') || undefined;

  const { state, retryMaterialAccess, addAIConversation } = useWorkspace();

  const [activeMaterialId, setActiveMaterialId] = useState<string>(
    initialMatId || state.materials.find((m) => m.status === 'ready')?.id || state.materials[0]?.id || ''
  );
  const [selectedFragmentId, setSelectedFragmentId] = useState<string>(initialFragId);
  const [selectedText, setSelectedText] = useState<string>('');
  const [citedFragmentId, setCitedFragmentId] = useState<string>(initialFragId);

  // AI Tutor state
  const [question, setQuestion] = useState('');
  const [simMode, setSimMode] = useState<TutorSimulationMode>('auto');
  const [isThinking, setIsThinking] = useState(false);
  const [activeStageIndex, setActiveStageIndex] = useState<number>(0);
  const [activeConversation, setActiveConversation] = useState<AIConversation | null>(
    state.aiConversations[0] || null
  );

  // Sync URL params if user navigates via citation link
  useEffect(() => {
    if (initialMatId && state.materials.some((m) => m.id === initialMatId)) {
      setActiveMaterialId(initialMatId);
    }
    if (initialFragId) {
      setSelectedFragmentId(initialFragId);
      setCitedFragmentId(initialFragId);
    }
  }, [initialMatId, initialFragId, state.materials]);

  const activeMaterial = useMemo(
    () => state.materials.find((m) => m.id === activeMaterialId) || state.materials[0] || null,
    [state.materials, activeMaterialId]
  );

  const selectedFragment = useMemo(
    () => activeMaterial?.fragments.find((f) => f.id === selectedFragmentId) || null,
    [activeMaterial, selectedFragmentId]
  );

  // Support selecting free text inside a fragment via browser selection (SPEC-FR-006)
  const handleCaptureBrowserSelection = (fragmentId: string) => {
    const sel = typeof window !== 'undefined' ? window.getSelection()?.toString().trim() : '';
    if (sel && sel.length >= 4) {
      setSelectedFragmentId(fragmentId);
      setSelectedText(sel);
    }
  };

  const handleSelectFullFragment = (fragmentId: string, text: string) => {
    setSelectedFragmentId(fragmentId);
    setSelectedText(text);
  };

  const executeTutorQuery = (overrideMode?: TutorSimulationMode, overrideQuestion?: string) => {
    const q = (overrideQuestion ?? question).trim();
    if (!q) return;

    setIsThinking(true);
    setActiveStageIndex(1);

    // Brief staged progression so the user can inspect the 3-agent sequence clearly
    window.setTimeout(() => setActiveStageIndex(2), 180);
    window.setTimeout(() => setActiveStageIndex(3), 360);
    window.setTimeout(() => {
      const result = runTutorMultiAgentPipeline({
        question: q,
        materials: state.materials,
        contextItemId,
        selectedMaterialId: activeMaterial?.id,
        selectedFragmentId: selectedFragment?.id,
        selectedText: selectedText || selectedFragment?.text,
        simulationMode: overrideMode ?? simMode,
      });
      setActiveConversation(result);
      addAIConversation(result);
      setIsThinking(false);
      setActiveStageIndex(0);
    }, 520);
  };

  const handleAskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    executeTutorQuery();
  };

  // Clicking a citation jumps straight to the cited document and highlights the cited fragment
  const handleOpenCitation = (citation: SourceCitation) => {
    setActiveMaterialId(citation.materialId);
    setSelectedFragmentId(citation.fragmentId);
    setCitedFragmentId(citation.fragmentId);
  };

  return (
    <div className="kw-shell-wide">
      <header className="kw-page-head">
        <div>
          <div className="kw-kicker">
            SPEC-FR-006 &amp; SPEC-FR-007 &amp; SPEC-FR-012 · Trình xem tài liệu + Trợ giảng AI Multi-Agent (Mô phỏng OQ-05)
          </div>
          <h1 className="kw-title">Không gian học &amp; Hỏi AI theo đoạn</h1>
          <p className="kw-subtitle">
            Bôi đen hoặc chọn một đoạn trong tài liệu (hoặc transcript/OCR theo đề xuất OQ-07) rồi đặt câu hỏi. Trợ giảng truy xuất toàn bộ kho sẵn sàng — kể cả kiến thức chưa học mà không làm đổi trạng thái đã học.
          </p>
        </div>
        <div className="kw-head-actions">
          <Link href="/library" className="kw-btn">
            ← Thư viện tài liệu
          </Link>
        </div>
      </header>

      <div className="kw-study-split">
        {/* LEFT ZONE (58%): Document Viewer */}
        <section className="kw-panel" aria-label="Trình xem tài liệu">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 14, flexWrap: 'wrap' }}>
            <div style={{ flex: '1 1 280px' }}>
              <label className="kw-label" htmlFor="study-material-select">
                Tài liệu đang mở
              </label>
              <select
                id="study-material-select"
                className="kw-select"
                value={activeMaterial?.id || ''}
                onChange={(e) => {
                  setActiveMaterialId(e.target.value);
                  setSelectedFragmentId('');
                  setSelectedText('');
                  setCitedFragmentId('');
                }}
              >
                {state.materials.map((m) => (
                  <option key={m.id} value={m.id}>
                    [{m.type.toUpperCase()}] {m.title} — {m.status === 'ready' ? 'Sẵn sàng' : m.status === 'permission_required' ? 'Cần mở quyền' : 'Chưa sẵn sàng'}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {activeMaterial && (
            <>
              <div className="kw-meta" style={{ marginBottom: 14 }}>
                <span>Giáo trình: {activeMaterial.curriculumRef}</span>
                <span>·</span>
                <span>Nguồn: {activeMaterial.sourceRef}</span>
                <span>·</span>
                <span className={activeMaterial.status === 'ready' ? 'kw-status-ok' : 'kw-status-err'}>
                  {activeMaterial.status === 'ready'
                    ? 'Sẵn sàng trích dẫn'
                    : activeMaterial.status === 'permission_required'
                      ? 'Cần mở quyền truy cập'
                      : 'Chưa sẵn sàng RAG'}
                </span>
              </div>

              {activeMaterial.status === 'permission_required' && (
                <div className="kw-notice kw-notice-err" style={{ marginBottom: 14 }}>
                  <p style={{ marginBottom: 10 }}>
                    <strong>Không truy cập được tài liệu theo liên kết:</strong> {activeMaterial.errorMessage}
                  </p>
                  <button
                    type="button"
                    className="kw-btn kw-btn-primary"
                    onClick={() => retryMaterialAccess(activeMaterial.id)}
                  >
                    Thử lại truy cập sau khi mở quyền
                  </button>
                </div>
              )}

              {activeMaterial.status !== 'ready' && activeMaterial.status !== 'permission_required' && (
                <div className="kw-notice kw-notice-warn" style={{ marginBottom: 14 }}>
                  <p style={{ marginBottom: activeMaterial.status === 'processing' ? 10 : 0 }}>
                    {activeMaterial.extractionNote || 'Nguồn này chưa sẵn sàng cho AI trích xuất.'}
                  </p>
                  {activeMaterial.status === 'processing' && (
                    <button
                      type="button"
                      className="kw-btn"
                      onClick={() => retryMaterialAccess(activeMaterial.id)}
                    >
                      Hoàn tất xử lý (mô phỏng)
                    </button>
                  )}
                </div>
              )}

              {activeMaterial.extractionNote && activeMaterial.status === 'ready' && (
                <div className="kw-notice" style={{ marginBottom: 14 }}>
                  {activeMaterial.extractionNote}
                </div>
              )}

              {/* Document Fragments (no permanent highlight / bookmarking per SPEC-FR-006) */}
              {activeMaterial.fragments.length > 0 && (
                <div>
                  <div className="kw-meta" style={{ marginBottom: 10 }}>
                    Mẹo: Bôi đen bất kỳ câu nào hoặc bấm &ldquo;Chọn đoạn để hỏi AI&rdquo;. Không lưu vị trí đọc hay đánh dấu lâu dài (SPEC-FR-006).
                  </div>

                  {activeMaterial.fragments.map((frag) => {
                    const isSelected = selectedFragmentId === frag.id;
                    const isCited = citedFragmentId === frag.id;
                    return (
                      <div
                        key={frag.id}
                        className={`kw-fragment${isCited ? ' is-cited' : isSelected ? ' is-selected' : ''}`}
                        onMouseUp={() => handleCaptureBrowserSelection(frag.id)}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 8, flexWrap: 'wrap' }}>
                          <div className="kw-meta">
                            <strong>{frag.locationLabel}</strong>
                            {frag.isUnlearnedKnowledge && (
                              <>
                                <span>·</span>
                                <span className="kw-status-warn">Kiến thức chưa học (vẫn cho phép AI tham chiếu)</span>
                              </>
                            )}
                            {isCited && (
                              <>
                                <span>·</span>
                                <span className="kw-status-err">Đoạn đang được trích dẫn</span>
                              </>
                            )}
                          </div>
                          <button
                            type="button"
                            className="kw-btn"
                            style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                            onClick={() => handleSelectFullFragment(frag.id, frag.text)}
                          >
                            {isSelected ? '✓ Đang chọn đoạn này' : 'Chọn đoạn để hỏi AI'}
                          </button>
                        </div>
                        <p style={{ fontSize: '0.94rem', lineHeight: 1.72, color: 'var(--sumi-ink)' }}>
                          {frag.text}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </section>

        {/* RIGHT ZONE (42%): Multi-Agent AI Tutor */}
        <section className="kw-panel" aria-label="Khung hỏi đáp Trợ giảng AI">
          <div style={{ marginBottom: 12 }}>
            <h2 className="kw-panel-title">Trợ giảng AI / RAG (3 vai trò nối tiếp)</h2>
            <div className="kw-meta">
              1. Truy xuất toàn kho · 2. Giải thích tách nguồn/kiến thức chung · 3. Kiểm chứng
            </div>
          </div>

          {/* Selected Passage Context */}
          {selectedText ? (
            <div className="kw-notice kw-notice-warn" style={{ marginBottom: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <strong>Đoạn đang đính kèm câu hỏi:</strong>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedText('');
                    setSelectedFragmentId('');
                  }}
                  style={{ background: 'none', border: 0, color: 'var(--bengara-red)', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer' }}
                >
                  Bỏ chọn đoạn
                </button>
              </div>
              <div className="kw-meta" style={{ marginBottom: 4 }}>
                {activeMaterial?.title} {selectedFragment ? `· ${selectedFragment.locationLabel}` : ''}
              </div>
              <div style={{ fontSize: '0.84rem', fontStyle: 'italic' }}>
                &ldquo;{selectedText.slice(0, 160)}{selectedText.length > 160 ? '…' : ''}&rdquo;
              </div>
            </div>
          ) : (
            <div className="kw-meta" style={{ marginBottom: 12 }}>
              Chưa chọn đoạn cụ thể — bạn có thể đặt câu hỏi tự do hoặc chọn một đoạn ở cột bên trái.
            </div>
          )}

          {/* Question Form */}
          <form onSubmit={handleAskSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div>
              <label className="kw-label" htmlFor="ai-question-input">Câu hỏi của bạn</label>
              <textarea
                id="ai-question-input"
                className="kw-textarea"
                rows={3}
                placeholder="Ví dụ: Tại sao 好き đi với が thay vì を? Hoặc hỏi quy tắc biến âm thể Te của 行く..."
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
              />
            </div>

            {/* Quick Example Prompts */}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {[
                'Tại sao 好き đi với trợ từ が mà không dùng を?',
                'Quy tắc biến âm Thể Te của 行く (kiến thức chưa học)?',
                'So sánh mẫu câu này với văn phong N2?',
              ].map((q) => (
                <button
                  key={q}
                  type="button"
                  className="kw-btn"
                  style={{ padding: '4px 9px', fontSize: '0.76rem' }}
                  onClick={() => setQuestion(q)}
                >
                  {q}
                </button>
              ))}
            </div>

            {/* Prototype Scenario Selector to verify every Gherkin state */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <label htmlFor="ai-sim-mode" style={{ fontSize: '0.78rem', color: 'var(--sumi-faded)' }}>
                  Chế độ mô phỏng (OQ-05):
                </label>
                <select
                  id="ai-sim-mode"
                  className="kw-select"
                  style={{ width: 'auto', padding: '5px 8px', fontSize: '0.78rem' }}
                  value={simMode}
                  onChange={(e) => setSimMode(e.target.value as TutorSimulationMode)}
                >
                  <option value="auto">Tự động theo kho tài liệu</option>
                  <option value="insufficient_source">Mô phỏng thiếu nguồn (tự bổ sung kiến thức chung)</option>
                  <option value="retrieval_error">Mô phỏng lỗi truy xuất nguồn</option>
                  <option value="verifier_error">Mô phỏng lỗi bước kiểm chứng</option>
                </select>
              </div>

              <button
                type="submit"
                className="kw-btn kw-btn-primary"
                disabled={isThinking || !question.trim()}
                data-testid="ask-ai-submit-btn"
              >
                {isThinking ? 'Đang xử lý Multi-Agent...' : 'Hỏi Trợ giảng AI'}
              </button>
            </div>
          </form>

          {/* Live Stage Indicator while Running */}
          {isThinking && (
            <div className="kw-notice" style={{ marginTop: 14 }} role="status">
              <strong>Tiến trình Multi-Agent:</strong>{' '}
              {activeStageIndex === 1 && 'Đang tìm tài liệu liên quan trong toàn kho...'}
              {activeStageIndex === 2 && 'Đang soạn giải thích và tách nguồn / kiến thức chung...'}
              {activeStageIndex >= 3 && 'Đang kiểm chứng khẳng định với đoạn trích gốc...'}
            </div>
          )}

          {/* Active Conversation Result */}
          {activeConversation && !isThinking && (
            <div style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid var(--washi-border)' }} data-testid="ai-tutor-response">
              <div className="kw-meta" style={{ marginBottom: 10 }}>
                <strong>Phản hồi minh họa (AI mô phỏng)</strong>
                <span>·</span>
                <span
                  className={
                    activeConversation.verificationStatus === 'verified'
                      ? 'kw-status-ok'
                      : activeConversation.verificationStatus === 'unverified_error'
                        ? 'kw-status-err'
                        : 'kw-status-warn'
                  }
                >
                  {activeConversation.verificationStatus === 'verified'
                    ? '✓ Đã kiểm chứng với nguồn'
                    : activeConversation.verificationStatus === 'unverified_error'
                      ? '! Chưa kiểm chứng (lỗi kiểm chứng)'
                      : '⚠ Có phần kiến thức chung'}
                </span>
              </div>

              {/* 3-Agent Trace */}
              <div style={{ marginBottom: 14, padding: '10px 12px', background: 'var(--washi-deep)', borderRadius: 6 }}>
                <div style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: 6 }}>
                  Chuỗi xử lý 3 Agent:
                </div>
                {activeConversation.steps.map((step, i) => (
                  <div key={i} style={{ fontSize: '0.8rem', lineHeight: 1.5, marginBottom: 3 }}>
                    <strong className={step.status === 'error' ? 'kw-status-err' : step.status === 'warning' ? 'kw-status-warn' : 'kw-status-ok'}>
                      {step.label}:
                    </strong>{' '}
                    {step.detail}
                  </div>
                ))}
              </div>

              {/* Retrieval Error Banner + Retry */}
              {activeConversation.retrievalError && (
                <div className="kw-notice kw-notice-err" style={{ marginBottom: 12 }}>
                  <p style={{ marginBottom: 8 }}>{activeConversation.retrievalError}</p>
                  <button
                    type="button"
                    className="kw-btn"
                    onClick={() => executeTutorQuery('auto', activeConversation.question)}
                  >
                    Thử lại truy xuất nguồn
                  </button>
                </div>
              )}

              {/* Verifier Error Banner + Retry */}
              {activeConversation.verificationStatus === 'unverified_error' && (
                <div className="kw-notice kw-notice-err" style={{ marginBottom: 12 }}>
                  <p style={{ marginBottom: 8 }}>{activeConversation.verificationNote}</p>
                  <button
                    type="button"
                    className="kw-btn kw-btn-primary"
                    onClick={() => executeTutorQuery('auto', activeConversation.question)}
                  >
                    Thử lại bước kiểm chứng
                  </button>
                </div>
              )}

              {/* Source-Backed Section */}
              {activeConversation.sourceBackedAnswer && (
                <div style={{ marginBottom: 14 }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--aizome-navy)', marginBottom: 4 }}>
                    Phần dựa trên tài liệu đã nạp:
                  </div>
                  <p style={{ fontSize: '0.9rem', lineHeight: 1.65 }}>{activeConversation.sourceBackedAnswer}</p>

                  {activeConversation.citations.length > 0 && (
                    <div style={{ marginTop: 10 }}>
                      <div style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: 6 }}>
                        Nguồn trích dẫn đối chiếu ({activeConversation.citations.length}):
                      </div>
                      {activeConversation.citations.map((cit, idx) => (
                        <div
                          key={idx}
                          style={{
                            padding: '8px 10px',
                            border: '1px solid var(--washi-border)',
                            borderRadius: 6,
                            background: '#FFFFFF',
                            marginBottom: 6,
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 10,
                          }}
                        >
                          <div style={{ fontSize: '0.8rem' }}>
                            <strong>{cit.materialTitle}</strong> · {cit.locationLabel}
                            {cit.isUnlearnedSource && (
                              <span className="kw-status-warn"> · Kiến thức chưa học</span>
                            )}
                          </div>
                          <button
                            type="button"
                            className="kw-btn"
                            style={{ padding: '4px 10px', fontSize: '0.76rem' }}
                            onClick={() => handleOpenCitation(cit)}
                          >
                            Mở tới đoạn này
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* General Knowledge Section (strictly separated, zero fake citations!) */}
              {activeConversation.generalKnowledgeAnswer && (
                <div className="kw-notice kw-notice-warn" style={{ marginBottom: 10 }}>
                  <div style={{ fontWeight: 700, marginBottom: 4 }}>
                    Phần kiến thức chung bổ sung (không gắn trích dẫn tài liệu):
                  </div>
                  <p style={{ fontSize: '0.88rem', lineHeight: 1.6 }}>{activeConversation.generalKnowledgeAnswer}</p>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default function StudyRoomPage() {
  return (
    <Suspense fallback={<div className="kw-shell-wide">Đang mở không gian học...</div>}>
      <StudyRoomContent />
    </Suspense>
  );
}
