import { Database } from 'bun:sqlite';
import { existsSync, mkdirSync } from 'fs';
import { dirname } from 'path';
import type { Pill, PillType, PillStatus } from './types.ts';
import { rowToPill, pillToRow } from './pill-model.ts';
import { config } from './config.ts';

/**
 * SQLite 数据库管理器
 */
export class PillDatabase {
  private db: Database;
  private dbPath: string;

  constructor(dataDir: string = config.dataDir) {
    // 确保数据目录存在
    const sqliteDir = `${dataDir}/sqlite`;
    if (!existsSync(sqliteDir)) {
      mkdirSync(sqliteDir, { recursive: true });
    }

    this.dbPath = `${sqliteDir}/pills.db`;
    this.db = new Database(this.dbPath);

    // 启用 WAL 模式（Write-Ahead Logging）支持并发
    this.db.exec('PRAGMA journal_mode = WAL');
    this.db.exec('PRAGMA foreign_keys = ON');

    // 初始化表
    this.initTables();

    console.log(`✅ SQLite 数据库初始化成功: ${this.dbPath}`);
  }

  /**
   * 初始化数据库表
   */
  private initTables(): void {
    // 创建 pills 表
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS pills (
        id TEXT PRIMARY KEY,
        content TEXT NOT NULL,
        pill_type TEXT NOT NULL CHECK(pill_type IN ('location', 'reminder', 'idea', 'link')),
        status TEXT NOT NULL CHECK(status IN ('processed', 'pending', 'failed')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        user_id TEXT NOT NULL,
        processed_data TEXT,
        error_message TEXT
      )
    `);

    // 创建索引
    this.db.exec('CREATE INDEX IF NOT EXISTS idx_pills_type ON pills(pill_type)');
    this.db.exec('CREATE INDEX IF NOT EXISTS idx_pills_status ON pills(status)');
    this.db.exec('CREATE INDEX IF NOT EXISTS idx_pills_created_at ON pills(created_at)');
    this.db.exec('CREATE INDEX IF NOT EXISTS idx_pills_user_id ON pills(user_id)');

    // 创建 FTS5 全文搜索表
    this.db.exec(`
      CREATE VIRTUAL TABLE IF NOT EXISTS pills_fts USING fts5(
        content,
        content='pills',
        content_rowid='rowid',
        tokenize='porter unicode61'
      )
    `);

    // 创建触发器：自动同步全文搜索索引
    this.db.exec(`
      CREATE TRIGGER IF NOT EXISTS pills_ai AFTER INSERT ON pills BEGIN
        INSERT INTO pills_fts(rowid, content) VALUES (new.rowid, new.content);
      END
    `);

    this.db.exec(`
      CREATE TRIGGER IF NOT EXISTS pills_ad AFTER DELETE ON pills BEGIN
        INSERT INTO pills_fts(pills_fts, rowid, content) VALUES('delete', old.rowid, old.content);
      END
    `);

    this.db.exec(`
      CREATE TRIGGER IF NOT EXISTS pills_au AFTER UPDATE ON pills BEGIN
        INSERT INTO pills_fts(pills_fts, rowid, content) VALUES('delete', old.rowid, old.content);
        INSERT INTO pills_fts(rowid, content) VALUES (new.rowid, new.content);
      END
    `);
  }

  /**
   * 创建 Pill
   */
  create(pill: Pill): void {
    const row = pillToRow(pill);

    const stmt = this.db.prepare(`
      INSERT INTO pills (id, content, pill_type, status, created_at, updated_at, user_id, processed_data, error_message)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      row.id,
      row.content,
      row.pill_type,
      row.status,
      row.created_at,
      row.updated_at,
      row.user_id,
      row.processed_data,
      row.error_message
    );
  }

  /**
   * 根据 ID 获取 Pill
   */
  getById(id: string): Pill | null {
    const stmt = this.db.prepare('SELECT * FROM pills WHERE id = ?');
    const row = stmt.get(id);

    return row ? rowToPill(row) : null;
  }

