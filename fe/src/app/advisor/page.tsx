'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useWorkspace } from '@/lib/workspace/WorkspaceProvider';
import { generateProgressReportAndAdvice } from '@/lib/workspace/rag-agents';
import { formatMinutesVi } from '@/lib/workspace/time-tracker';

const ACTION_TYPE_LABELS = {
  increase: 'Tăng khối lượng',
  reduce: 'Giảm tải hợp lý',
  prioritize: 'Ưu tiên luyện tập',
  prepare_content: 'Bổ sung học liệu',
} as const;

export default function AdvisorPage() {
  const { state, saveReportAndSuggestion, weekValidMinutes, learnedVocabulary } = useWorkspace();
  const [running, setRunning] = useState(false);

  const handleRunAdvisor = () => {
    setRunning(true);
    window.setTimeout(() => {
      const { report, suggestion } = generateProgressReportAndAdvice({
        period: 'week',
        startDate: state.week.startDate,
        endDate: state.week.endDate,
        referenceToday: state.referenceToday,
        week: state.week,
        goals: state.goals,
        intervals: state.activityIntervals,
        reviewSessions: state.reviewSessions,
        conjugationAttempts: state.conjugationAttempts,
      });
      saveReportAndSuggestion(report, suggestion);
      setRunning(false);
    }, 350);
  };

  const suggestion = state.latestSuggestion;
  const report = state.latestReport;

  return (
    <div className="kw-shell">
      <header className="kw-page-head">
        <div>
          <div className="kw-kicker">
            SPEC-FR-011 &amp; SPEC-FR-012 · Cố vấn học tập (Advisory-only · Không tự thay đổi lịch học)
          </div>
          <h1 className="kw-title">Cố vấn học tập AI</h1>
          <p className="kw-subtitle">
            Tổng hợp tiến độ hiện tại, khối lượng còn lại và khoảng thời gian tới mục tiêu N2 (2 năm) &amp; IELTS 7.5 (1 năm) để đề xuất lượng học vừa sức. Mọi đề xuất chỉ mang tính tham khảo — gói tuần gốc do bạn soạn luôn được giữ nguyên.
          </p>
        </div>
        <div className="kw-head-actions">
          <Link href="/reports" className="kw-btn">
            ← Báo cáo tiến độ
          </Link>
          <button
            type="button"
            className="kw-btn kw-btn-primary"
            onClick={handleRunAdvisor}
            disabled={running}
            data-testid="run-advisor-btn"
          >
            {running ? 'Cố vấn đang phân tích...' : suggestion ? 'Cập nhật phân tích Cố vấn' : 'Phân tích tiến độ & tạo đề xuất'}
          </button>
        </div>
      </header>

      {/* Current Horizon Context */}
      <section className="kw-grid-2" style={{ marginBottom: 22 }}>
        {state.goals.map((goal) => (
          <div key={goal.id} className="kw-panel">
            <div className="kw-meta" style={{ marginBottom: 4 }}>
              <span>{goal.subject === 'japanese' ? 'Tiếng Nhật' : 'IELTS'}</span>
              <span>·</span>
              <span className="kw-num">{goal.horizonLabel}</span>
            </div>
            <h2 className="kw-panel-title">{goal.title}</h2>
            <p style={{ fontSize: '0.86rem', color: 'var(--sumi-charcoal)', marginTop: 6, lineHeight: 1.55 }}>
              Xuất phát: <strong>{goal.startLevel}</strong> → Đích: <strong>{goal.targetLevel}</strong> (ngày đích quy đổi:{' '}
              <span className="kw-num">{goal.targetDate}</span>).
            </p>
            <p className="kw-meta" style={{ marginTop: 6 }}>{goal.note}</p>
          </div>
        ))}
      </section>

      {/* Advisory Output */}
      {!suggestion ? (
        <section className="kw-panel">
          <h2 className="kw-panel-title">Chưa có đề xuất nào cho kỳ hiện tại</h2>
          <p className="kw-subtitle" style={{ marginBottom: 16 }}>
            Hiện ghi nhận <strong className="kw-num">{formatMinutesVi(weekValidMinutes)}</strong> thời gian hợp lệ trong tuần và{' '}
            <strong className="kw-num">{learnedVocabulary.length}</strong> từ đã học. Bấm nút bên dưới để Cố vấn tổng hợp dữ liệu và đưa ra đề xuất điều chỉnh tham khảo.
          </p>
          <button type="button" className="kw-btn kw-btn-primary" onClick={handleRunAdvisor}>
            Chạy phân tích Cố vấn ngay
          </button>
        </section>
      ) : (
        <section className="kw-panel" data-testid="advisor-suggestion-panel">
          <div className="kw-notice kw-notice-ok" style={{ marginBottom: 16 }}>
            <strong>Nguyên tắc bất biến (SPEC-FR-011):</strong> {suggestion.advisoryNotice}
          </div>

          <h2 className="kw-panel-title">{suggestion.headline}</h2>
          <div className="kw-meta" style={{ marginBottom: 14 }}>
            <span>Căn cứ báo cáo: {suggestion.reportId}</span>
            {report && (
              <>
                <span>·</span>
                <span className="kw-num">Kỳ dữ liệu: {report.startDate} → {report.endDate}</span>
                <span>·</span>
                <span>Thời gian hợp lệ: {formatMinutesVi(report.validMinutes)}</span>
              </>
            )}
          </div>

          {/* Agent steps */}
          <div style={{ marginBottom: 16, padding: '10px 12px', background: 'var(--washi-deep)', borderRadius: 6 }}>
            {suggestion.steps.map((s, idx) => (
              <div key={idx} style={{ fontSize: '0.82rem', lineHeight: 1.5 }}>
                <strong className="kw-status-ok">{s.label}:</strong> {s.detail}
              </div>
            ))}
          </div>

          {/* Recommendations list — strictly NO "Apply to schedule" button! */}
          <div className="kw-list">
            {suggestion.recommendations.map((rec) => (
              <article key={rec.id} className="kw-list-row" style={{ flexDirection: 'column', gap: 6 }}>
                <div className="kw-meta">
                  <span>{rec.subject === 'japanese' ? 'Tiếng Nhật' : 'IELTS'}</span>
                  <span>·</span>
                  <span className="kw-status-warn">{ACTION_TYPE_LABELS[rec.actionType]}</span>
                </div>
                <div style={{ fontWeight: 700, fontSize: '0.98rem' }}>{rec.title}</div>
                <p style={{ fontSize: '0.88rem', color: 'var(--sumi-charcoal)', lineHeight: 1.55 }}>
                  {rec.rationale}
                </p>
                <div className="kw-meta">{rec.evidenceBasis}</div>
              </article>
            ))}
          </div>

          {report && (
            <div className="kw-notice kw-notice-warn" style={{ marginTop: 18 }}>
              <strong>Phạm vi &amp; dữ liệu còn thiếu (OQ-04):</strong> {report.missingDataCaveats.join(' ')}
            </div>
          )}

          <div style={{ marginTop: 16, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Link href="/plan" className="kw-btn">
              Kiểm tra lại Kế hoạch tuần (vẫn giữ nguyên)
            </Link>
            <Link href="/import" className="kw-btn">
              Chuẩn bị gói tuần tiếp theo
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}
