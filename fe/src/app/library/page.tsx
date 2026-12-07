'use client';

import React, { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useWorkspace } from '@/lib/workspace/WorkspaceProvider';
import type { MaterialStatus, MaterialType, Subject } from '@/lib/workspace/types';

const MATERIAL_TYPE_LABELS: Record<MaterialType, string> = {
  pdf: 'PDF',
  image: 'Ảnh (OCR)',
  audio: 'Audio (Transcript)',
  video: 'Video (Transcript)',
  web: 'Trang web',
  note: 'Ghi chú',
  notebooklm: 'NotebookLM (Link)',
  google_docs: 'Google Docs (Link)',
  google_slides: 'Google Slides (Link)',
};

const STATUS_LABELS: Record<MaterialStatus, { label: string; className: string }> = {
  ready: { label: 'Sẵn sàng cho AI', className: 'kw-status-ok' },
  processing: { label: 'Đang xử lý', className: 'kw-status-warn' },
  pending: { label: 'Chờ xử lý', className: 'kw-status-muted' },
  permission_required: { label: 'Cần mở quyền truy cập', className: 'kw-status-err' },
  source_error: { label: 'Lỗi nguồn', className: 'kw-status-err' },
  unsupported_extraction: { label: 'Chưa hỗ trợ trích xuất', className: 'kw-status-warn' },
};

const LINK_ONLY_TYPES: MaterialType[] = ['notebooklm', 'google_docs', 'google_slides', 'web'];

