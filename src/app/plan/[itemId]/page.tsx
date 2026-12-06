'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useWorkspace } from '@/lib/workspace/WorkspaceProvider';
import { formatDateInHCM, formatTimeInHCM } from '@/lib/workspace/time-tracker';
import { isItemCompletedLate } from '@/lib/workspace/learned-vocab';

export default function StudyItemDetailPage() {
  const params = useParams();
  const itemId = typeof params?.itemId === 'string' ? params.itemId : '';
  const { state, completeStudyItem } = useWorkspace();

  const item = useMemo(() => {
    for (const day of state.week.days) {
      const found = day.items.find((i) => i.id === itemId);
      if (found) return found;
    }
    return null;
  }, [state.week, itemId]);

  const linkedMaterials = useMemo(() => {
    if (!item) return [];
    return state.materials.filter((m) => item.materialIds.includes(m.id));
  }, [item, state.materials]);

  const linkedVocab = useMemo(() => {
    if (!item) return [];
    const idSet = new Set(item.vocabularyIds);
    return state.vocabularyCatalog.filter((v) => idSet.has(v.id));
  }, [item, state.vocabularyCatalog]);

  if (!item) {
    return (
      <div className="kw-shell">
        <div className="kw-panel">
          <h1 className="kw-title">Không tìm thấy mục học</h1>
          <p className="kw-subtitle" style={{ marginBottom: 16 }}>
            Mục học này không thuộc gói tuần đang hoạt động (có thể bạn vừa nạp gói tuần mới).
          </p>
          <Link href="/plan" className="kw-btn kw-btn-primary">
            ← Quay lại Kế hoạch tuần
          </Link>
        </div>
      </div>
    );
  }

  const isMissed = item.status === 'pending' && item.plannedDate < state.referenceToday;
  const actualDate = item.completedAt ? formatDateInHCM(item.completedAt) : null;
  const isLate = isItemCompletedLate(item, actualDate);

  return (
    <div className="kw-shell">
      <div style={{ marginBottom: 14 }}>
        <Link href="/plan" style={{ fontSize: '0.86rem', color: 'var(--sumi-faded)', textDecoration: 'none' }}>
          ← Quay lại Kế hoạch 7 ngày
        </Link>
      </div>

      <header className="kw-page-head">
        <div>
          <div className="kw-kicker kw-num">
            {item.subject === 'japanese' ? 'Tiếng Nhật · Minna no Nihongo' : 'IELTS'} · Ngày kế hoạch: {item.plannedDate} · Dự kiến: {item.plannedMinutes} phút
          </div>
          <h1 className="kw-title">{item.title}</h1>
          <p className="kw-subtitle">Mục tiêu: {item.goal}</p>
        </div>

        <div className="kw-head-actions">
          {item.status === 'completed' ? (
            <div className="kw-notice kw-notice-ok" data-testid="item-completed-banner">
              <strong>✓ {isLate ? 'Đã hoàn thành muộn' : 'Đã hoàn thành'}</strong>
              {' · '}
              <span className="kw-num">{item.completedAt ? formatTimeInHCM(item.completedAt) : ''}</span>
              {isLate && ` (giữ ngày kế hoạch gốc ${item.plannedDate})`}
            </div>
          ) : (
            <button
              type="button"
              className="kw-btn kw-btn-primary"
              onClick={() => completeStudyItem(item.id)}
              data-testid="mark-item-complete-btn"
            >
              Đánh dấu hoàn thành mục này
            </button>
          )}
        </div>
      </header>

      {isMissed && (
        <div className="kw-notice kw-notice-warn" style={{ marginBottom: 20 }}>
          Mục này có ngày kế hoạch là <strong className="kw-num">{item.plannedDate}</strong> (trước hôm nay {state.referenceToday}). Nếu bạn đánh dấu hoàn thành ngay bây giờ, ngày kế hoạch gốc vẫn giữ nguyên và báo cáo sẽ ghi nhận ngày hoàn thành thực tế là hôm nay.
        </div>
      )}

      <div className="kw-grid-60-40">
        {/* Left: Knowledge & Vocabulary */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <section className="kw-panel">
            <h2 className="kw-panel-title">Kiến thức trọng tâm</h2>
            <ul style={{ marginTop: 10, paddingLeft: 20, lineHeight: 1.7, color: 'var(--sumi-charcoal)' }}>
              {item.knowledgeSummary.map((k, idx) => (
                <li key={idx}>{k}</li>
              ))}
            </ul>
          </section>

          {linkedVocab.length > 0 && (
            <section className="kw-panel">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <div>
                  <h2 className="kw-panel-title">Từ vựng gắn với mục này ({linkedVocab.length} từ)</h2>
                  <div className="kw-meta">
                    {item.status === 'completed'
                      ? 'Toàn bộ các từ dưới đây đã được đưa vào tập từ đã học và sẵn sàng trong Dò bài.'
                      : 'Khi bạn đánh dấu hoàn thành mục này, toàn bộ các từ dưới đây sẽ tự động vào tập từ đã học cho Dò bài.'}
                  </div>
                </div>
                {item.status === 'completed' && (
                  <Link href="/dobai" className="kw-btn kw-btn-primary">
                    Mở Dò bài ngay →
                  </Link>
                )}
              </div>

              <div className="kw-table-wrap">
                <table className="kw-table">
                  <thead>
                    <tr>
                      <th>Từ Nhật</th>
                      <th>Cách đọc</th>
                      <th>Nghĩa Việt</th>
                      <th>Slot</th>
                    </tr>
                  </thead>
                  <tbody>
                    {linkedVocab.map((v) => (
                      <tr key={v.id}>
                        <td style={{ fontFamily: 'var(--font-mincho)', fontWeight: 700 }}>{v.kanji}</td>
                        <td style={{ color: 'var(--bengara-red)' }}>{v.reading}</td>
                        <td>{v.meaning}</td>
                        <td className="kw-num">Slot {v.slot}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>

        {/* Right: Linked Materials & Practices */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <section className="kw-panel">
            <h2 className="kw-panel-title">Tài liệu đính kèm ({linkedMaterials.length})</h2>
            <div className="kw-meta" style={{ marginBottom: 12 }}>
              Trạng thái nguồn tài liệu tách biệt hoàn toàn với trạng thái hoàn thành mục học.
            </div>
            {linkedMaterials.length === 0 ? (
              <div className="kw-notice">Chưa có tài liệu gắn kèm mục này.</div>
            ) : (
              <div className="kw-list">
                {linkedMaterials.map((m) => (
                  <div key={m.id} className="kw-list-row">
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{m.title}</div>
                      <div className="kw-meta" style={{ marginTop: 3 }}>
                        <span>Loại: {m.type.toUpperCase()}</span>
                        <span>·</span>
                        <span className={m.status === 'ready' ? 'kw-status-ok' : 'kw-status-warn'}>
                          {m.status === 'ready'
                            ? 'Sẵn sàng cho AI'
                            : m.status === 'permission_required'
                              ? 'Cần mở quyền truy cập'
                              : m.status === 'unsupported_extraction'
                                ? 'Chưa hỗ trợ trích xuất'
                                : 'Đang xử lý'}
                        </span>
                      </div>
                    </div>
                    <Link
                      href={m.status === 'ready' ? `/study?material=${m.id}&item=${item.id}` : '/library'}
                      className="kw-btn"
                      style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                    >
                      {m.status === 'ready' ? 'Mở & Hỏi AI' : 'Kiểm tra nguồn'}
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="kw-panel">
            <h2 className="kw-panel-title">Bài luyện liên quan</h2>
            <div className="kw-list" style={{ marginTop: 8 }}>
              {item.linkedPractices.length === 0 ? (
                <div className="kw-meta">Không có bài luyện gắn riêng.</div>
              ) : (
                item.linkedPractices.map((p, idx) => (
                  <div key={idx} className="kw-list-row">
                    <span style={{ fontWeight: 600 }}>{p.label}</span>
                    <Link href={p.href} className="kw-btn kw-btn-indigo" style={{ padding: '6px 12px', fontSize: '0.8rem' }}>
                      Luyện ngay →
                    </Link>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
