import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildApp } from '../src/app.js';
import { fixtureHeaders, setFixtureOwnerEnv } from './owner-auth-fixture.js';
import { setupReviewDb } from './fixtures.js';

const token = 'content-test-token-at-least-24-characters';
setFixtureOwnerEnv();
const go = (app: ReturnType<typeof buildApp>, url: string) =>
  app.inject({ method: 'GET', url, headers: fixtureHeaders('GET', url, token) });

async function setupContentTestDb() {
  const cx = await setupReviewDb();
  const ddl = [
    `CREATE TABLE IF NOT EXISTS grammar_lessons (
      id TEXT PRIMARY KEY, lesson_number INTEGER NOT NULL, title_ja TEXT NOT NULL, title_vi TEXT NOT NULL,
      theme_ja TEXT, theme_vi TEXT, pattern_range TEXT NOT NULL, pattern_count INTEGER NOT NULL,
      accent_color TEXT NOT NULL, wagara TEXT, inkan_char TEXT, description TEXT NOT NULL,
      sort_order INTEGER NOT NULL, created_at INTEGER NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS grammar_patterns (
      id TEXT PRIMARY KEY, lesson_id TEXT NOT NULL, pattern_number INTEGER NOT NULL,
      jlpt_level TEXT NOT NULL, difficulty_score INTEGER NOT NULL, pattern_template TEXT NOT NULL,
      structure_slots TEXT NOT NULL, meaning_vi TEXT NOT NULL, meaning_ja TEXT, usage_note TEXT,
      examples TEXT NOT NULL, verb_types TEXT, related_pattern_ids TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS grammar_exercises (
      id TEXT PRIMARY KEY, pattern_id TEXT NOT NULL, exercise_type TEXT NOT NULL,
      difficulty INTEGER NOT NULL, sentence_with_cloze TEXT, question TEXT,
      option_a TEXT, option_b TEXT, option_c TEXT, option_d TEXT, correct_option TEXT,
      prompt_text TEXT, answer_text TEXT NOT NULL, alternate_answers TEXT,
      explanation_vi TEXT, explanation_ja TEXT, source_ref TEXT, sort_order INTEGER NOT NULL, created_at INTEGER NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS eng_materials (
      id TEXT PRIMARY KEY, type TEXT NOT NULL, title TEXT NOT NULL, publisher TEXT,
      year_published INTEGER, total_tests INTEGER, test_type TEXT NOT NULL, created_at INTEGER NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS eng_vocab (
      id TEXT PRIMARY KEY, material_id TEXT, session_id TEXT, log_id TEXT, word TEXT NOT NULL,
      part_of_speech TEXT, phonetic TEXT, primary_meaning TEXT, context_sentence TEXT,
      synonyms TEXT, tags TEXT, fsrs_stability REAL NOT NULL, fsrs_difficulty REAL NOT NULL,
      fsrs_due INTEGER, fsrs_state TEXT NOT NULL, reps INTEGER NOT NULL, lapses INTEGER NOT NULL,
      elapsed_days INTEGER NOT NULL, scheduled_days INTEGER NOT NULL, last_review INTEGER,
      created_at INTEGER NOT NULL, updated_at INTEGER)`,
  ];
  for (const sql of ddl) await cx.client.execute(sql);
  return cx;
}

test('Content read APIs fail closed without configured staging DB', async () => {
  const app = buildApp({ serviceToken: token });
  try {
    for (const p of [
      '/api/v1/content/overview',
      '/api/v1/content/vocab',
      '/api/v1/content/patterns',
      '/api/v1/content/exercises',
    ]) {
      assert.equal((await go(app, p)).statusCode, 503, p);
      assert.equal((await app.inject({ method: 'GET', url: p })).statusCode, 401, p);
    }
  } finally {
    await app.close();
  }
});