function LibraryContent() {
  const searchParams = useSearchParams();
  const initialSubject = (searchParams.get('subject') as 'all' | Subject) || 'all';
  const { state, addMaterial, retryMaterialAccess } = useWorkspace();

  const [subjectFilter, setSubjectFilter] = useState<'all' | Subject>(
    initialSubject === 'japanese' || initialSubject === 'ielts' ? initialSubject : 'all'
  );
  const [typeFilter, setTypeFilter] = useState<'all' | MaterialType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | MaterialStatus>('all');
  const [query, setQuery] = useState('');

  // Add material / paste link form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newType, setNewType] = useState<MaterialType>('notebooklm');
  const [newSourceRef, setNewSourceRef] = useState('');
  const [newSubject, setNewSubject] = useState<Subject>('japanese');
  const [newCurriculum, setNewCurriculum] = useState('');
  const [simulateLocked, setSimulateLocked] = useState(true);
  const [formError, setFormError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.materials.filter((m) => {
      if (subjectFilter !== 'all' && m.subject !== subjectFilter) return false;
      if (typeFilter !== 'all' && m.type !== typeFilter) return false;
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (q) {
        const hay = `${m.title} ${m.curriculumRef} ${m.sourceRef} ${MATERIAL_TYPE_LABELS[m.type]}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state.materials, subjectFilter, typeFilter, statusFilter, query]);

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!newTitle.trim()) {
      setFormError('Vui lòng nhập tiêu đề tài liệu.');
      return;
    }
    if (!newSourceRef.trim()) {
      setFormError(
        LINK_ONLY_TYPES.includes(newType)
          ? 'Vui lòng dán liên kết nguồn (URL).'
          : 'Vui lòng nhập tên tệp hoặc đường dẫn tài liệu.'
      );
      return;
    }

    const created = addMaterial({
      title: newTitle,
      type: newType,
      sourceRef: newSourceRef,
      isLinkInput: LINK_ONLY_TYPES.includes(newType),
      subject: newSubject,
      curriculumRef: newCurriculum,
      simulatePermissionBlocked: LINK_ONLY_TYPES.includes(newType) ? simulateLocked : false,
    });

    setStatusMessage(
      created.status === 'permission_required'
        ? `Đã thêm "${created.title}" với trạng thái Cần mở quyền truy cập. Bạn có thể bấm "Thử lại truy cập" ngay trên danh sách.`
        : `Đã thêm "${created.title}" vào thư viện.`
    );
    setNewTitle('');
    setNewSourceRef('');
    setNewCurriculum('');
    setShowAddForm(false);
  };

  const handleRetry = (materialId: string, title: string) => {
    retryMaterialAccess(materialId);
    setStatusMessage(`Đã kiểm tra lại quyền truy cập cho "${title}" — nguồn đã chuyển sang Sẵn sàng cho AI.`);
  };

  return (
    <div className="kw-shell">
      <header className="kw-page-head">
        <div>
          <div className="kw-kicker">
            SPEC-FR-005 · Thư viện tài liệu đa định dạng · Phân biệt rõ nguồn sẵn sàng RAG và nguồn chưa xử lý (OQ-02)
          </div>
          <h1 className="kw-title">Thư viện tài liệu</h1>
          <p className="kw-subtitle">
            Quản lý PDF, ảnh, audio, video, trang web, ghi chú và liên kết dán trực tiếp từ NotebookLM, Google Docs, Google Slides. Mở đọc tài liệu không tự đánh dấu từ vựng là đã học.
          </p>
        </div>
        <div className="kw-head-actions">
          <Link href="/study" className="kw-btn">
            Mở Không gian học &amp; AI
          </Link>
          <button
            type="button"
            className="kw-btn kw-btn-primary"
            onClick={() => {
              setShowAddForm((prev) => !prev);
              setFormError('');
            }}
          >
            {showAddForm ? 'Đóng biểu mẫu' : '+ Thêm tài liệu / Dán liên kết'}
          </button>
        </div>
      </header>

      {statusMessage && (
        <div className="kw-notice kw-notice-ok" role="status" style={{ marginBottom: 18 }}>
          {statusMessage}
        </div>
      )}

      {/* Add Material / Paste Link Form */}
      {showAddForm && (
        <section className="kw-panel" style={{ marginBottom: 22 }} aria-label="Thêm tài liệu hoặc dán liên kết">
          <h2 className="kw-panel-title">Thêm tài liệu hoặc dán liên kết nguồn</h2>
          <p className="kw-meta" style={{ marginBottom: 14 }}>
            Với NotebookLM, Google Docs và Google Slides, thao tác nhập là dán liên kết trực tiếp. Khả năng trích xuất tự động cần xác minh theo từng connector (OQ-02).
          </p>

          <form onSubmit={handleAddSubmit}>
            <div className="kw-grid-2" style={{ gap: 14, marginBottom: 12 }}>
              <div>
                <label className="kw-label" htmlFor="mat-type">Loại tài liệu</label>
                <select
                  id="mat-type"
                  className="kw-select"
                  value={newType}
                  onChange={(e) => setNewType(e.target.value as MaterialType)}
                >
                  {(Object.keys(MATERIAL_TYPE_LABELS) as MaterialType[]).map((t) => (
                    <option key={t} value={t}>
                      {MATERIAL_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="kw-label" htmlFor="mat-subject">Môn học</label>
                <select
                  id="mat-subject"
                  className="kw-select"
                  value={newSubject}
                  onChange={(e) => setNewSubject(e.target.value as Subject)}
                >
                  <option value="japanese">Tiếng Nhật (Minna no Nihongo / JLPT)</option>
                  <option value="ielts">IELTS (Tự soạn)</option>
                </select>
              </div>
              <div>
                <label className="kw-label" htmlFor="mat-title">Tiêu đề tài liệu</label>
                <input
                  id="mat-title"
                  className="kw-input"
                  placeholder="Ví dụ: NotebookLM Tổng hợp Minna Bài 11"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                />
              </div>
              <div>
                <label className="kw-label" htmlFor="mat-ref">
                  {LINK_ONLY_TYPES.includes(newType) ? 'Dán liên kết nguồn (URL)' : 'Tên tệp / nguồn tài liệu'}
                </label>
                <input
                  id="mat-ref"
                  className="kw-input"
                  placeholder={
                    LINK_ONLY_TYPES.includes(newType)
                      ? 'https://notebooklm.google.com/notebook/...'
                      : 'minna_bai11_notes.pdf'
                  }
                  value={newSourceRef}
                  onChange={(e) => setNewSourceRef(e.target.value)}
                />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
              <div style={{ flex: '1 1 240px' }}>
                <label className="kw-label" htmlFor="mat-curr">Giáo trình / Bài liên quan</label>
                <input
                  id="mat-curr"
                  className="kw-input"
                  placeholder="Ví dụ: Minna no Nihongo · Bài 11"
                  value={newCurriculum}
                  onChange={(e) => setNewCurriculum(e.target.value)}
                />
              </div>

              {LINK_ONLY_TYPES.includes(newType) && (
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.84rem', marginTop: 18, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={simulateLocked}
                    onChange={(e) => setSimulateLocked(e.target.checked)}
                  />
                  Mô phỏng link chưa mở quyền truy cập (để kiểm thử nút Thử lại)
                </label>
              )}
            </div>

            {formError && (
              <div className="kw-notice kw-notice-err" role="alert" style={{ marginTop: 12 }}>
                {formError}
              </div>
            )}

            <div style={{ marginTop: 14, display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="kw-btn" onClick={() => setShowAddForm(false)}>
                Hủy
              </button>
              <button type="submit" className="kw-btn kw-btn-primary">
                Lưu vào thư viện
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Filter & Search Bar */}
      <section className="kw-panel" style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
          <div className="kw-segment" role="group" aria-label="Lọc theo môn">
            <button type="button" aria-pressed={subjectFilter === 'all'} onClick={() => setSubjectFilter('all')}>
              Tất cả ({state.materials.length})
            </button>
            <button type="button" aria-pressed={subjectFilter === 'japanese'} onClick={() => setSubjectFilter('japanese')}>
              Tiếng Nhật ({state.materials.filter((m) => m.subject === 'japanese').length})
            </button>
            <button type="button" aria-pressed={subjectFilter === 'ielts'} onClick={() => setSubjectFilter('ielts')}>
              IELTS ({state.materials.filter((m) => m.subject === 'ielts').length})
            </button>
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', flex: '1 1 380px', justifyContent: 'flex-end' }}>
            <select
              aria-label="Lọc theo định dạng"
              className="kw-select"
              style={{ width: 'auto', minWidth: 165 }}
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'all' | MaterialType)}
            >
              <option value="all">Mọi định dạng (9 loại)</option>
              {(Object.keys(MATERIAL_TYPE_LABELS) as MaterialType[]).map((t) => (
                <option key={t} value={t}>
                  {MATERIAL_TYPE_LABELS[t]}
                </option>
              ))}
            </select>

            <select
              aria-label="Lọc theo trạng thái nguồn"
              className="kw-select"
              style={{ width: 'auto', minWidth: 180 }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | MaterialStatus)}
            >
              <option value="all">Mọi trạng thái</option>
              {(Object.keys(STATUS_LABELS) as MaterialStatus[]).map((st) => (
                <option key={st} value={st}>
                  {STATUS_LABELS[st].label}
                </option>
              ))}
            </select>

            <input
              type="search"
              aria-label="Tìm kiếm tài liệu"
              className="kw-input"
              style={{ maxWidth: 260 }}
              placeholder="Tìm tiêu đề, bài học..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>
      </section>

      {/* Materials List */}
      {filtered.length === 0 ? (
        <div className="kw-panel">
          <h2 className="kw-panel-title">
            {subjectFilter === 'ielts' ? 'Thư viện IELTS đang để trống' : 'Không tìm thấy tài liệu phù hợp'}
          </h2>
          <p className="kw-subtitle" style={{ marginBottom: 14 }}>
            {subjectFilter === 'ielts'
              ? 'Theo yêu cầu discovery, học liệu và lộ trình IELTS được để trống để bạn tự nạp sau. Bạn có thể bấm "Thêm tài liệu / Dán liên kết" để bắt đầu nạp tài liệu IELTS đầu tiên.'
              : 'Thử xóa từ khóa tìm kiếm hoặc chọn bộ lọc khác.'}
          </p>
          {subjectFilter === 'ielts' && (
            <button
              type="button"
              className="kw-btn kw-btn-primary"
              onClick={() => {
                setNewSubject('ielts');
                setShowAddForm(true);
              }}
            >
              + Thêm tài liệu IELTS đầu tiên
            </button>
          )}
        </div>
      ) : (
        <section className="kw-panel" aria-label="Danh sách tài liệu">
          <div className="kw-list">
            {filtered.map((mat) => {
              const statusMeta = STATUS_LABELS[mat.status];
              const canRetry =
                mat.status === 'permission_required' ||
                mat.status === 'source_error' ||
                mat.status === 'processing';

              return (
                <article key={mat.id} className="kw-list-row" data-material-id={mat.id}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="kw-meta" style={{ marginBottom: 4 }}>
                      <span>{mat.subject === 'japanese' ? 'Tiếng Nhật' : 'IELTS'}</span>
                      <span>·</span>
                      <span>{MATERIAL_TYPE_LABELS[mat.type]}</span>
                      <span>·</span>
                      <span>{mat.curriculumRef}</span>
                      <span>·</span>
                      <span className={statusMeta.className}>{statusMeta.label}</span>
                    </div>

                    <div style={{ fontWeight: 700, fontSize: '0.98rem', color: 'var(--sumi-ink)' }}>
                      {mat.title}
                    </div>

                    <div className="kw-meta" style={{ marginTop: 4 }}>
                      <span>Nguồn: {mat.sourceRef}</span>
                      {mat.status === 'ready' && (
                        <>
                          <span>·</span>
                          <span className="kw-num">{mat.fragments.length} đoạn trích sẵn sàng RAG</span>
                        </>
                      )}
                    </div>

                    {mat.errorMessage && (
                      <div className="kw-notice kw-notice-err" style={{ marginTop: 8 }}>
                        <strong>Cần mở quyền truy cập:</strong> {mat.errorMessage}
                      </div>
                    )}

                    {mat.extractionNote && !mat.errorMessage && (
                      <div className="kw-meta" style={{ marginTop: 6 }}>
                        Ghi chú: {mat.extractionNote}
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: 8, flexShrink: 0, alignItems: 'center' }}>
                    {canRetry && (
                      <button
                        type="button"
                        className="kw-btn kw-btn-primary"
                        onClick={() => handleRetry(mat.id, mat.title)}
                        aria-label={`Thử lại truy cập ${mat.title}`}
                      >
                        Thử lại truy cập
                      </button>
                    )}

                    {mat.status === 'ready' ? (
                      <Link
                        href={`/study?material=${mat.id}`}
                        className="kw-btn kw-btn-indigo"
                      >
                        Mở đọc &amp; Hỏi AI
                      </Link>
                    ) : (
                      <Link
                        href={`/study?material=${mat.id}`}
                        className="kw-btn"
                      >
                        Xem chi tiết nguồn
                      </Link>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

export default function LibraryPage() {
  return (
    <Suspense fallback={<div className="kw-shell">Đang tải thư viện tài liệu...</div>}>
      <LibraryContent />
    </Suspense>
  );
}
