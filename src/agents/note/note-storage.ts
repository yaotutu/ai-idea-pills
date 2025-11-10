/**
 * 笔记存储工具（Bun SQLite 版本）
 * 管理笔记的基础 CRUD 操作
 */

import { Database } from 'bun:sqlite';
import { config } from '@/core/config.ts';
import { initializeDatabaseSchema } from '@/core/database-schema.ts';

export interface Note {
  id: string;
  user_id: string;
  content: string;
  title?: string;
  summary?: string;
  tags?: string[];
  metadata?: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface CreateNoteInput {
  content: string;
  userId: string;
  title?: string;
  tags?: string[];
  metadata?: Record<string, any>;
}

export class NoteStorage {
  private db: Database;

  constructor() {
    const dbPath = `${config.dataDir}/pills.db`;
    this.db = new Database(dbPath);
    initializeDatabaseSchema(this.db);
    console.log('[NoteStorage] ✓ 初始化完成');
  }

  /**
   * 创建笔记
   */
  createNote(input: CreateNoteInput): Note {
    const id = `note_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const now = new Date().toISOString();
    const tags = input.tags || [];
    const metadata = input.metadata || {};

    const stmt = this.db.prepare(`
      INSERT INTO notes (id, user_id, content, title, summary, tags, metadata, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      id,
      input.userId,
      input.content,
      input.title || null,
      null,
      JSON.stringify(tags),
      JSON.stringify(metadata),
      now,
      now
    );

    console.log(`[NoteStorage] ✓ 笔记创建成功: ${id}`);

    return {
      id,
      user_id: input.userId,
      content: input.content,
      title: input.title,
      tags,
      metadata,
      created_at: now,
      updated_at: now,
    };
  }

  /**
   * 获取单个笔记
   */
  getNoteById(noteId: string): Note | null {
    const stmt = this.db.prepare('SELECT * FROM notes WHERE id = ?');
    const row = stmt.get(noteId) as any;
    return row ? this.rowToNote(row) : null;
  }

  /**
   * 列出笔记
   */
  listNotes(userId: string, limit = 20): Note[] {
    const stmt = this.db.prepare(`
      SELECT * FROM notes
      WHERE user_id = ?
      ORDER BY created_at DESC
      LIMIT ?
    `);
    const rows = stmt.all(userId, limit) as any[];
    return rows.map((row) => this.rowToNote(row));
  }

  /**
   * 搜索笔记（FTS5）
   */
  searchNotes(userId: string, query: string, limit = 10): Note[] {
    const stmt = this.db.prepare(`
      SELECT notes.*
      FROM notes
      JOIN notes_fts ON notes.id = notes_fts.rowid
      WHERE notes.user_id = ? AND notes_fts MATCH ?
      ORDER BY notes.created_at DESC
      LIMIT ?
    `);
    const rows = stmt.all(userId, query, limit) as any[];
    return rows.map((row) => this.rowToNote(row));
  }

  /**
   * 删除笔记
   */
  deleteNote(noteId: string): boolean {
    const stmt = this.db.prepare('DELETE FROM notes WHERE id = ?');
    const result = stmt.run(noteId);
    return result.changes > 0;
  }

  /**
   * 将数据库行转换为 Note 对象
   */
  private rowToNote(row: any): Note {
    return {
      id: row.id,
      user_id: row.user_id,
      content: row.content,
      title: row.title || undefined,
      summary: row.summary || undefined,
      tags: row.tags ? JSON.parse(row.tags) : [],
      metadata: row.metadata ? JSON.parse(row.metadata) : {},
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  }
}

export const noteStorage = new NoteStorage();
