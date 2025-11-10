/**
 * 数据库 Schema 定义
 * 包括所有表的创建和索引
 */

import { Database } from 'bun:sqlite';

/**
 * 初始化数据库 Schema
 */
export function initializeDatabaseSchema(db: Database): void {
  // 1. Pills 表（已存在，保持不变）
  db.exec(`
    CREATE TABLE IF NOT EXISTS pills (
      id TEXT PRIMARY KEY,
      content TEXT NOT NULL,
      pill_type TEXT,
      status TEXT NOT NULL,
      user_id TEXT NOT NULL,
      processed_data TEXT,
      error_message TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);

  db.exec(`CREATE INDEX IF NOT EXISTS idx_pills_user_id ON pills(user_id)`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_pills_type ON pills(pill_type)`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_pills_status ON pills(status)`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_pills_created_at ON pills(created_at)`);

  // 2. FTS5 全文搜索（Pills）
  db.exec(`
    CREATE VIRTUAL TABLE IF NOT EXISTS pills_fts USING fts5(
      id, content, pill_type, processed_data
    )
  `);

  // 3. Items 表（物品位置）
  db.exec(`
    CREATE TABLE IF NOT EXISTS items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item TEXT NOT NULL,
      location TEXT NOT NULL,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(item, user_id)
    )
  `);

  db.exec(`CREATE INDEX IF NOT EXISTS idx_items_item ON items(item)`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_items_user_id ON items(user_id)`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_items_updated_at ON items(updated_at)`);

  // 4. FTS5 全文搜索（Items）
  db.exec(`
    CREATE VIRTUAL TABLE IF NOT EXISTS items_fts USING fts5(
      id, item, location
    )
  `);

  // 5. Item Aliases 表（物品别名）
  db.exec(`
    CREATE TABLE IF NOT EXISTS item_aliases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item TEXT NOT NULL,
      alias TEXT NOT NULL,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(item, alias, user_id)
    )
  `);

  db.exec(`CREATE INDEX IF NOT EXISTS idx_item_aliases_item ON item_aliases(item)`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_item_aliases_alias ON item_aliases(alias)`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_item_aliases_user_id ON item_aliases(user_id)`);

  // 6. Item History 表（物品历史记录）
  db.exec(`
    CREATE TABLE IF NOT EXISTS item_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item TEXT NOT NULL,
      old_location TEXT,
      new_location TEXT NOT NULL,
      action TEXT NOT NULL,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL
    )
  `);

  db.exec(`CREATE INDEX IF NOT EXISTS idx_item_history_item ON item_history(item)`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_item_history_user_id ON item_history(user_id)`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_item_history_created_at ON item_history(created_at)`);

  // 7. Reminders 表（提醒）
  db.exec(`
    CREATE TABLE IF NOT EXISTS reminders (
      id TEXT PRIMARY KEY,
      event TEXT NOT NULL,
      time TEXT NOT NULL,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL
    )
  `);

  db.exec(`CREATE INDEX IF NOT EXISTS idx_reminders_user_id ON reminders(user_id)`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_reminders_time ON reminders(time)`);

  // 8. Notes 表（笔记）
  db.exec(`
    CREATE TABLE IF NOT EXISTS notes (
      id TEXT PRIMARY KEY,
      title TEXT,
      content TEXT NOT NULL,
      summary TEXT,
      note_type TEXT,
      tags TEXT,
      metadata TEXT,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);

  db.exec(`CREATE INDEX IF NOT EXISTS idx_notes_user_id ON notes(user_id)`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_notes_type ON notes(note_type)`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_notes_created_at ON notes(created_at)`);

  // 9. FTS5 全文搜索（Notes）
  db.exec(`
    CREATE VIRTUAL TABLE IF NOT EXISTS notes_fts USING fts5(
      id, title, content, tags
    )
  `);

  console.log('✅ 数据库 Schema 初始化完成');
}

/**
 * 获取所有表的统计信息
 */
export function getDatabaseStats(db: Database): Record<string, number> {
  const stats: Record<string, number> = {};

  const tables = [
    'pills',
    'items',
    'item_aliases',
    'item_history',
    'reminders',
    'notes',
  ];

  for (const table of tables) {
    try {
      const result = db.prepare(`SELECT COUNT(*) as count FROM ${table}`).get() as { count: number };
      stats[table] = result.count;
    } catch {
      stats[table] = 0;
    }
  }

  return stats;
}
