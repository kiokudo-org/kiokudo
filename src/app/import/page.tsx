'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useWorkspace } from '@/lib/workspace/WorkspaceProvider';
import { SAMPLE_IMPORT_PACKAGES } from '@/lib/workspace/seed-data';
import { validateAndPreviewWeekImport } from '@/lib/workspace/week-importer';
import type { WeekImportPayload } from '@/lib/workspace/types';

export default function WeekImporterPage() {
  const router = useRouter();
  const { state, importNormalizedWeek } = useWorkspace();

  const [selectedPreset, setSelectedPreset] = useState<'valid_next_week' | 'with_errors' | 'reimport_same_week'>('valid_next_week');
  const [rawJson, setRawJson] = useState<string>(() =>
    JSON.stringify(SAMPLE_IMPORT_PACKAGES.valid_next_week.payload, null, 2)
  );
  const [importNotice, setImportNotice] = useState<string>('');

  const handleLoadPreset = (key: 'valid_next_week' | 'with_errors' | 'reimport_same_week') => {
    setSelectedPreset(key);
    setRawJson(JSON.stringify(SAMPLE_IMPORT_PACKAGES[key].payload, null, 2));
    setImportNotice('');
  };

  const { parseError, preview } = useMemo(() => {
    try {
      const parsed = JSON.parse(rawJson) as WeekImportPayload;
      return {
        parseError: null,
        preview: validateAndPreviewWeekImport(parsed, state.week),
      };
    } catch (err) {
      return {
        parseError: err instanceof Error ? err.message : 'JSON không hợp lệ',
        preview: null,
      };
    }
  }, [rawJson, state.week]);

  const handleCommitImport = () => {
    if (!preview?.isValid || !preview.normalizedWeek) return;
    importNormalizedWeek(preview.normalizedWeek);
    setImportNotice(
      `Đã nạp "${preview.normalizedWeek.label}" (${preview.totalItems} mục, ${preview.totalPlannedMinutes} phút dự kiến). Lịch sử đã hoàn thành được bảo toàn.`
    );
  };

  return (
    <div className="kw-shell">
      <header className="kw-page-head">
        <div>
          <div className="kw-kicker">
            SPEC-FR-001 · Bộ nạp gói tuần 7 ngày · Định dạng trao đổi thực tế còn mở (OQ-01)
          </div>
          <h1 className="kw-title">Nạp tuần học mới</h1>
          <p className="kw-subtitle">
            Chọn hoặc chỉnh sửa gói dữ liệu 7 ngày đã lọc trước từ agent bên ngoài, kiểm tra lỗi từng ngày/mục/trường và xem trước lịch sử sẽ được bảo toàn trước khi nạp vào Kế hoạch tuần.
          </p>
        </div>
        <div className="kw-head-actions">
          <Link href="/plan" className="kw-btn">
            ← Xem Kế hoạch hiện tại
          </Link>
        </div>
      </header>

      {/* Preset Selector */}
      <section className="kw-panel" style={{ marginBottom: 20 }}>
        <div className="kw-panel-title" style={{ marginBottom: 10 }}>
          Chọn gói dữ liệu mẫu để kiểm thử luồng nạp
        </div>
        <div className="kw-segment" role="group" aria-label="Gói tuần mẫu">
          {(['valid_next_week', 'with_errors', 'reimport_same_week'] as const).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={selectedPreset === key}
              onClick={() => handleLoadPreset(key)}
            >
              {SAMPLE_IMPORT_PACKAGES[key].label}
            </button>
          ))}
        </div>
        <p className="kw-meta" style={{ marginTop: 10 }}>
          {SAMPLE_IMPORT_PACKAGES[selectedPreset].description}
        </p>
      </section>

      {importNotice && (
        <div className="kw-notice kw-notice-ok" role="status" style={{ marginBottom: 20, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <span>{importNotice}</span>
          <button
            type="button"
            className="kw-btn kw-btn-primary"
            onClick={() => router.push('/plan')}
          >
            Mở Kế hoạch tuần vừa nạp →
          </button>
        </div>
      )}

      <div className="kw-grid-60-40">
        {/* Left: Preview & Validation Results */}
        <section style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="kw-panel">
            <h2 className="kw-panel-title">Kết quả kiểm tra &amp; Xem trước cấu trúc 7 ngày</h2>

            {parseError && (
              <div className="kw-notice kw-notice-err" role="alert" style={{ marginTop: 12 }}>
                <strong>Lỗi cú pháp JSON:</strong> {parseError}
              </div>
            )}

            {preview && (
              <>
                <div className="kw-meta kw-num" style={{ marginTop: 8, marginBottom: 14 }}>
                  <span>Trạng thái:{' '}
                    <strong className={preview.isValid ? 'kw-status-ok' : 'kw-status-err'}>
                      {preview.isValid ? 'Hợp lệ · Sẵn sàng nạp' : `Phát hiện ${preview.errors.length} lỗi cần sửa`}
                    </strong>
                  </span>
                  <span>·</span>
                  <span>{preview.totalItems} mục</span>
                  <span>·</span>
                  <span>{preview.totalPlannedMinutes} phút dự kiến</span>
                  <span>·</span>
                  <span>Nhật: {preview.japaneseItems} / IELTS: {preview.ieltsItems}</span>
                </div>

                {/* Deduplication & OQ-01 History Preservation Alert */}
                {preview.duplicateItemIds.length > 0 && (
                  <div className="kw-notice kw-notice-warn" style={{ marginBottom: 14 }}>
                    <strong>Phát hiện nạp lại cùng tuần (chống nhân đôi lịch sử):</strong> Có{' '}
                    <span className="kw-num">{preview.duplicateItemIds.length}</span> mục trùng định danh với tuần hiện tại, trong đó{' '}
                    <span className="kw-num">{preview.preservedCompletedIds.length}</span> mục đã hoàn thành sẽ được <strong>giữ nguyên trạng thái hoàn thành &amp; lịch sử</strong>.
                    {preview.changedCompletedIds.length > 0 && (
                      <>
                        {' '}Lưu ý (OQ-01): {preview.changedCompletedIds.length} mục đã hoàn thành có thay đổi tiêu đề/nội dung ({preview.changedCompletedIds.join(', ')}) — hệ thống giữ nguyên lịch sử thay vì tự xóa.
                      </>
                    )}
                  </div>
                )}

                {/* Field-level Error Table */}
                {preview.errors.length > 0 && (
                  <div className="kw-table-wrap" style={{ marginBottom: 16 }}>
                    <table className="kw-table" aria-label="Danh sách lỗi gói dữ liệu">
                      <thead>
                        <tr>
                          <th>Ngày</th>
                          <th>Mục</th>
                          <th>Trường lỗi</th>
                          <th>Chi tiết cần sửa</th>
                        </tr>
                      </thead>
                      <tbody>
                        {preview.errors.map((err, idx) => (
                          <tr key={idx}>
                            <td className="kw-num">{err.dayDate}</td>
                            <td className="kw-num">{err.itemIndex !== null ? `Mục #${err.itemIndex + 1}` : 'Toàn gói'}</td>
                            <td><code>{err.field}</code></td>
                            <td className="kw-status-err">{err.message}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* 7-Day Preview Table */}
                {preview.normalizedWeek && (
                  <div className="kw-table-wrap">
                    <table className="kw-table" aria-label="Xem trước kế hoạch bảy ngày">
                      <thead>
                        <tr>
                          <th>Ngày</th>
                          <th>Mục học</th>
                          <th>Môn</th>
                          <th>Dự kiến</th>
                          <th>Lịch sử</th>
                        </tr>
                      </thead>
                      <tbody>
                        {preview.normalizedWeek.days.map((day) =>
                          day.items.length === 0 ? (
                            <tr key={day.date}>
                              <td className="kw-num"><strong>{day.dayLabel}</strong><br />{day.date}</td>
                              <td colSpan={4} className="kw-status-muted">Ngày nghỉ / chưa có mục</td>
                            </tr>
                          ) : (
                            day.items.map((item, idx) => (
                              <tr key={item.id}>
                                <td className="kw-num">
                                  {idx === 0 ? (
                                    <><strong>{day.dayLabel}</strong><br />{day.date}</>
                                  ) : ''}
                                </td>
                                <td>
                                  <strong>{item.title}</strong>
                                  <div className="kw-meta">{item.goal}</div>
                                </td>
                                <td>{item.subject === 'japanese' ? 'Tiếng Nhật' : 'IELTS'}</td>
                                <td className="kw-num">{item.plannedMinutes}p</td>
                                <td>
                                  {item.status === 'completed' ? (
                                    <span className="kw-status-ok">Giữ nguyên đã xong</span>
                                  ) : (
                                    <span className="kw-status-muted">Mục mới / chờ học</span>
                                  )}
                                </td>
                              </tr>
                            ))
                          )
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                <div style={{ marginTop: 16, display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="kw-btn kw-btn-primary"
                    disabled={!preview.isValid}
                    onClick={handleCommitImport}
                    data-testid="commit-week-import-btn"
                  >
                    Nạp vào Kế hoạch tuần
                  </button>
                </div>
              </>
            )}
          </div>
        </section>

        {/* Right: Structured Adapter Editor */}
        <section className="kw-panel">
          <h2 className="kw-panel-title">Dữ liệu cấu trúc đầu vào (Adapter Prototype)</h2>
          <p className="kw-meta" style={{ marginBottom: 10 }}>
            Định dạng trao đổi thực tế còn mở (OQ-01). Bạn có thể sửa trực tiếp JSON bên dưới để thử kích hoạt lỗi hoặc sửa lỗi rồi nạp ngay.
          </p>
          <label className="kw-label" htmlFor="week-json-editor">
            Nội dung gói 7 ngày (JSON có cấu trúc)
          </label>
          <textarea
            id="week-json-editor"
            className="kw-textarea"
            rows={22}
            value={rawJson}
            onChange={(e) => {
              setRawJson(e.target.value);
              setImportNotice('');
            }}
            style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: '0.78rem', lineHeight: 1.5 }}
          />
        </section>
      </div>
    </div>
  );
}
