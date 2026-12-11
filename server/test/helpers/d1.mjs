/*
 * D1 finto per i test: le stesse chiamate di Cloudflare D1 (prepare/bind/first/all/run/batch)
 * su un vero SQLite in memoria (node:sqlite). Così i test eseguono l'SQL vero del server.
 * Come D1, batch() restituisce per ogni istruzione le righe lette (`results`) e le righe cambiate (`meta.changes`).
 * `executed` registra ogni istruzione eseguita dal server, per controllare quali query girano.
 */
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

export function createD1(schemaPath) {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(schemaPath, 'utf8'));
  const executed = [];

  const plainRow = row => (row ? { ...row } : null);

  function statement(sql, params = []) {
    const prepared = () => {
      executed.push(sql);
      return db.prepare(sql);
    };
    const run = () => prepared().run(...params);
    // Le istruzioni che restituiscono righe: SELECT e quelle con RETURNING.
    const returnsRows = /^\s*select\b/i.test(sql) || /\breturning\b/i.test(sql);
    return {
      bind: (...values) => statement(sql, values),
      async first(column) {
        const row = plainRow(prepared().get(...params));
        if (!row) return null;
        return column ? row[column] : row;
      },
      async all() {
        return { results: prepared().all(...params).map(plainRow), success: true, meta: {} };
      },
      async run() {
        return { success: true, meta: { changes: Number(run().changes) } };
      },
      runNow: run,
      inBatch() {
        if (!returnsRows) return { results: [], success: true, meta: { changes: Number(run().changes) } };
        const results = prepared().all(...params).map(plainRow);
        const changes = /^\s*select\b/i.test(sql) ? 0 : Number(db.prepare('SELECT changes() AS n').get().n);
        return { results, success: true, meta: { changes } };
      }
    };
  }

  return {
    prepare: sql => statement(sql),
    async batch(statements) {
      // Come D1: tutte le istruzioni o nessuna.
      db.exec('BEGIN');
      try {
        const results = statements.map(item => item.inBatch());
        db.exec('COMMIT');
        return results;
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    },
    /** Solo per i controlli dei test (non finisce in `executed`). */
    query: (sql, ...params) => db.prepare(sql).all(...params).map(plainRow),
    executed
  };
}
