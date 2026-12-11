import { DatabaseSync } from 'node:sqlite';
import { normalize } from '../text.js';

export function openDatabase(path) {
  const db = new DatabaseSync(path);
  db.exec(`
    CREATE TABLE IF NOT EXISTS words (
      user_id INTEGER NOT NULL,
      term TEXT NOT NULL,
      label TEXT NOT NULL,
      PRIMARY KEY (user_id, term)
    );
    CREATE INDEX IF NOT EXISTS words_by_term ON words (term);
    CREATE TABLE IF NOT EXISTS ignored_words (
      user_id INTEGER NOT NULL,
      term TEXT NOT NULL,
      PRIMARY KEY (term, user_id)
    );
    CREATE TABLE IF NOT EXISTS groups (
      id INTEGER PRIMARY KEY,
      invite_link TEXT
    );
    CREATE TABLE IF NOT EXISTS polling (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      next_offset INTEGER NOT NULL
    );
  `);
  if (db.prepare('PRAGMA user_version').get().user_version === 0) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const words = db.prepare('SELECT user_id, label FROM words').all();
      db.exec('DELETE FROM words');
      const insert = db.prepare('INSERT INTO words VALUES (?, ?, ?)');
      for (const { user_id, label } of words) {
        insert.run(user_id, normalize(label), label);
      }
      db.exec('PRAGMA user_version = 1; COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  if (!db.prepare('PRAGMA table_info(ignored_words)').all().some(({ name }) => name === 'label')) {
    db.exec('ALTER TABLE ignored_words ADD COLUMN label TEXT');
  }
  return db;
}

export function prepareQueries(db) {
  return {
    list: db.prepare('SELECT label FROM words WHERE user_id = ? ORDER BY term'),
    find: db.prepare('SELECT 1 FROM words WHERE user_id = ? AND term = ?'),
    add: db.prepare('INSERT INTO words VALUES (?, ?, ?)'),
    remove: db.prepare('DELETE FROM words WHERE user_id = ? AND term = ?'),
    removeAll: db.prepare('DELETE FROM words WHERE user_id = ?'),
    ignore: db.prepare('INSERT OR IGNORE INTO ignored_words (user_id, term, label) VALUES (?, ?, ?)'),
    ignored: db.prepare('SELECT COALESCE(label, term) AS label FROM ignored_words WHERE user_id = ? ORDER BY term'),
    unignore: db.prepare('DELETE FROM ignored_words WHERE user_id = ? AND term = ?'),
    ignoring: db.prepare('SELECT user_id FROM ignored_words WHERE term = ?'),
    watchers: db.prepare('SELECT user_id, label FROM words WHERE term = ? ORDER BY user_id'),
    groups: db.prepare('SELECT id, invite_link FROM groups ORDER BY id'),
    group: db.prepare('SELECT invite_link FROM groups WHERE id = ?'),
    activate: db.prepare('INSERT OR IGNORE INTO groups (id) VALUES (?)'),
    deactivate: db.prepare('DELETE FROM groups WHERE id = ?'),
    saveInvite: db.prepare('UPDATE groups SET invite_link = ? WHERE id = ?'),
  };
}
