import { test } from 'node:test';
import assert from 'node:assert/strict';
import { access, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDatabaseConnection } from '../src/db/client.js';
import { removeTempDatabaseDirectory } from './temp-database.js';

test('temporary database cleanup refuses paths outside its fixture boundary', async () => {
  await assert.rejects(() => removeTempDatabaseDirectory(tmpdir()), /outside Kiokudo/);
  await assert.rejects(() => removeTempDatabaseDirectory(process.cwd()), /outside Kiokudo/);
});

test('Windows cleanup surfaces an open database lock, then removes it after close', {
  skip: process.platform !== 'win32',
}, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'kiokudo-cleanup-'));
  const connection = createDatabaseConnection('file:' + join(directory, 'open.db'));
  try {
    await connection.client.execute('CREATE TABLE probe (id INTEGER)');
    await assert.rejects(() => removeTempDatabaseDirectory(directory), { code: 'EBUSY' });
  } finally {
    connection.client.close();
    await removeTempDatabaseDirectory(directory);
  }
  await assert.rejects(() => access(directory), { code: 'ENOENT' });
});