  /**
   * 更新 Pill
   */
  update(pill: Pill): void {
    const row = pillToRow(pill);

    const stmt = this.db.prepare(`
      UPDATE pills
      SET content = ?,
          pill_type = ?,
          status = ?,
          updated_at = ?,
          processed_data = ?,
          error_message = ?
      WHERE id = ?
    `);

    stmt.run(
      row.content,
      row.pill_type,
      row.status,
      row.updated_at,
      row.processed_data,
      row.error_message,
      row.id
    );
  }

  /**
   * 删除 Pill
   */
  delete(id: string): void {
    const stmt = this.db.prepare('DELETE FROM pills WHERE id = ?');
    stmt.run(id);
  }

  /**
   * 列表查询（分页）
   */
  list(params: {
    userId: string;
    limit?: number;
    offset?: number;
    pillType?: PillType;
    status?: PillStatus;
  }): Pill[] {
    const { userId, limit = 20, offset = 0, pillType, status } = params;

    let query = 'SELECT * FROM pills WHERE user_id = ?';
    const args: any[] = [userId];

    if (pillType) {
      query += ' AND pill_type = ?';
      args.push(pillType);
    }

    if (status) {
      query += ' AND status = ?';
      args.push(status);
    }

    query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
    args.push(limit, offset);

    const stmt = this.db.prepare(query);
    const rows = stmt.all(...args);

    return rows.map(rowToPill);
  }

  /**
   * 计数
   */
  count(params: {
    userId: string;
    pillType?: PillType;
    status?: PillStatus;
  }): number {
    const { userId, pillType, status } = params;

    let query = 'SELECT COUNT(*) as count FROM pills WHERE user_id = ?';
    const args: any[] = [userId];

    if (pillType) {
      query += ' AND pill_type = ?';
      args.push(pillType);
    }

    if (status) {
      query += ' AND status = ?';
      args.push(status);
    }

    const stmt = this.db.prepare(query);
    const result = stmt.get(...args) as any;

    return result.count;
  }

  /**
   * 精确搜索（使用 FTS5）
   */
  searchExact(params: {
    userId: string;
    query: string;
    limit?: number;
    offset?: number;
    pillType?: PillType;
  }): Pill[] {
    const { userId, query, limit = 20, offset = 0, pillType } = params;

    // 构建 FTS5 查询
    let sql = `
      SELECT p.* FROM pills p
      INNER JOIN pills_fts ON p.rowid = pills_fts.rowid
      WHERE pills_fts MATCH ? AND p.user_id = ?
    `;

    const args: any[] = [query, userId];

    if (pillType) {
      sql += ' AND p.pill_type = ?';
      args.push(pillType);
    }

    sql += ' ORDER BY p.created_at DESC LIMIT ? OFFSET ?';
    args.push(limit, offset);

    const stmt = this.db.prepare(sql);
    const rows = stmt.all(...args);

    return rows.map(rowToPill);
  }

  /**
   * 根据时间范围查询
   */
  listByDateRange(params: {
    userId: string;
    dateFrom?: string;
    dateTo?: string;
    limit?: number;
    offset?: number;
  }): Pill[] {
    const { userId, dateFrom, dateTo, limit = 20, offset = 0 } = params;

    let query = 'SELECT * FROM pills WHERE user_id = ?';
    const args: any[] = [userId];

    if (dateFrom) {
      query += ' AND created_at >= ?';
      args.push(dateFrom);
    }

    if (dateTo) {
      query += ' AND created_at <= ?';
      args.push(dateTo);
    }

    query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
    args.push(limit, offset);

    const stmt = this.db.prepare(query);
    const rows = stmt.all(...args);

    return rows.map(rowToPill);
  }

  /**
   * 关闭数据库连接
   */
  close(): void {
    this.db.close();
  }
}

/**
 * 全局数据库实例
 */
export const pillDb = new PillDatabase();
