'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useWorkspace } from '@/lib/workspace/WorkspaceProvider';
import {
  getAvailableLearnedSlots,
  toDobaiCards,
  type DobaiLearnedCard,
} from '@/lib/workspace/learned-vocab';

const SLOT_KANJI: Record<number, string> = {
  0: '全',
  1: '一',
  2: '二',
  3: '三',
  4: '四',
  5: '五',
  6: '六',
  8: '八',
  10: '十',
};

/**
 * SPEC-FR-008: Dò bài preserving exact logic and aesthetic from src/app/review/dobai/page.tsx,
 * strictly bounded to the user's learned vocabulary pool derived from completed study items.
 */
export default function LearnedDoBaiPage() {
  const { learnedVocabulary, recordReviewSession } = useWorkspace();

  const learnedCards = useMemo(() => toDobaiCards(learnedVocabulary), [learnedVocabulary]);
  const availableSlots = useMemo(() => getAvailableLearnedSlots(learnedCards), [learnedCards]);

  const [slot, setSlot] = useState<number>(0);
  const [mode, setMode] = useState<'fw' | 'rv'>('fw');
  const [st, setSt] = useState<{
    q: DobaiLearnedCard[];
    done: DobaiLearnedCard[];
    debt: string[];
    total: number;
    latencies: number[];
  }>({
    q: [],
    done: [],
    debt: [],
    total: 0,
    latencies: [],
  });
  const [rev, setRev] = useState(false);
  const [tEnd, setTEnd] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [hist, setHist] = useState<string[]>([]);
  const [stamp, setStamp] = useState<{ ok: boolean } | null>(null);
  const [timerText, setTimerText] = useState<string>('');
  const [timerPct, setTimerPct] = useState<number>(100);
  const [sessionLogged, setSessionLogged] = useState(false);

  const t0Ref = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const answerTimerRef = useRef<number | null>(null);

  // If the selected slot is no longer present in learned slots, reset to 0 (All learned)
  useEffect(() => {
    if (slot !== 0 && !availableSlots.includes(slot)) {
      setSlot(0);
    }
  }, [slot, availableSlots]);

  const pool = useCallback(() => {
    return learnedCards.filter((c) => !slot || c.s === slot);
  }, [learnedCards, slot]);

  const grade = (s: number) => {
    return s < 1.5 ? 'phản xạ tức thì (Easy)' : s <= 6 ? 'nỗ lực vừa đủ (Good)' : 'nhớ chậm (Hard)';
  };

  // Safe restart cancels any pending transition timeout (SPEC-FR-008 consistency check)
  const start = useCallback(() => {
    if (answerTimerRef.current !== null) {
      window.clearTimeout(answerTimerRef.current);
      answerTimerRef.current = null;
    }
    const p = pool();
    setSt({
      q: [...p].sort(() => Math.random() - 0.5),
      done: [],
      debt: [],
      total: p.length,
      latencies: [],
    });
    setHist([]);
    setRev(false);
    setTEnd(null);
    setBusy(false);
    setStamp(null);
    setSessionLogged(false);
    t0Ref.current = performance.now();
  }, [pool]);

  useEffect(() => {
    start();
    return () => {
      if (answerTimerRef.current !== null) window.clearTimeout(answerTimerRef.current);
    };
  }, [start]);

  // Log completed review session once when queue empties with real data
  useEffect(() => {
    if (st.total > 0 && st.q.length === 0 && !sessionLogged) {
      const avg =
        st.latencies.length > 0
          ? Number((st.latencies.reduce((a, b) => a + b, 0) / st.latencies.length).toFixed(1))
          : 0;
      recordReviewSession({
        mode,
        slotFilter: slot,
        totalCards: st.total,
        rememberedCount: st.done.length,
        debtCount: st.debt.length,
        avgLatencySec: avg,
      });
      setSessionLogged(true);
    }
  }, [st, sessionLogged, mode, slot, recordReviewSession]);

  // Bjork latency measurement loop
  useEffect(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (!st.q.length) return;

    if (tEnd !== null) {
      setTimerPct(Math.max(0, 1 - tEnd / 6) * 100);
      setTimerText(`Phản xạ ${tEnd.toFixed(1)}s, ${grade(tEnd)}`);
      return;
    }

    const loop = () => {
      const s = (performance.now() - t0Ref.current) / 1000;
      setTimerPct(Math.max(0, 1 - s / 6) * 100);
      setTimerText(`Đang đo độ trễ: ${s.toFixed(1)}s`);
      rafRef.current = requestAnimationFrame(loop);
    };

    loop();
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [tEnd, rev, st.q]);

  const reveal = useCallback(() => {
    if (rev || busy || !st.q.length) return;
    setRev(true);
    const elapsed = (performance.now() - t0Ref.current) / 1000;
    setTEnd(elapsed);
  }, [rev, busy, st.q.length]);

  const speak = useCallback(() => {
    const c = st.q[0];
    if (!c) return;
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        const u = new SpeechSynthesisUtterance(c.r);
        u.lang = 'ja-JP';
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(u);
      }
    } catch {}
  }, [st.q]);

  const answer = useCallback(
    (ok: boolean) => {
      if (busy || !rev || !st.q.length) return;
      setBusy(true);
      const snapshotLatency = tEnd ?? 0;
      setHist((prev) => [...prev, JSON.stringify(st)]);
      setStamp({ ok });

      answerTimerRef.current = window.setTimeout(() => {
        answerTimerRef.current = null;
        setStamp(null);
        setSt((prev) => {
          const nextQ = [...prev.q];
          const c = nextQ.shift();
          if (!c) return prev;

          let nextDebt = [...prev.debt];
          const nextDone = [...prev.done];

          if (ok) {
            nextDebt = nextDebt.filter((x) => x !== c.id);
            nextDone.push(c);
          } else {
            if (!nextDebt.includes(c.id)) nextDebt.push(c.id);
            // Handles 1-word session cleanly: re-inserts at index 0 when queue is empty
            nextQ.splice(Math.min(2, nextQ.length), 0, c);
          }

          return {
            ...prev,
            q: nextQ,
            done: nextDone,
            debt: nextDebt,
            latencies: [...prev.latencies, snapshotLatency],
          };
        });

        setRev(false);
        setTEnd(null);
        setBusy(false);
        t0Ref.current = performance.now();
      }, ok ? 460 : 340);
    },
    [busy, rev, st, tEnd]
  );

  const undo = useCallback(() => {
    if (busy || !hist.length) return;
    const prev = JSON.parse(hist[hist.length - 1]);
    setHist((h) => h.slice(0, -1));
    setSt(prev);
    setRev(false);
    setTEnd(null);
    setBusy(false);
    t0Ref.current = performance.now();
  }, [busy, hist]);

  // Keyboard shortcuts guarded when focus is inside interactive inputs/buttons (SPEC-FR-008)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON' || tag === 'A') {
        return;
      }
      const k = e.key;
      if (k === ' ') {
        e.preventDefault();
        reveal();
      } else if (k === 'Enter' || k === '1') {
        answer(true);
      } else if (k === 'Backspace' || k === '2') {
        e.preventDefault();
        answer(false);
      } else if (k === 'z' || k === 'Z') {
        undo();
      } else if (k === 'p' || k === 'P') {
        speak();
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [reveal, answer, undo, speak]);

  const c = st.q[0];
  const n = st.done.length;
  const p = st.total ? n / st.total : 0;
  const fw = mode === 'fw';
  const hasLearnedVocab = learnedCards.length > 0;

  return (
    <div className="dobai-learned-page" style={{ maxWidth: 1120, margin: '0 auto', padding: '20px 20px 64px' }}>
      <div className="dobai-view">
        <div className="db-top">
          <div className="db-brand">
            復習<small>Dò bài · Chỉ ôn tập từ đã học ({learnedCards.length} từ)</small>
          </div>

          {hasLearnedVocab && (
            <div className="slots" aria-label="Lọc theo Slot đã học">
              <button
                type="button"
                aria-pressed={slot === 0}
                title="Tất cả Slot đã học"
                onClick={() => setSlot(0)}
              >
                全
              </button>
              {availableSlots.map((slotNum) => (
                <button
                  type="button"
                  key={slotNum}
                  aria-pressed={slot === slotNum}
                  title={`Slot ${slotNum}`}
                  onClick={() => setSlot(slotNum)}
                >
                  {SLOT_KANJI[slotNum] ?? String(slotNum)}
                </button>
              ))}
            </div>
          )}

          <div className="mode" aria-label="Chiều dò bài">
            <button
              type="button"
              title="Dò thuận: Nhật → Việt"
              aria-pressed={fw}
              onClick={() => setMode('fw')}
            >
              順
            </button>
            <button
              type="button"
              title="Dò nghịch: Việt → Nhật"
              aria-pressed={!fw}
              onClick={() => setMode('rv')}
            >
              逆
            </button>
          </div>
        </div>

        <div className="board">
          <section className="scroll" aria-label="Bàn dò bài">
            <div className="roll t" />
            <div className="roll b" />

            {stamp && (
              <div className={`stamp ${stamp.ok ? '' : 'no'}`}>
                {stamp.ok ? '覚' : '未'}
              </div>
            )}

            {/* EMPTY LEARNED POOL STATE (explicitly distinct from Session Complete!) */}
            {!hasLearnedVocab ? (
              <div className="done" data-testid="dobai-empty-learned-state">
                <div className="e" style={{ color: 'var(--sub)' }}>空</div>
                <h2>Chưa có từ vựng đã học</h2>
                <p style={{ color: 'var(--sub)', maxWidth: 480, margin: '8px auto 18px', lineHeight: 1.6 }}>
                  Dò bài chỉ ôn tập các từ thuộc tập đã học (SPEC-FR-008). Hãy mở Kế hoạch tuần và đánh dấu hoàn thành một mục từ vựng Minna / JPD133 trước — toàn bộ từ của mục đó sẽ tự động xuất hiện tại đây.
                </p>
                <div style={{ display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <Link href="/plan/item-w49-sun-1" className="kw-btn kw-btn-primary">
                    Mở mục từ vựng hôm nay (Slot 1) →
                  </Link>
                  <Link href="/plan" className="kw-btn">
                    Xem Kế hoạch tuần
                  </Link>
                </div>
              </div>
            ) : !c ? (
              <div className="done" data-testid="dobai-session-complete">
                <div className="e">完</div>
                <h2>Hoàn thành phiên dò bài</h2>
                <p style={{ color: 'var(--sub)', margin: 0 }}>
                  Bạn đã ôn xong toàn bộ {st.total} từ trong tập lọc hiện tại. Kết quả đã được ghi nhận vào Báo cáo.
                </p>
                <button type="button" onClick={start}>
                  Dò lại từ đầu
                </button>
              </div>
            ) : (
              <>
                <div className="meta">
                  <span>Slot {c.s} · {c.t}</span>
                  <span className="kw-num">{n + 1} / {st.total}</span>
                </div>

                <div className="stage">
                  <div className={`ans-card ${rev ? 'open' : ''}`}>
                    {fw ? (
                      <>
                        <b>{c.v}</b>
                        <p>Ví dụ</p>
                        <div className="jp">{c.e}</div>
                        <p>{c.ev}</p>
                      </>
                    ) : (
                      <>
                        <div className="big">{c.k}</div>
                        <div className="kn">{c.r}</div>
                        <div className="jp" style={{ textAlign: 'center' }}>{c.e}</div>
                      </>
                    )}
                    <div className="shoji">
                      <span>
                        {fw ? 'Nhẩm nghĩa trong đầu, rồi bấm Space để mở cửa' : 'Tự nhẩm Kanji và cách đọc, rồi bấm Space'}
                      </span>
                    </div>
                  </div>

                  <div className="front">
                    <svg className="enso" viewBox="0 0 120 120" aria-hidden="true">
                      <circle className="tr" cx="60" cy="60" r="46" />
                      <circle
                        className="pg"
                        cx="60"
                        cy="60"
                        r="46"
                        style={{ strokeDashoffset: 289 * (1 - p) }}
                      />
                    </svg>

                    {fw ? (
                      <>
                        <ruby className="kanji">
                          {c.k}
                          <rt>{c.r}</rt>
                        </ruby>
                        <button type="button" className="spk" onClick={speak}>
                          Nghe (P)
                        </button>
                      </>
                    ) : (
                      <div className="prompt">
                        {c.v}
                        <small>Gợi ý: {c.t}</small>
                      </div>
                    )}
                  </div>
                </div>

                <div className="inc">
                  <i style={{ width: `${timerPct}%` }} />
                </div>
                <div className="tm">{timerText}</div>

                {!rev ? (
                  <button type="button" className="rv-btn" onClick={reveal} data-testid="dobai-reveal-btn">
                    開く · {fw ? 'Hiện nghĩa' : 'Hiện đáp án'} (Space)
                  </button>
                ) : null}

                <div className="acts">
                  <button
                    type="button"
                    className="no"
                    disabled={!rev}
                    onClick={() => answer(false)}
                    data-testid="dobai-not-remembered-btn"
                  >
                    <i>未</i>
                    <span>
                      Chưa thuộc
                      <small>Backspace / 2 · bốc lại sau 2 từ</small>
                    </span>
                  </button>
                  <button
                    type="button"
                    className="ok"
                    disabled={!rev}
                    onClick={() => answer(true)}
                    data-testid="dobai-remembered-btn"
                  >
                    <i>覚</i>
                    <span>
                      Đã thuộc
                      <small>Enter / 1 · hoàn tất thẻ này</small>
                    </span>
                  </button>
                </div>

                <div style={{ display: 'flex', justifyContent: 'center', gap: 18, marginTop: 12 }}>
                  <button type="button" className="un" style={{ margin: 0 }} disabled={!hist.length} onClick={undo}>
                    ↩ Hoàn tác (Z)
                  </button>
                  <button type="button" className="un" style={{ margin: 0 }} onClick={start}>
                    ↻ Bắt đầu lại phiên
                  </button>
                </div>

                <div className="keys">
                  <kbd>Space</kbd> hiện · <kbd>Enter</kbd> thuộc · <kbd>Backspace</kbd> chưa thuộc · <kbd>Z</kbd> hoàn tác · <kbd>P</kbd> phát âm
                </div>
              </>
            )}
          </section>

          <aside className="rail" aria-label="Danh sách từ đang nợ">
            <h2>短冊</h2>
            <div className="sm">
              {st.debt.length
                ? `Còn nợ ${st.debt.length} từ. Thuộc hết mới hoàn thành.`
                : 'Từ đang nợ, sẽ quay lại trong phiên'}
            </div>
            <div className="rail-bar" />
            <div className="strips">
              {st.debt.length ? (
                st.debt.map((id) => {
                  const x = learnedCards.find((z) => z.id === id);
                  if (!x) return null;
                  const idx = st.q.findIndex((z) => z.id === id);
                  return (
                    <div key={id} className="tan">
                      <div className="t">{x.k}</div>
                      <div className="v">{x.v}</div>
                      <div className="n">{idx > 0 ? `sau ${idx} từ` : 'đang dò'}</div>
                    </div>
                  );
                })
              ) : (
                <div className="emp">
                  {hasLearnedVocab
                    ? 'Chưa có từ nợ. Bấm “Chưa thuộc”, tờ giấy sẽ treo ở đây.'
                    : 'Hoàn thành mục từ vựng trong Kế hoạch tuần để bắt đầu phiên dò bài.'}
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
