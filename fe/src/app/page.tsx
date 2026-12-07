'use client';

import React, { useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { legacyIeltsHashToPath } from '@/lib/system-routes';
import { useWorkspace } from '@/lib/workspace/WorkspaceProvider';
import { getMissedStudyItems, isItemCompletedLate } from '@/lib/workspace/learned-vocab';
import { formatDateInHCM, formatMinutesVi, formatTimeInHCM } from '@/lib/workspace/time-tracker';

export default function KiokudoDashboardPage() {
  const router = useRouter();
  const {
    state,
    isTrackingActive,
    trackingPauseReason,
    todayValidMinutes,
    weekValidMinutes,
    learnedVocabulary,
    resetPrototypeData,
  } = useWorkspace();

  // Preserve legacy hash routing compatibility (verified by tests/visual-fidelity.test.ts)
  useEffect(() => {
    const handleHash = () => {
      const canonicalIeltsRoute = legacyIeltsHashToPath(window.location.hash);
      if (canonicalIeltsRoute) {
        window.location.replace(canonicalIeltsRoute);
        return;
      }
      const raw = window.location.hash.replace(/^#\/?/, '');
      const [n] = raw.split('/');
      if (['karuta','cards','shodo','kura'].includes(n)) {
        window.history.replaceState(null, '', '/');
        return;
      }
      if (n === 'dobai') {
        router.replace('/dobai');
      } else if (n === 'dojo') {
        router.replace('/conjugation');
      } else if (n === 'portal') {
        router.replace('/culture');
      }
    };
    handleHash();
    window.addEventListener('hashchange', handleHash);
    return () => window.removeEventListener('hashchange', handleHash);
  }, [router]);

  const allItems = useMemo(() => state.week.days.flatMap((d) => d.items), [state.week]);
  const completedItems = useMemo(() => allItems.filter((i) => i.status === 'completed'), [allItems]);
  const missedItems = useMemo(
    () => getMissedStudyItems(state.week, state.referenceToday),
    [state.week, state.referenceToday]
  );

  // Next study item: prioritize pending items today, then missed items, then upcoming pending items
  const nextStudyItem = useMemo(() => {
    const todayPending = allItems.find((i) => i.plannedDate === state.referenceToday && i.status === 'pending');
    if (todayPending) return todayPending;
    if (missedItems.length > 0) return missedItems[0];
    return allItems.find((i) => i.status === 'pending') || null;
  }, [allItems, missedItems, state.referenceToday]);

  const recentHistory = useMemo(() => {
    return [...completedItems]
      .sort((a, b) => (b.completedAt || '').localeCompare(a.completedAt || ''))
      .slice(0, 5);
  }, [completedItems]);

  const weekPlannedMinutes = useMemo(
    () => allItems.reduce((sum, i) => sum + i.plannedMinutes, 0),
    [allItems]
  );

  const jpGoal = state.goals.find((g) => g.subject === 'japanese');
  const ieltsGoal = state.goals.find((g) => g.subject === 'ielts');
  const completionPct = allItems.length > 0 ? Math.round((completedItems.length / allItems.length) * 100) : 0;

  return (
    <div className="kw-shell">
      {/* Page Header */}
      <header className="kw-page-head">
        <div>
          <div className="kw-kicker">
            記憶道 · Tổng quan học tập cá nhân · Múi giờ Asia/Ho_Chi_Minh · Dữ liệu minh họa
          </div>
          <h1 className="kw-title">Bảng điều khiển Kiokudo</h1>
          <p className="kw-subtitle">
            Theo dõi buổi học tiếp theo, tiến độ tuần 7 ngày, kiến thức đã học và thời gian sử dụng web tự động ghi nhận cho mục tiêu N5 → N2 và IELTS 4.0 → 7.5.
          </p>
        </div>
        <div className="kw-head-actions">
          <Link href="/import" className="kw-btn">
            Nạp tuần học
          </Link>
          <Link href="/advisor" className="kw-btn">
            Cố vấn học tập
          </Link>
          <Link href="/plan" className="kw-btn kw-btn-primary">
            Mở kế hoạch 7 ngày
          </Link>
        </div>
      </header>

      {/* 1. FOCAL ANCHOR: Next Study Item */}
      <section className="kw-panel-dark" style={{ marginBottom: 24 }} aria-label="Buổi học tiếp theo">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 24, flexWrap: 'wrap' }}>
          <div style={{ flex: '1 1 520px' }}>
            <div className="kw-meta" style={{ marginBottom: 8 }}>
              <span>Buổi / mục học tiếp theo</span>
              <span>·</span>
              <span>{state.week.label}</span>
              {nextStudyItem && (
                <>
                  <span>·</span>
                  <span className="kw-num">Ngày kế hoạch: {nextStudyItem.plannedDate}</span>
                </>
              )}
            </div>

            {nextStudyItem ? (
              <>
                <h2
                  style={{
                    fontFamily: "'Cormorant Garamond', Georgia, serif",
                    fontSize: 'clamp(1.5rem, 2.2vw, 1.9rem)',
                    fontWeight: 700,
                    color: '#FAF8F2',
                    marginBottom: 8,
                    lineHeight: 1.2,
                  }}
                >
                  {nextStudyItem.title}
                </h2>
                <p style={{ color: '#DDD5C4', fontSize: '0.92rem', lineHeight: 1.55, marginBottom: 14, maxWidth: '68ch' }}>
                  Mục tiêu: {nextStudyItem.goal}
                </p>
                <div className="kw-meta">
                  <span>Môn: {nextStudyItem.subject === 'japanese' ? 'Tiếng Nhật (Minna no Nihongo)' : 'IELTS'}</span>
                  <span>·</span>
                  <span className="kw-num">Dự kiến: {nextStudyItem.plannedMinutes} phút</span>
                  <span>·</span>
                  <span className="kw-num">{nextStudyItem.vocabularyIds.length} từ vựng gắn mục</span>
                  <span>·</span>
                  <span className="kw-num">{nextStudyItem.materialIds.length} tài liệu đính kèm</span>
                </div>
              </>
            ) : (
              <>
                <h2 style={{ fontFamily: "'Cormorant Garamond', Georgia, serif", fontSize: '1.6rem', color: '#FAF8F2', marginBottom: 6 }}>
                  Đã hoàn thành toàn bộ mục trong tuần này
                </h2>
                <p style={{ color: '#DDD5C4', fontSize: '0.9rem' }}>
                  Bạn có thể ôn lại tập từ đã học trong Dò bài hoặc nạp gói dữ liệu cho tuần học tiếp theo.
                </p>
              </>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 210 }}>
            {nextStudyItem ? (
              <>
                <Link href={`/plan/${nextStudyItem.id}`} className="kw-btn kw-btn-primary">
                  Mở chi tiết &amp; đánh dấu hoàn thành
                </Link>
                {nextStudyItem.materialIds[0] && (
                  <Link
                    href={`/study?material=${nextStudyItem.materialIds[0]}&item=${nextStudyItem.id}`}
                    className="kw-btn kw-btn-subtle"
                  >
                    Đọc tài liệu &amp; hỏi AI
                  </Link>
                )}
              </>
            ) : (
              <Link href="/import" className="kw-btn kw-btn-primary">
                Nạp gói tuần mới
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* 2-4. KPI STRIP: Weekly Progress, Review Needed, Valid Tracked Time, Missed Items */}
      <section className="kw-kpi-grid" aria-label="Chỉ số học tập tuần hiện tại">
        <div className="kw-kpi">
          <div className="kw-kpi-label">Hoàn thành trong tuần</div>
          <div className="kw-kpi-value" data-testid="kpi-completed-week">
            {completedItems.length}/{allItems.length} mục
          </div>
          <div className="kw-progress-track">
            <div className="kw-progress-fill kw-progress-fill-green" style={{ width: `${completionPct}%` }} />
          </div>
          <div className="kw-kpi-foot">
            {missedItems.length > 0 ? (
              <span className="kw-status-warn">Còn {missedItems.length} mục quá ngày kế hoạch</span>
            ) : (
              <span className="kw-status-ok">Không có mục quá hạn</span>
            )}
          </div>
        </div>

        <div className="kw-kpi">
          <div className="kw-kpi-label">Kiến thức cần ôn (Dò bài)</div>
          <div className="kw-kpi-value" data-testid="kpi-learned-vocab">
            {learnedVocabulary.length} từ
          </div>
          <div className="kw-kpi-foot">
            {learnedVocabulary.length > 0 ? (
              <>
                Sẵn sàng ôn trong Dò bài ·{' '}
                <Link href="/dobai" style={{ color: 'var(--bengara-red)', fontWeight: 700 }}>
                  Mở Dò bài
                </Link>
              </>
            ) : (
              <>
                Chưa có từ đã học ·{' '}
                <Link href="/plan/item-w49-sun-1" style={{ color: 'var(--bengara-red)', fontWeight: 700 }}>
                  Hoàn thành mục từ vựng
                </Link>
              </>
            )}
          </div>
        </div>

        <div className="kw-kpi">
          <div className="kw-kpi-label">Tổng thời gian học hợp lệ</div>
          <div className="kw-kpi-value" data-testid="kpi-valid-minutes">
            {formatMinutesVi(weekValidMinutes)}
          </div>
          <div className="kw-kpi-foot">
            Hôm nay: <strong className="kw-num">{todayValidMinutes} phút</strong> · Kế hoạch tuần:{' '}
            <span className="kw-num">{weekPlannedMinutes}p</span>
            <br />
            <span className={isTrackingActive ? 'kw-status-ok' : 'kw-status-muted'}>
              {isTrackingActive ? 'Đang tự động ghi nhận (không sửa thủ công)' : trackingPauseReason || 'Tạm dừng'}
            </span>
          </div>
        </div>

        <div className="kw-kpi">
          <div className="kw-kpi-label">Hoạt động luyện tập &amp; tài liệu</div>
          <div className="kw-kpi-value">
            {state.materials.filter((m) => m.status === 'ready').length}/{state.materials.length} nguồn
          </div>
          <div className="kw-kpi-foot">
            {state.reviewSessions.length} phiên Dò bài · {state.conjugationAttempts.length} lượt chia động từ ·{' '}
            <Link href="/library" style={{ color: 'var(--aizome-navy)', fontWeight: 700 }}>
              Thư viện
            </Link>
          </div>
        </div>
      </section>

      {/* 5 & 4. TWO-COLUMN MAIN: Curriculum & Goals + Recent Learning History */}
      <div className="kw-grid-60-40">
        {/* 5. Curriculum & Goal Progress */}
        <section className="kw-panel" aria-label="Tiến bộ theo giáo trình và mục tiêu">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <div>
              <h2 className="kw-panel-title">Tiến bộ theo giáo trình &amp; mục tiêu</h2>
              <div className="kw-meta">Mốc quy đổi từ ngày discovery 06/12/2026 (chưa phải lịch thi đã đăng ký)</div>
            </div>
            <Link href="/reports" className="kw-btn">
              Xem báo cáo
            </Link>
          </div>

          <div className="kw-list">
            {jpGoal && (
              <div className="kw-list-row" style={{ flexDirection: 'column', gap: 8 }}>
                <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
                  <strong>{jpGoal.title}</strong>
                  <span className="kw-meta kw-num">
                    {jpGoal.startLevel} → {jpGoal.targetLevel} · Đích dự kiến 06/12/2028
                  </span>
                </div>
                <div className="kw-meta">
                  <span>Giáo trình: {jpGoal.curriculumName}</span>
                  <span>·</span>
                  <span className="kw-num">Hoàn thành tuần: {completionPct}%</span>
                  <span>·</span>
                  <span className="kw-num">{learnedVocabulary.length} từ đã vào kho ôn</span>
                </div>
                <div className="kw-progress-track">
                  <div className="kw-progress-fill" style={{ width: `${Math.max(8, completionPct)}%` }} />
                </div>
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 4, fontSize: '0.84rem' }}>
                  <Link href="/grammar" style={{ color: 'var(--aizome-navy)', fontWeight: 600 }}>
                    Ngữ pháp Minna / JPD133 →
                  </Link>
                  <Link href="/curriculum/jpd133" style={{ color: 'var(--aizome-navy)', fontWeight: 600 }}>
                    Danh mục Slot JPD133 →
                  </Link>
                  <Link href="/conjugation" style={{ color: 'var(--bengara-red)', fontWeight: 600 }}>
                    Chia động từ + AI →
                  </Link>
                </div>
              </div>
            )}

            {ieltsGoal && (
              <div className="kw-list-row" style={{ flexDirection: 'column', gap: 8 }}>
                <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
                  <strong>{ieltsGoal.title}</strong>
                  <span className="kw-meta kw-num">
                    {ieltsGoal.startLevel} → {ieltsGoal.targetLevel} · Đích dự kiến 06/12/2027
                  </span>
                </div>
                <div className="kw-notice">
                  <strong>Trạng thái trống theo thiết kế:</strong> Lộ trình và tài liệu IELTS hiện để trống để bạn tự biên soạn. Hệ thống không dựng dữ liệu lộ trình giả.
                </div>
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: '0.84rem' }}>
                  <Link href="/ielts" style={{ color: '#163425', fontWeight: 700 }}>
                    Mở phân hệ Albion IELTS →
                  </Link>
                  <Link href="/library?subject=ielts" style={{ color: 'var(--sumi-charcoal)', fontWeight: 600 }}>
                    Thêm tài liệu IELTS vào Thư viện →
                  </Link>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 4. Recent Learning History */}
        <section className="kw-panel" aria-label="Lịch sử học gần đây">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <div>
              <h2 className="kw-panel-title">Lịch sử học gần đây</h2>
              <div className="kw-meta">Tách bạch ngày kế hoạch và thời điểm hoàn thành thực tế</div>
            </div>
            <Link href="/plan" className="kw-btn">
              Xem tất cả
            </Link>
          </div>

          {recentHistory.length === 0 ? (
            <div className="kw-notice">
              Chưa có mục học nào hoàn thành. Hãy mở Kế hoạch tuần và đánh dấu hoàn thành mục hôm nay.
            </div>
          ) : (
            <div className="kw-list">
              {recentHistory.map((item) => {
                const actualDate = item.completedAt ? formatDateInHCM(item.completedAt) : null;
                const late = isItemCompletedLate(item, actualDate);
                return (
                  <div className="kw-list-row" key={item.id}>
                    <div style={{ minWidth: 0 }}>
                      <Link
                        href={`/plan/${item.id}`}
                        style={{
                          fontWeight: 600,
                          color: 'var(--sumi-ink)',
                          textDecoration: 'none',
                          display: 'block',
                          marginBottom: 4,
                        }}
                      >
                        {item.title}
                      </Link>
                      <div className="kw-meta kw-num">
                        <span>Kế hoạch: {item.plannedDate}</span>
                        <span>·</span>
                        <span>Thực tế: {item.completedAt ? formatTimeInHCM(item.completedAt) : '—'}</span>
                      </div>
                    </div>
                    <span className={late ? 'kw-status-warn' : 'kw-status-ok'} style={{ fontSize: '0.78rem', whiteSpace: 'nowrap' }}>
                      {late ? 'Hoàn thành muộn' : 'Đúng ngày'}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {missedItems.length > 0 && (
            <div className="kw-notice kw-notice-warn" style={{ marginTop: 14 }}>
              <strong>Mục bỏ lỡ giữ nguyên ngày gốc ({missedItems.length}):</strong>{' '}
              {missedItems.map((m) => `${m.title} (${m.plannedDate})`).join('; ')}.
            </div>
          )}
        </section>
      </div>

      {/* Prototype Note & Reset */}
      <footer className="kw-proto-note">
        <span>
          Prototype tương tác (dữ liệu cục bộ &amp; AI mô phỏng theo Phần 9 Blueprint · sẵn sàng nối Backend Fastify). Các điểm mở OQ-01 đến OQ-07 được ghi chú rõ tại từng màn hình.
        </span>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <Link href="/culture" style={{ color: 'var(--sumi-charcoal)', textDecoration: 'underline' }}>
            Cổng Văn Hóa
          </Link>
          <button
            type="button"
            onClick={resetPrototypeData}
            style={{
              background: 'none',
              border: 0,
              color: 'var(--bengara-red)',
              fontSize: '0.78rem',
              fontWeight: 600,
              cursor: 'pointer',
              textDecoration: 'underline',
            }}
          >
            Khôi phục dữ liệu mẫu ban đầu
          </button>
        </div>
      </footer>
    </div>
  );
}
