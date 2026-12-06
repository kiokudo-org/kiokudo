import type { FastifyInstance } from 'fastify';
import { and, asc, eq, like, or, sql } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import {
  cards,
  decks,
  engMaterials,
  engVocab,
  grammarExercises,
  grammarLessons,
  grammarPatterns,
} from '../db/schema.js';

const unavailable = { error: 'staging_database_not_configured' };

function parseJsonField(input: string | null | undefined): unknown {
  if (!input) return null;
  try { return JSON.parse(input); }
  catch { return null; }
}

function parseLimit(value: unknown, defaultValue = 50, max = 200): number | null {
  if (value === undefined || value === null || value === '') return defaultValue;
  const num = Number(value);
  if (!Number.isInteger(num) || num < 1 || num > max) return null;
  return num;
}

function parseOffset(value: unknown): number | null {
  if (value === undefined || value === null || value === '') return 0;
  const num = Number(value);
  if (!Number.isInteger(num) || num < 0) return null;
  return num;
}

export function registerContentRoutes(app: FastifyInstance, db?: Database) {
  // 1. Tổng quan số lượng toàn bộ kho nội dung
  app.get('/api/v1/content/overview', async (_req, reply) => {
    if (!db) return reply.code(503).send(unavailable);
    try {
      const [
        lessonsCount,
        patternsCount,
        exercisesCount,
        cardsCount,
        decksList,
        materialsCount,
        vocabCount,
        deckCounts,
      ] = await Promise.all([
        db.select({ count: sql<number>`count(*)` }).from(grammarLessons),
        db.select({ count: sql<number>`count(*)` }).from(grammarPatterns),
        db.select({ count: sql<number>`count(*)` }).from(grammarExercises),
        db.select({ count: sql<number>`count(*)` }).from(cards),
        db.select().from(decks),
        db.select({ count: sql<number>`count(*)` }).from(engMaterials),
        db.select({ count: sql<number>`count(*)` }).from(engVocab),
        db.select({ deckId: cards.deckId, count: sql<number>`count(*)` }).from(cards).groupBy(cards.deckId),
      ]);

      return reply.header('Cache-Control', 'private, no-store').send({
        grammar: {
          lessons: Number(lessonsCount[0]?.count ?? 0),
          patterns: Number(patternsCount[0]?.count ?? 0),
          exercises: Number(exercisesCount[0]?.count ?? 0),
        },
        vocab: {
          totalCards: Number(cardsCount[0]?.count ?? 0),
          decks: decksList.map(d => ({
            id: d.id,
            name: d.name,
            description: d.description,
            cardCount: Number(deckCounts.find(c => c.deckId === d.id)?.count ?? 0),
          })),
        },
        ielts: {
          materials: Number(materialsCount[0]?.count ?? 0),
          vocab: Number(vocabCount[0]?.count ?? 0),
        },
      });
    } catch (err) {
      app.log.error({ err }, 'Content overview failed');
      return reply.code(503).send({ error: 'content_overview_unavailable' });
    }
  });

  // 2. Tra cứu từ vựng (hỗ trợ lọc theo deckId, slot học JPD133, từ khóa)
  app.get<{
    Querystring: { deckId?: string; slot?: string; q?: string; limit?: string; offset?: string };
  }>('/api/v1/content/vocab', async (req, reply) => {
    if (!db) return reply.code(503).send(unavailable);
    const limit = parseLimit(req.query.limit);
    const offset = parseOffset(req.query.offset);
    if (limit === null || offset === null) return reply.code(400).send({ error: 'invalid_pagination' });

    try {
      const search = req.query.q?.trim();
      const deckId = req.query.deckId?.trim();
      const slot = req.query.slot?.trim();

      const conditions = [];
      if (deckId) conditions.push(eq(cards.deckId, deckId));
      if (slot && slot !== 'all') {
        const slotNum = Number(slot);
        if (!Number.isInteger(slotNum) || slotNum < 1 || slotNum > 20) {
          return reply.code(400).send({ error: 'invalid_slot' });
        }
        conditions.push(sql`json_extract(${cards.tags}, '$[2]') = ${slotNum}`);
      }
      if (search) {
        const pattern = `%${search}%`;
        conditions.push(or(
          like(cards.front, pattern),
          like(cards.reading, pattern),
          like(cards.meaning, pattern)
        ));
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      const [totalResult, rows] = await Promise.all([
        db.select({ count: sql<number>`count(*)` }).from(cards).where(whereClause),
        db.select({
          id: cards.id,
          deckId: cards.deckId,
          type: cards.type,
          front: cards.front,
          reading: cards.reading,
          meaning: cards.meaning,
          pitch: cards.pitch,
          sentence: cards.sentence,
          tags: cards.tags,
        })
          .from(cards)
          .where(whereClause)
          .orderBy(asc(cards.front))
          .limit(limit)
          .offset(offset),
      ]);

      return reply.header('Cache-Control', 'private, no-store').send({
        total: Number(totalResult[0]?.count ?? 0),
        limit,
        offset,
        items: rows.map(r => ({ ...r, tags: parseJsonField(r.tags) })),
      });
    } catch (err) {
      app.log.error({ err }, 'Content vocab search failed');
      return reply.code(503).send({ error: 'content_vocab_unavailable' });
    }
  });

  // 3. Tra cứu chi tiết mẫu ngữ pháp
  app.get<{
    Querystring: { lessonId?: string; jlpt?: string; limit?: string; offset?: string };
  }>('/api/v1/content/patterns', async (req, reply) => {
    if (!db) return reply.code(503).send(unavailable);
    const limit = parseLimit(req.query.limit);
    const offset = parseOffset(req.query.offset);
    if (limit === null || offset === null) return reply.code(400).send({ error: 'invalid_pagination' });

    try {
      const lessonId = req.query.lessonId?.trim();
      const jlpt = req.query.jlpt?.trim();

      const conditions = [];
      if (lessonId) conditions.push(eq(grammarPatterns.lessonId, lessonId));
      if (jlpt) conditions.push(eq(grammarPatterns.jlptLevel, jlpt));

      const whereClause = conditions.length > 1
        ? sql`${conditions[0]} AND ${conditions[1]}`
        : conditions[0];

      const [totalResult, rows] = await Promise.all([
        db.select({ count: sql<number>`count(*)` }).from(grammarPatterns).where(whereClause),
        db.select().from(grammarPatterns)
          .where(whereClause)
          .orderBy(asc(grammarPatterns.lessonId), asc(grammarPatterns.patternNumber))
          .limit(limit)
          .offset(offset),
      ]);

      return reply.header('Cache-Control', 'private, no-store').send({
        total: Number(totalResult[0]?.count ?? 0),
        limit,
        offset,
        items: rows.map(p => ({
          ...p,
          structureSlots: parseJsonField(p.structureSlots) ?? [],
          examples: parseJsonField(p.examples) ?? [],
          verbTypes: parseJsonField(p.verbTypes),
          relatedPatternIds: parseJsonField(p.relatedPatternIds),
        })),
      });
    } catch (err) {
      app.log.error({ err }, 'Content patterns search failed');
      return reply.code(503).send({ error: 'content_patterns_unavailable' });
    }
  });

  // 4. Tra cứu ngân hàng bài tập ngữ pháp
  app.get<{
    Querystring: { patternId?: string; type?: string; limit?: string; offset?: string };
  }>('/api/v1/content/exercises', async (req, reply) => {
    if (!db) return reply.code(503).send(unavailable);
    const limit = parseLimit(req.query.limit);
    const offset = parseOffset(req.query.offset);
    if (limit === null || offset === null) return reply.code(400).send({ error: 'invalid_pagination' });

    try {
      const patternId = req.query.patternId?.trim();
      const exerciseType = req.query.type?.trim();

      const conditions = [];
      if (patternId) conditions.push(eq(grammarExercises.patternId, patternId));
      if (exerciseType) conditions.push(eq(grammarExercises.exerciseType, exerciseType));

      const whereClause = conditions.length > 1
        ? sql`${conditions[0]} AND ${conditions[1]}`
        : conditions[0];

      const [totalResult, rows] = await Promise.all([
        db.select({ count: sql<number>`count(*)` }).from(grammarExercises).where(whereClause),
        db.select().from(grammarExercises)
          .where(whereClause)
          .orderBy(asc(grammarExercises.sortOrder))
          .limit(limit)
          .offset(offset),
      ]);

      return reply.header('Cache-Control', 'private, no-store').send({
        total: Number(totalResult[0]?.count ?? 0),
        limit,
        offset,
        items: rows.map(e => ({
          ...e,
          alternateAnswers: parseJsonField(e.alternateAnswers),
        })),
      });
    } catch (err) {
      app.log.error({ err }, 'Content exercises search failed');
      return reply.code(503).send({ error: 'content_exercises_unavailable' });
    }
  });
}
