'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useWorkspace } from '@/lib/workspace/WorkspaceProvider';
import { formatDateInHCM, formatMinutesVi, formatTimeInHCM } from '@/lib/workspace/time-tracker';
import { isItemCompletedLate } from '@/lib/workspace/learned-vocab';

export default function WeeklyPlanPage() {
  const { state, completeStudyItem, weekValidMinutes } = useWorkspace();
  const [viewMode, setViewMode] = useState<'week' | 'day'>('week');
  const [selectedDate, setSelectedDate] = useState<string>(state.referenceToday);
  const [subjectFilter, setSubjectFilter] = useState<'all' | 'japanese' | 'ielts'>('all');

  const days = state.week.days;
  const activeDay = useMemo(
    () => days.find((d) => d.date === selectedDate) || days[days.length - 1],
    [days, selectedDate]
  );

  const allItems = useMemo(() => days.flatMap((d) => d.items), [days]);
  const totalPlannedMinutes = useMemo(
    () => allItems.reduce((sum, item) => sum + item.plannedMinutes, 0),
    [allItems]
  );
  const completedCount = allItems.filter((i) => i.status === 'completed').length;

  const filterItems = (items: typeof allItems) =>
    items.filter((i) => (subjectFilter === 'all' ? true : i.subject === subjectFilter));

  return (
    <div className="kw-shell-wide">
      <header className="kw-page-head">
        <div>
          <div className="kw-kicker">
            Kế hoạch 7 ngày · {state.week.label} · Gói nguồn: {state.week.sourcePackageName} (v{state.week.version})
          </div>
          <h1 className="kw-title">Kế hoạch tuần học</h1>
          <p className="kw-subtitle">
            Tổ chức theo khối lượng ngày (Thứ 2 – Chủ nhật · quy ước đề xuất OQ-07). Lịch không kéo thả; mục bỏ lỡ giữ nguyên ngày kế hoạch gốc và mục hoàn thành muộn lưu song song thời điểm hoàn thành thực tế.
          </p>
        </div>
        <div className="kw-head-actions">
          <div className="kw-segment" role="group" aria-label="Chế độ xem lịch">
            <button
              type="button"
              aria-pressed={viewMode === 'week'}
              onClick={() => setViewMode('week')}
            >
              Xem theo tuần (7 ngày)
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'day'}
              onClick={() => setViewMode('day')}
            >
              Xem theo ngày
            </button>
          </div>
          <Link href="/import" className="kw-btn kw-btn-primary">
            Nạp gói tuần học
          </Link>
        </div>
      </header>

      {/* Summary & Subject Filter Bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 16,
          flexWrap: 'wrap',
          marginBottom: 18,
        }}
      >
        <div className="kw-segment" role="group" aria-label="Lọc theo môn học">
          <button
            type="button"
            aria-pressed={subjectFilter === 'all'}
            onClick={() => setSubjectFilter('all')}
          >
            Tất cả môn ({allItems.length})
          </button>
          <button
            type="button"
            aria-pressed={subjectFilter === 'japanese'}
            onClick={() => setSubjectFilter('japanese')}
          >
            Tiếng Nhật ({allItems.filter((i) => i.subject === 'japanese').length})
          </button>
          <button
            type="button"
            aria-pressed={subjectFilter === 'ielts'}
            onClick={() => setSubjectFilter('ielts')}
          >
            IELTS ({allItems.filter((i) => i.subject === 'ielts').length})
          </button>
        </div>

        <div className="kw-meta kw-num">
          <span>Hoàn thành: <strong>{completedCount}/{allItems.length}</strong> mục</span>
          <span>·</span>
          <span>Dự kiến tuần: <strong>{totalPlannedMinutes} phút</strong></span>
          <span>·</span>
          <span>Thời gian thực tế hợp lệ: <strong>{formatMinutesVi(weekValidMinutes)}</strong></span>
        </div>
      </div>

      {subjectFilter === 'ielts' && allItems.filter((i) => i.subject === 'ielts').length === 0 && (
        <div className="kw-notice" style={{ marginBottom: 18 }}>
          <strong>Lộ trình IELTS đang để trống:</strong> Chưa có mục IELTS nào trong gói tuần hiện tại (đúng thiết kế chờ người dùng tự soạn). Bạn có thể mở{' '}
          <Link href="/ielts" style={{ color: '#163425', fontWeight: 700 }}>
            phân hệ Albion IELTS
          </Link>{' '}
          hoặc thêm mục IELTS vào gói nạp tuần ở trang{' '}
          <Link href="/import" style={{ color: 'var(--bengara-red)', fontWeight: 700 }}>
            Nạp tuần học
          </Link>
          .
        </div>
      )}

      {/* WEEK VIEW (7 Columns, strictly non-draggable) */}
      {viewMode === 'week' && (
        <section className="kw-week-grid" aria-label="Lưới kế hoạch bảy ngày">
          {days.map((day) => {
            const isToday = day.date === state.referenceToday;
            const dayItems = filterItems(day.items);
            const dayPlanned = dayItems.reduce((s, i) => s + i.plannedMinutes, 0);

            return (
              <div
                key={day.date}
                className={`kw-day-col${isToday ? ' is-today' : ''}`}
                data-date={day.date}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 6 }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: '0.92rem', whiteSpace: 'nowrap' }}>
                      {day.dayLabel}
                    </div>
                    <div className="kw-meta kw-num" style={{ gap: 4 }}>
                      <span>{day.date}</span>
                      {isToday && <span className="kw-status-warn">· Hôm nay</span>}
                    </div>
                  </div>
                  <span className="kw-meta kw-num" style={{ flexShrink: 0 }}>{dayPlanned}p</span>
                </div>

                {dayItems.length === 0 ? (
                  <div className="kw-meta" style={{ paddingTop: 12 }}>
                    Không có mục nào theo bộ lọc.
                  </div>
                ) : (
                  dayItems.map((item) => {
                    const isMissed = item.status === 'pending' && item.plannedDate < state.referenceToday;
                    const actualDate = item.completedAt ? formatDateInHCM(item.completedAt) : null;
                    const isLate = isItemCompletedLate(item, actualDate);

                    return (
                      <article key={item.id} className="kw-day-item">
                        <div className="kw-meta">
                          <span>{item.subject === 'japanese' ? 'Tiếng Nhật' : 'IELTS'}</span>
                          <span>·</span>
                          <span className="kw-num">{item.plannedMinutes}p</span>
                          {item.vocabularyIds.length > 0 && (
                            <>
                              <span>·</span>
                              <span className="kw-num">{item.vocabularyIds.length} từ</span>
                            </>
                          )}
                        </div>

                        <Link
                          href={`/plan/${item.id}`}
                          style={{
                            fontWeight: 700,
                            fontSize: '0.88rem',
                            lineHeight: 1.38,
                            color: 'var(--sumi-ink)',
                            textDecoration: 'none',
                          }}
                        >
                          {item.title}
                        </Link>

                        <div style={{ fontSize: '0.78rem' }}>
                          {item.status === 'completed' ? (
                            <span className={isLate ? 'kw-status-warn' : 'kw-status-ok'}>
                              ✓ {isLate ? `Hoàn thành muộn (${actualDate})` : 'Đã hoàn thành'}
                            </span>
                          ) : isMissed ? (
                            <span className="kw-status-err">! Chưa hoàn thành (quá ngày kế hoạch)</span>
                          ) : (
                            <span className="kw-status-muted">○ Chưa hoàn thành</span>
                          )}
                        </div>

                        <div style={{ display: 'flex', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
                          <Link
                            href={`/plan/${item.id}`}
                            className="kw-btn"
                            style={{ padding: '5px 10px', fontSize: '0.78rem' }}
                          >
                            Chi tiết
                          </Link>
                          {item.status === 'pending' && (
                            <button
                              type="button"
                              className="kw-btn kw-btn-primary"
                              style={{ padding: '5px 10px', fontSize: '0.78rem' }}
                              onClick={() => completeStudyItem(item.id)}
                              aria-label={`Đánh dấu hoàn thành ${item.title}`}
                            >
                              Hoàn thành
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            );
          })}
        </section>
      )}

      {/* DAY VIEW */}
      {viewMode === 'day' && (
        <section>
          <div className="kw-segment" style={{ marginBottom: 18 }} role="group" aria-label="Chọn ngày trong tuần">
            {days.map((d) => (
              <button
                key={d.date}
                type="button"
                aria-pressed={activeDay?.date === d.date}
                onClick={() => setSelectedDate(d.date)}
              >
                {d.dayLabel} ({d.date.slice(5)})
              </button>
            ))}
          </div>

          {activeDay && (
            <div className="kw-panel">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <div>
                  <h2 className="kw-panel-title">
                    {activeDay.dayLabel} · {activeDay.date}
                    {activeDay.date === state.referenceToday ? ' (Hôm nay)' : ''}
                  </h2>
                  <div className="kw-meta">
                    Các mục trong ngày · Không kéo thả · Đánh dấu hoàn thành mục từ vựng sẽ ghi nhận toàn bộ từ thuộc mục là đã học.
                  </div>
                </div>
              </div>

              <div className="kw-list">
                {filterItems(activeDay.items).length === 0 ? (
                  <div className="kw-notice">Không có mục học nào trong ngày này.</div>
                ) : (
                  filterItems(activeDay.items).map((item) => {
                    const isMissed = item.status === 'pending' && item.plannedDate < state.referenceToday;
                    const actualDate = item.completedAt ? formatDateInHCM(item.completedAt) : null;
                    const isLate = isItemCompletedLate(item, actualDate);

                    return (
                      <div key={item.id} className="kw-list-row">
                        <div style={{ flex: 1 }}>
                          <div className="kw-meta" style={{ marginBottom: 4 }}>
                            <span>{item.subject === 'japanese' ? 'Tiếng Nhật' : 'IELTS'}</span>
                            <span>·</span>
                            <span className="kw-num">Dự kiến: {item.plannedMinutes} phút</span>
                            <span>·</span>
                            <span>Ngày kế hoạch gốc: {item.plannedDate}</span>
                            {item.completedAt && (
                              <>
                                <span>·</span>
                                <span>Hoàn thành thực tế: {formatTimeInHCM(item.completedAt)}</span>
                              </>
                            )}
                          </div>
                          <Link
                            href={`/plan/${item.id}`}
                            style={{ fontWeight: 700, fontSize: '1.02rem', color: 'var(--sumi-ink)', textDecoration: 'none' }}
                          >
                            {item.title}
                          </Link>
                          <p style={{ marginTop: 4, fontSize: '0.88rem', color: 'var(--sumi-charcoal)' }}>
                            Mục tiêu: {item.goal}
                          </p>
                          <div style={{ marginTop: 6, fontSize: '0.82rem' }}>
                            {item.status === 'completed' ? (
                              <span className={isLate ? 'kw-status-warn' : 'kw-status-ok'}>
                                ✓ {isLate ? 'Hoàn thành muộn (giữ nguyên ngày kế hoạch gốc)' : 'Đã hoàn thành đúng ngày'}
                              </span>
                            ) : isMissed ? (
                              <span className="kw-status-err">! Bỏ lỡ · Chưa hoàn thành (giữ tại ngày {item.plannedDate})</span>
                            ) : (
                              <span className="kw-status-muted">○ Chưa hoàn thành</span>
                            )}
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                          <Link href={`/plan/${item.id}`} className="kw-btn">
                            Mở chi tiết
                          </Link>
                          {item.status === 'pending' && (
                            <button
                              type="button"
                              className="kw-btn kw-btn-primary"
                              onClick={() => completeStudyItem(item.id)}
                            >
                              Đánh dấu hoàn thành
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </section>
      )}

      <div className="kw-notice" style={{ marginTop: 22 }}>
        <strong>Lưu ý OQ-03:</strong> Quy tắc bỏ đánh dấu hoàn thành (đảo ngược trạng thái đã học) đang là điểm mở trước khi triển khai dữ liệu thực. Vì vậy trong prototype, thao tác đánh dấu hoàn thành chỉ ghi nhận một lần (idempotent) và chưa cung cấp nút hủy hoàn thành để tránh làm sai lệch tập từ đã học.
      </div>
    </div>
  );
}
