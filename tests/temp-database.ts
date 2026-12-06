import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, resolve } from 'node:path';
import { setImmediate } from 'node:timers/promises';

/** Call only after closing every client/app that owns this fixture. */
export async function removeTempDatabaseDirectory(directory: string): Promise<void> {
  const target = resolve(directory);
  if (dirname(target) !== resolve(tmpdir()) || !basename(target).startsWith('kiokudo-')) {
    throw new Error('Refusing to remove a directory outside Kiokudo temporary fixtures');
  }
  for (let attempt = 0; ; attempt++) {
    try {
      await rm(target, { recursive: true, force: true });
      return;
    } catch (error) {
      // libsql 0.5.29 retains native statements after client.close():
      // https://github.com/tursodatabase/libsql-js/issues/228
      // Windows cannot unlink their DB until finalizers run. Keep this
      // workaround test-only, bounded, and never swallow a cleanup failure.
      if (process.platform !== 'win32' || (error as NodeJS.ErrnoException).code !== 'EBUSY' || attempt >= 3) {
        throw error;
      }
      if (!globalThis.gc) {
        throw new Error('SQLite fixture cleanup requires node --expose-gc on Windows; use npm test', { cause: error });
      }
      globalThis.gc();
      await setImmediate();
    }
  }
}
