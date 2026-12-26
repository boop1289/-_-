import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';

export function openDatabase(path = ':memory:') {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON');
  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  transaction(() => {
    db.exec('CREATE TABLE IF NOT EXISTS migrations (name TEXT PRIMARY KEY)');
    const applied = db.prepare('SELECT 1 FROM migrations WHERE name = ?');
    const record = db.prepare('INSERT INTO migrations(name) VALUES (?)');
    for (const file of readdirSync('drizzle').filter(f => f.endsWith('.sql')).sort()) {
      if (applied.get(file)) continue;
      db.exec(readFileSync('drizzle/' + file, 'utf8'));
      record.run(file);
    }
  });

  // Preserve the D1 statement interface used by the application.
  const adapter = {
    prepare(sql) {
      const stmt = db.prepare(sql);
      let params = [];
      return {
        bind(...args) { params = args; return this; },
        all() { return { results: stmt.all(...params) }; },
        run() { return stmt.run(...params); }
      };
    },
    batch(statements) {
      return transaction(() => statements.map(stmt => stmt.all()));
    }
  };
  return { db, adapter };
}
