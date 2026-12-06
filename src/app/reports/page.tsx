'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useWorkspace } from '@/lib/workspace/WorkspaceProvider';
import { generateProgressReportAndAdvice } from '@/lib/workspace/rag-agents';
import {
  calculateMergedMinutesInDateRange,
  formatDateInHCM,
  formatMinutesVi,
  formatTimeInHCM,
} from '@/lib/workspace/time-tracker';
import { getMissedStudyItems, isItemCompletedLate } from '@/lib/workspace/learned-vocab';

export default function ReportsPage() {
  const { state, saveReportAndSuggestion, isTrackingActive } = useWorkspace();

  const [period, setPeriod] = useState<'day' | 'week' | 'custom'>('week');
  const [customStart, setCustomStart] = useState<string>(state.week.startDate);
  const [customEnd, setCustomEnd] = useState<string>(state.week.endDate);
  const [generating, setGenerating] = useState(false);

  const range = useMemo(() => {
    if (period === 'day') {
      return { startDate: state.referenceToday, endDate: state.referenceToday };
    }
    if (period === 'week') {
      return { startDate: state.week.startDate, endDate: state.week.endDate };
    }
    const s = customStart <= customEnd ? customStart : customEnd;
    const e = customStart <= customEnd ? customEnd : customStart;
    return { startDate: s, endDate: e };
  }, [period, customStart, customEnd, state.referenceToday, state.week.startDate, state.week.endDate]);

  const allItems = useMemo(() => state.week.days.flatMap((d) => d.items), [state.week]);

  // Items planned in range
  const plannedInRange = useMemo(
    () => allItems.filter((i) => i.plannedDate >= range.startDate && i.plannedDate <= range.endDate),
    [allItems, range]
  );

  // Items actually completed in range (Asia/Ho_Chi_Minh actual date)
  const completedActuallyInRange = useMemo(
    () =>
      allItems.filter((i) => {
        if (i.status !== 'completed' || !i.completedAt) return false;
        const d = formatDateInHCM(i.completedAt);
        return d >= range.startDate && d <= range.endDate;
      }),
    [allItems, range]
  );

  const missedInRange = useMemo(
    () =>
      getMissedStudyItems(state.week, state.referenceToday).filter(
        (i) => i.plannedDate >= range.startDate && i.plannedDate <= range.endDate
      ),
    [state.week, state.referenceToday, range]
  );

  const validMinutes = useMemo(
    () => calculateMergedMinutesInDateRange(state.activityIntervals, range.startDate, range.endDate),
    [state.activityIntervals, range]
  );

  const plannedMinutes = useMemo(
    () => plannedInRange.reduce((s, i) => s + i.plannedMinutes, 0),
    [plannedInRange]
  );

  const reviewsInRange = useMemo(
    () =>
      state.reviewSessions.filter((r) => {
        const d = formatDateInHCM(r.completedAt);
        return d >= range.startDate && d <= range.endDate;
      }),
    [state.reviewSessions, range]
  );

  const conjugationsInRange = useMemo(
    () =>
      state.conjugationAttempts.filter((c) => {
        const d = formatDateInHCM(c.timestamp);
        return d >= range.startDate && d <= range.endDate;
      }),
    [state.conjugationAttempts, range]
  );

  const handleRequestAIEvaluation = () => {
    setGenerating(true);
    window.setTimeout(() => {
      const { report, suggestion } = generateProgressReportAndAdvice({
        period,
        startDate: range.startDate,
        endDate: range.endDate,
        referenceToday: state.referenceToday,
        week: state.week,
        goals: state.goals,
        intervals: state.activityIntervals,
        reviewSessions: state.reviewSessions,
        conjugationAttempts: state.conjugationAttempts,
      });
      saveReportAndSuggestion(report, suggestion);
      setGenerating(false);
    }, 350);
  };

  const report = state.latestReport;

  return (
    <div className="kw-shell">
      <header className="kw-page-head">
        <div>
          <div className="kw-kicker">
            SPEC-FR-010 · Báo cáo theo ngày / tuần / theo yêu cầu · Múi giờ Asia/Ho_Chi_Minh · Quy ước tuần thứ Hai (OQ-07)
          </div>
          <h1 className="kw-title">Báo cáo tiến độ học tập</h1>
          <p className="kw-subtitle">
            Tổng hợp theo ngày hoạt động thực tế và đối chiếu với ngày kế hoạch. Thời gian thực tế được hợp nhất nhiều tab và chỉ đọc (không chỉnh sửa thủ công).
          </p>
        </div>
        <div className="kw-head-actions">
          <Link href="/advisor" className="kw-btn">
            Mở Cố vấn học tập →
          </Link>
          <button
            type="button"
            className="kw-btn kw-btn-primary"
            onClick={handleRequestAIEvaluation}
            disabled={generating}
            data-testid="request-ai-report-btn"
          >
            {generating ? 'Đang tổng hợp & đánh giá...' : 'Yêu cầu AI đánh giá kỳ này'}
          </button>
        </div>
      </header>

      {/* Period Selector */}
      <section className="kw-panel" style={{ marginBottom: 22 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          <div className="kw-segment" role="group" aria-label="Chọn kỳ báo cáo">
            <button type="button" aria-pressed={period === 'day'} onClick={() => setPeriod('day')}>
              Theo ngày ({state.referenceToday})
            </button>
            <button type="button" aria-pressed={period === 'week'} onClick={() => setPeriod('week')}>
              Theo tuần ({state.week.startDate} → {state.week.endDate})
            </button>
            <button type="button" aria-pressed={period === 'custom'} onClick={() => setPeriod('custom')}>
              Theo khoảng tùy chọn
            </button>
          </div>

          {period === 'custom' && (
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <label style={{ fontSize: '0.82rem' }}>
                Từ ngày:{' '}
                <input
                  type="date"
                  className="kw-input"
                  style={{ width: 'auto', display: 'inline-block', marginLeft: 4 }}
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                />
              </label>
              <label style={{ fontSize: '0.82rem' }}>
                Đến ngày:{' '}
                <input
                  type="date"
                  className="kw-input"
                  style={{ width: 'auto', display: 'inline-block', marginLeft: 4 }}
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                />
              </label>
            </div>
          )}

          <div className="kw-meta">
            <span>Trạng thái bộ đếm: <strong>{isTrackingActive ? 'Đang ghi nhận' : 'Tạm dừng'}</strong></span>
          </div>
        </div>
      </section>

      {/* 4 Tabular Metrics */}
      <section className="kw-kpi-grid" aria-label="Số liệu thực tế trong kỳ báo cáo">
        <div className="kw-kpi">
          <div className="kw-kpi-label">Thời gian hợp lệ (hợp nhất nhiều tab)</div>
          <div className="kw-kpi-value">{formatMinutesVi(validMinutes)}</div>
          <div className="kw-kpi-foot kw-num">
            Kế hoạch kỳ này: {plannedMinutes} phút · Không sửa thủ công
          </div>
        </div>

        <div className="kw-kpi">
          <div className="kw-kpi-label">Hoàn thành thực tế trong kỳ</div>
          <div className="kw-kpi-value">{completedActuallyInRange.length} mục</div>
          <div className="kw-kpi-foot kw-num">
            Tính theo định danh duy nhất (chống đếm lặp)
          </div>
        </div>

        <div className="kw-kpi">
          <div className="kw-kpi-label">Kế hoạch quá hạn chưa hoàn thành</div>
          <div className="kw-kpi-value">{missedInRange.length} mục</div>
          <div className="kw-kpi-foot">
            Giữ nguyên ngày kế hoạch gốc để nhìn rõ độ trễ
          </div>
        </div>

        <div className="kw-kpi">
          <div className="kw-kpi-label">Hoạt động luyện tập</div>
          <div className="kw-kpi-value">
            {reviewsInRange.length} · {conjugationsInRange.length}
          </div>
          <div className="kw-kpi-foot">
            {reviewsInRange.length} phiên Dò bài · {conjugationsInRange.length} lượt chia động từ
          </div>
        </div>
      </section>

      {/* AI Evaluation Block */}
      {report && (
        <section className="kw-panel" style={{ marginBottom: 22 }} data-testid="ai-report-evaluation">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
            <div>
              <h2 className="kw-panel-title">Đánh giá của AI cho kỳ {report.startDate} → {report.endDate}</h2>
              <div className="kw-meta">
                <span>AI mô phỏng (OQ-05)</span>
                <span>·</span>
                <span>{report.certaintyLabel}</span>
              </div>
            </div>
            <Link href="/advisor" className="kw-btn kw-btn-indigo">
              Xem đề xuất điều chỉnh của Cố vấn →
            </Link>
          </div>

          <div style={{ marginBottom: 12, padding: '10px 12px', background: 'var(--washi-deep)', borderRadius: 6 }}>
            {report.steps.map((s, idx) => (
              <div key={idx} style={{ fontSize: '0.82rem', lineHeight: 1.5 }}>
                <strong className="kw-status-ok">{s.label}:</strong> {s.detail}
              </div>
            ))}
          </div>

          <p style={{ fontSize: '0.94rem', lineHeight: 1.65, marginBottom: 12 }}>{report.assessmentText}</p>

          <div className="kw-grid-2" style={{ gap: 16 }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.84rem', marginBottom: 6 }}>Dữ liệu thực tế quan sát được:</div>
              <ul style={{ paddingLeft: 18, fontSize: '0.84rem', lineHeight: 1.6, color: 'var(--sumi-charcoal)' }}>
                {report.observedSummary.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>

            <div className="kw-notice kw-notice-warn">
              <div style={{ fontWeight: 700, marginBottom: 6 }}>Dữ liệu còn thiếu &amp; giới hạn kết luận (OQ-04):</div>
              <ul style={{ paddingLeft: 18, fontSize: '0.82rem', lineHeight: 1.55 }}>
                {report.missingDataCaveats.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      {/* Breakdown Table: Planned vs Actual */}
      <section className="kw-panel">
        <h2 className="kw-panel-title" style={{ marginBottom: 12 }}>
          Đối chiếu kế hoạch và hoàn thành thực tế ({range.startDate} → {range.endDate})
        </h2>
        <div className="kw-table-wrap">
          <table className="kw-table">
            <thead>
              <tr>
                <th>Mục học</th>
                <th>Ngày kế hoạch</th>
                <th>Hoàn thành thực tế</th>
                <th>Dự kiến</th>
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {plannedInRange.length === 0 ? (
                <tr>
                  <td colSpan={5} className="kw-status-muted">
                    Không có mục kế hoạch nào trong khoảng ngày đã chọn.
                  </td>
                </tr>
              ) : (
                plannedInRange.map((item) => {
                  const actualDate = item.completedAt ? formatDateInHCM(item.completedAt) : null;
                  const late = isItemCompletedLate(item, actualDate);
                  const missed = item.status === 'pending' && item.plannedDate < state.referenceToday;
                  return (
                    <tr key={item.id}>
                      <td>
                        <Link href={`/plan/${item.id}`} style={{ fontWeight: 600, color: 'var(--sumi-ink)' }}>
                          {item.title}
                        </Link>
                      </td>
                      <td className="kw-num">{item.plannedDate}</td>
                      <td className="kw-num">{item.completedAt ? formatTimeInHCM(item.completedAt) : '—'}</td>
                      <td className="kw-num">{item.plannedMinutes}p</td>
                      <td>
                        {item.status === 'completed' ? (
                          <span className={late ? 'kw-status-warn' : 'kw-status-ok'}>
                            {late ? 'Hoàn thành muộn' : 'Đúng ngày'}
                          </span>
                        ) : missed ? (
                          <span className="kw-status-err">Bỏ lỡ (chưa hoàn thành)</span>
                        ) : (
                          <span className="kw-status-muted">Đang chờ</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