test('Content read APIs serve catalog overview, vocab search, patterns and exercises', async () => {
  const cx = await setupContentTestDb();
  const app = buildApp({ serviceToken: token, database: cx });
  const ts = 1800000000;

  try {
    // 1. Seed grammar and exercise data (decks & cards already seeded in setupReviewDb)
    await cx.client.execute({
      sql: `INSERT INTO grammar_lessons (id, lesson_number, title_ja, title_vi, pattern_range, pattern_count, accent_color, description, sort_order, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: ['lesson_8', 8, '形容詞', 'Tính từ い và な', '72–80', 1, '#1B4268', 'Bài 8', 1, ts],
    });
    await cx.client.execute({
      sql: `INSERT INTO grammar_patterns (id, lesson_id, pattern_number, jlpt_level, difficulty_score, pattern_template, structure_slots, meaning_vi, examples, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: ['pat_8_1', 'lesson_8', 72, 'N5', 2, 'N は A です', '[]', 'Khẳng định tính chất', '[]', ts, ts],
    });
    await cx.client.execute({
      sql: `INSERT INTO grammar_exercises (id, pattern_id, exercise_type, difficulty, answer_text, alternate_answers, sort_order, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      args: ['ex_8_1', 'pat_8_1', 'cloze', 1, 'おもしろい', '["omoshiroi"]', 1, ts],
    });

    // 2. Test /api/v1/content/overview
    const ov = await go(app, '/api/v1/content/overview');
    assert.equal(ov.statusCode, 200);
    const ovBody = ov.json();
    assert.equal(ovBody.grammar.lessons, 1);
    assert.equal(ovBody.grammar.patterns, 1);
    assert.equal(ovBody.grammar.exercises, 1);
    assert.equal(ovBody.vocab.totalCards, 1);
    assert.equal(ovBody.vocab.decks.length, 1);

    await cx.client.execute({
      sql: `INSERT INTO cards (id, deck_id, type, front, reading, meaning, tags, due, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: ['card-slot-3', 'jpd', 'Vocab', '母', 'はは', 'mother', '["jpd133_vocab.json","家族",3]', ts, ts, ts],
    });

    // 3. Test /api/v1/content/vocab
    const vocab = await go(app, '/api/v1/content/vocab?q=' + encodeURIComponent('ちち'));
    assert.equal(vocab.statusCode, 200);
    const vocabBody = vocab.json();
    assert.equal(vocabBody.total, 1);
    assert.equal(vocabBody.items[0].front, '父');
    assert.equal(vocabBody.items[0].meaning, 'father');

    // Test slot filtering
    const slot3 = await go(app, '/api/v1/content/vocab?slot=3');
    assert.equal(slot3.statusCode, 200);
    assert.equal(slot3.json().total, 1);
    assert.equal(slot3.json().items[0].front, '母');

    const slot4 = await go(app, '/api/v1/content/vocab?slot=4');
    assert.equal(slot4.statusCode, 200);
    assert.equal(slot4.json().total, 0);

    const invalidSlot = await go(app, '/api/v1/content/vocab?slot=99');
    assert.equal(invalidSlot.statusCode, 400);

    // 4. Test /api/v1/content/patterns
    const patterns = await go(app, '/api/v1/content/patterns?lessonId=lesson_8');
    assert.equal(patterns.statusCode, 200);
    assert.equal(patterns.json().total, 1);
    assert.equal(patterns.json().items[0].patternTemplate, 'N は A です');

    // 5. Test /api/v1/content/exercises
    const exercises = await go(app, '/api/v1/content/exercises?patternId=pat_8_1');
    assert.equal(exercises.statusCode, 200);
    assert.equal(exercises.json().total, 1);
    assert.equal(exercises.json().items[0].answerText, 'おもしろい');

    // 6. Test invalid pagination returns 400
    assert.equal((await go(app, '/api/v1/content/vocab?limit=invalid')).statusCode, 400);
    assert.equal((await go(app, '/api/v1/content/vocab?limit=999')).statusCode, 400);
    assert.equal((await go(app, '/api/v1/content/vocab?offset=-1')).statusCode, 400);
  } finally {
    await app.close();
    await cx.close();
  }
});
