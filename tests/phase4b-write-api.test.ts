import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildApp } from '../src/app.js';
import { fixtureHeaders, setFixtureOwnerEnv } from './owner-auth-fixture.js';
import { setupReviewDb } from './fixtures.js';

const token = 'phase4b-local-service-token-at-least-24-chars';
setFixtureOwnerEnv();

async function setupWriteDb() {
  const cx = await setupReviewDb();
  const ddl = [
    `CREATE TABLE grammar_exercises (
      id TEXT PRIMARY KEY, pattern_id TEXT NOT NULL, exercise_type TEXT NOT NULL,
      difficulty INTEGER NOT NULL, sentence_with_cloze TEXT, question TEXT,
      option_a TEXT, option_b TEXT, option_c TEXT, option_d TEXT, correct_option TEXT,
      prompt_text TEXT, answer_text TEXT NOT NULL, alternate_answers TEXT,
      explanation_vi TEXT, explanation_ja TEXT, source_ref TEXT, sort_order INTEGER NOT NULL, created_at INTEGER NOT NULL)`,
    `CREATE TABLE kiokudo_grammar_attempt_logs (
      id TEXT PRIMARY KEY NOT NULL, exercise_id TEXT NOT NULL,
      answer TEXT NOT NULL, is_correct INTEGER NOT NULL, answered_at INTEGER NOT NULL)`,
    `CREATE TABLE ielts_sessions (
      id TEXT PRIMARY KEY, material_id TEXT, test_number TEXT, test_type TEXT NOT NULL,
      section TEXT NOT NULL, start_time INTEGER NOT NULL, end_time INTEGER, total_duration_seconds INTEGER,
      raw_score INTEGER, max_score INTEGER, current_score_band REAL, target_score_band REAL,
      session_status TEXT NOT NULL, created_at INTEGER NOT NULL)`,
    `CREATE TABLE ielts_practice_logs (
      id TEXT PRIMARY KEY, session_id TEXT NOT NULL, question_number INTEGER NOT NULL,
      question_type TEXT, user_answer TEXT, correct_answer TEXT, is_correct INTEGER,
      time_spent_seconds INTEGER, submission_text TEXT, audio_url TEXT,
      criteria_scores TEXT, notes TEXT, created_at INTEGER NOT NULL)`,
    `CREATE TABLE ielts_mistakes (
      id TEXT PRIMARY KEY, log_id TEXT, session_id TEXT NOT NULL, mistake_category TEXT,
      root_cause_analysis TEXT, action_plan_for_improvement TEXT, is_resolved INTEGER NOT NULL, created_at INTEGER NOT NULL)`,
    `CREATE TABLE eng_vocab (
      id TEXT PRIMARY KEY, word TEXT NOT NULL, session_id TEXT, primary_meaning TEXT,
      part_of_speech TEXT, phonetic TEXT, context_sentence TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`,
    `CREATE TABLE kiokudo_ielts_mutation_state (
      session_id TEXT PRIMARY KEY NOT NULL, revision INTEGER NOT NULL DEFAULT 0,
      last_request_id TEXT NOT NULL, score_source TEXT, last_response TEXT NOT NULL, updated_at INTEGER NOT NULL)`,
  ];
  for (const sql of ddl) await cx.client.execute(sql);
  return cx;
}

test('IELTS session write flow: create, draft revision increment, and submit', async () => {
  const cx = await setupWriteDb();
  const app = buildApp({ serviceToken: token, database: cx });
  try {
    const sessionId = 'session_test_001';

    // 1. POST /api/v1/ielts/sessions creates new session
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/v1/ielts/sessions',
      headers: fixtureHeaders('POST', '/api/v1/ielts/sessions', token),
      payload: { sessionId, section: 'Reading', testType: 'academic', testNumber: 'Cam 18 Test 1' },
    });
    assert.equal(createRes.statusCode, 201);
    const createBody = createRes.json();
    assert.equal(createBody.success, true);
    assert.equal(createBody.status, 'created');
    assert.equal(createBody.data.revision, 0);

    // 2. Duplicate create with same params returns duplicate ack (idempotent)
    const dupRes = await app.inject({
      method: 'POST',
      url: '/api/v1/ielts/sessions',
      headers: fixtureHeaders('POST', '/api/v1/ielts/sessions', token),
      payload: { sessionId, section: 'Reading', testType: 'academic', testNumber: 'Cam 18 Test 1' },
    });
    assert.equal(dupRes.statusCode, 200);
    assert.equal(dupRes.json().status, 'duplicate');

    // 3. PUT /api/v1/ielts/sessions/:id/draft saves answers and advances revision
    const draftRes = await app.inject({
      method: 'PUT',
      url: `/api/v1/ielts/sessions/${sessionId}/draft`,
      headers: fixtureHeaders('PUT', `/api/v1/ielts/sessions/${sessionId}/draft`, token),
      payload: {
        requestId: 'req_draft_1',
        expectedRevision: 0,
        answers: [{ number: 1, answer: 'TRUE' }, { number: 2, answer: 'NOT GIVEN' }],
      },
    });
    assert.equal(draftRes.statusCode, 200);
    const draftBody = draftRes.json();
    assert.equal(draftBody.success, true);
    assert.equal(draftBody.data.revision, 1);

    // 4. POST /api/v1/ielts/sessions/:id/submit completes session
    const submitRes = await app.inject({
      method: 'POST',
      url: `/api/v1/ielts/sessions/${sessionId}/submit`,
      headers: fixtureHeaders('POST', `/api/v1/ielts/sessions/${sessionId}/submit`, token),
      payload: { requestId: 'req_submit_1', expectedRevision: 1 },
    });
    assert.equal(submitRes.statusCode, 200);
    assert.equal(submitRes.json().data.sessionStatus, 'completed');
  } finally {
    await app.close();
    await cx.close();
  }
});

test('Grammar practice attempt records answer and validates correctness', async () => {
  const cx = await setupWriteDb();
  const now = Date.now();
  await cx.client.execute({
    sql: `INSERT INTO grammar_exercises (id, pattern_id, exercise_type, difficulty, answer_text, sort_order, created_at)
          VALUES ('ex_01', 'pat_01', 'fill_in', 1, '食べて', 1, ?)`,
    args: [now],
  });

  const app = buildApp({ serviceToken: token, database: cx });
  try {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/grammar/practice/attempts',
      headers: fixtureHeaders('POST', '/api/v1/grammar/practice/attempts', token),
      payload: {
        eventId: 'evt_attempt_01',
        exerciseId: 'ex_01',
        answer: '食べて',
        answeredAt: new Date().toISOString(),
      },
    });
    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.equal(body.success, true);
    assert.equal(body.status, 'applied');
    assert.equal(body.data.isCorrect, true);
  } finally {
    await app.close();
    await cx.close();
  }
});
