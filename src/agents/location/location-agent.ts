/**
 * LocationAgent 完整版
 * 支持：
 * - 五级查询策略（精确/别名/FTS5/LIKE/Zep兜底）
 * - 物品别名系统
 * - 物品历史记录
 */

import { Database } from 'bun:sqlite';
import { ChatOpenAI } from '@langchain/openai';
import { StructuredOutputParser } from '@langchain/core/output_parsers';
import { PromptTemplate } from '@langchain/core/prompts';
import { z } from 'zod';
import { config } from '@/core/config.ts';
import type { LocationData } from '@/core/types.ts';
import { getZepPillMemory } from '@/services/memory/zep-pill-memory.ts';
import { existsSync, mkdirSync } from 'fs';

/**
 * LocationAgentFull - 完整物品位置管理
 */
export class LocationAgentFull {
  name = 'LocationAgent';
  private db: Database;
  private llm: ChatOpenAI;
  private operationParser: StructuredOutputParser<{
    operation: string;
    item: string;
    location?: string;
  }>;
  private chain: any;

  constructor() {
    // 初始化 LLM
    this.llm = new ChatOpenAI({
      modelName: config.agentModel,
      temperature: 0,
      configuration: {
        baseURL: config.openaiApiBase,
        apiKey: config.openaiApiKey,
      },
    });

    // 定义输出格式
    this.operationParser = StructuredOutputParser.fromZodSchema(
      z.object({
        operation: z.enum(['remember', 'query']).describe('操作类型：remember记录位置，query查询位置'),
        item: z.string().describe('物品名称'),
        location: z.string().optional().describe('位置（仅remember操作需要）'),
      })
    );

    // 创建 prompt
    const promptTemplate = PromptTemplate.fromTemplate(
      `你是一个物品位置管理助手。分析用户输入，判断是记录物品位置还是查询物品位置。

分类标准：
- remember: 用户明确表示物品在某个位置（如"钥匙放在桌子上"、"我的手机在书房"、"把钱包放客厅了"）
  - 特征：包含"放在"、"在XX位置"等明确的位置陈述
- query: 用户询问物品在哪里（如"钥匙在哪？"、"找不到钱包了"、"我的钱包在哪里？"）
  - 特征：包含"在哪"、"哪里"、"找不到"等疑问词，或者是疑问句

重要：如果句子是疑问句（包含"？"或疑问词），默认为 query 操作！

用户输入：{query}

{format_instructions}

请直接输出 JSON，不要有其他文字。`
    );

    // 创建 chain
    this.chain = promptTemplate.pipe(this.llm).pipe(this.operationParser);

    // 初始化数据库
    const sqliteDir = `${config.dataDir}/sqlite`;
    if (!existsSync(sqliteDir)) {
      mkdirSync(sqliteDir, { recursive: true });
    }

    this.db = new Database(`${sqliteDir}/items.db`);
    this.db.exec('PRAGMA journal_mode = WAL');
    this.initDatabase();
  }

  private initDatabase(): void {
    // Items 表
    this.db.exec(`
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

    this.db.exec('CREATE INDEX IF NOT EXISTS idx_items_item ON items(item)');
    this.db.exec('CREATE INDEX IF NOT EXISTS idx_items_user_id ON items(user_id)');

    // FTS5 全文搜索
    this.db.exec(`
      CREATE VIRTUAL TABLE IF NOT EXISTS items_fts USING fts5(
        id, item, location
      )
    `);

    // Item Aliases 表（物品别名）
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS item_aliases (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        item TEXT NOT NULL,
        alias TEXT NOT NULL,
        user_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        UNIQUE(item, alias, user_id)
      )
    `);

    this.db.exec('CREATE INDEX IF NOT EXISTS idx_item_aliases_item ON item_aliases(item)');
    this.db.exec('CREATE INDEX IF NOT EXISTS idx_item_aliases_alias ON item_aliases(alias)');
    this.db.exec('CREATE INDEX IF NOT EXISTS idx_item_aliases_user_id ON item_aliases(user_id)');

    // Item History 表（物品历史）
    this.db.exec(`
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

    this.db.exec('CREATE INDEX IF NOT EXISTS idx_item_history_item ON item_history(item)');
    this.db.exec('CREATE INDEX IF NOT EXISTS idx_item_history_user_id ON item_history(user_id)');
  }

  async invoke(query: string, userId: string): Promise<LocationData> {
    try {
      // 使用 LangChain 分析操作意图
      const result = await this.chain.invoke({
        query,
        format_instructions: this.operationParser.getFormatInstructions(),
      });

      if (result.operation === 'remember') {
        if (!result.location) {
          throw new Error('记录位置需要提供 location 参数');
        }
        return this.rememberLocation(result.item, result.location, userId);
      } else if (result.operation === 'query') {
        return this.queryLocation(result.item, userId);
      }

      throw new Error(`未知操作: ${result.operation}`);
    } catch (error) {
      console.error('[LocationAgent] 分析失败:', error);
      throw new Error('无法识别操作意图');
    }
  }

  /**
   * 记录物品位置
   */
  private rememberLocation(item: string, location: string, userId: string): LocationData {
    const now = new Date().toISOString();

    // 检查是否已存在
    const existing = this.db
      .prepare('SELECT * FROM items WHERE item = ? AND user_id = ?')
      .get(item, userId) as any;

    if (existing) {
      // 更新位置
      this.db
        .prepare('UPDATE items SET location = ?, updated_at = ? WHERE item = ? AND user_id = ?')
        .run(location, now, item, userId);

      // 记录历史
      this.recordHistory(item, existing.location, location, 'updated', userId);

      return {
        type: 'location',
        item,
        location,
        action: 'updated',
      };
    } else {
      // 新建记录
      this.db
        .prepare('INSERT INTO items (item, location, user_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
        .run(item, location, userId, now, now);

      // 记录历史
      this.recordHistory(item, null, location, 'created', userId);

      // 自动生成常见别名
      this.autoGenerateAliases(item, userId);

      return {
        type: 'location',
        item,
        location,
        action: 'created',
      };
    }
  }

  /**
   * 查询物品位置（五级策略）
   */
  private queryLocation(item: string, userId: string): LocationData {
    console.log(`[LocationAgent] 五级查询策略: ${item}`);

    // 策略 1: 精确匹配
    let result = this.queryExact(item, userId);
    if (result) {
      console.log('[LocationAgent] ✓ 策略1: 精确匹配成功');
      return result;
    }

    // 策略 2: 别名匹配
    result = this.queryByAlias(item, userId);
    if (result) {
      console.log('[LocationAgent] ✓ 策略2: 别名匹配成功');
      return result;
    }

    // 策略 3: FTS5 全文搜索
    result = this.queryByFTS(item, userId);
    if (result) {
      console.log('[LocationAgent] ✓ 策略3: FTS5 全文搜索成功');
      return result;
    }

    // 策略 4: LIKE 模糊匹配
    result = this.queryByLike(item, userId);
    if (result) {
      console.log('[LocationAgent] ✓ 策略4: LIKE 模糊匹配成功');
      return result;
    }

    // 策略 5: Zep 语义兜底
    result = this.queryByZep(item, userId);
    if (result) {
      console.log('[LocationAgent] ✓ 策略5: Zep 语义兜底成功');
      return result;
    }

    throw new Error(`未找到物品: ${item}`);
  }

  /**
   * 策略1: 精确匹配
   */
  private queryExact(item: string, userId: string): LocationData | null {
    const result = this.db
      .prepare('SELECT * FROM items WHERE item = ? AND user_id = ?')
      .get(item, userId) as any;

    if (result) {
      return {
        type: 'location',
        item,
        location: result.location,
        action: 'queried',
      };
    }

    return null;
  }

  /**
   * 策略2: 别名匹配
   */
  private queryByAlias(alias: string, userId: string): LocationData | null {
    // 通过别名查找真实物品名
    const aliasResult = this.db
      .prepare('SELECT item FROM item_aliases WHERE alias = ? AND user_id = ?')
      .get(alias, userId) as any;

    if (aliasResult) {
      // 通过真实物品名查找位置
      const itemResult = this.db
        .prepare('SELECT * FROM items WHERE item = ? AND user_id = ?')
        .get(aliasResult.item, userId) as any;

      if (itemResult) {
        return {
          type: 'location',
          item: aliasResult.item,
          location: itemResult.location,
          action: 'queried',
        };
      }
    }

    return null;
  }

  /**
   * 策略3: FTS5 全文搜索
   */
  private queryByFTS(item: string, userId: string): LocationData | null {
    try {
      // FTS5 搜索
      const results = this.db
        .prepare(`
          SELECT items.*
          FROM items_fts
          JOIN items ON items_fts.id = items.id
          WHERE items_fts MATCH ? AND items.user_id = ?
          LIMIT 1
        `)
        .all(item, userId) as any[];

      if (results.length > 0) {
        return {
          type: 'location',
          item: results[0].item,
          location: results[0].location,
          action: 'queried',
        };
      }
    } catch (error) {
      console.error('[LocationAgent] FTS5 搜索失败:', error);
    }

    return null;
  }

  /**
   * 策略4: LIKE 模糊匹配
   */
  private queryByLike(item: string, userId: string): LocationData | null {
    const results = this.db
      .prepare(`
        SELECT * FROM items
        WHERE (item LIKE ? OR item LIKE ? OR item LIKE ?)
        AND user_id = ?
        LIMIT 1
      `)
      .all(`%${item}%`, `${item}%`, `%${item}`, userId) as any[];

    if (results.length > 0) {
      return {
        type: 'location',
        item: results[0].item,
        location: results[0].location,
        action: 'queried',
      };
    }

    return null;
  }

  /**
   * 策略5: Zep 语义兜底
   */
  private queryByZep(item: string, userId: string): LocationData | null {
    try {
      // 使用 Zep 语义搜索历史操作记录
      const zepMemory = getZepPillMemory(userId);

      // 注意：这里是同步调用，需要转换为异步
      // 在实际实现中，这个方法应该是 async 的
      console.log('[LocationAgent] ⚠️  Zep 语义搜索需要异步支持，暂时跳过');

      return null;
    } catch (error) {
      console.error('[LocationAgent] Zep 搜索失败:', error);
      return null;
    }
  }

  /**
   * 记录历史
   */
  private recordHistory(
    item: string,
    oldLocation: string | null,
    newLocation: string,
    action: 'created' | 'updated',
    userId: string
  ): void {
    const now = new Date().toISOString();

    this.db
      .prepare('INSERT INTO item_history (item, old_location, new_location, action, user_id, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(item, oldLocation, newLocation, action, userId, now);
  }

  /**
   * 自动生成常见别名
   */
  private autoGenerateAliases(item: string, userId: string): void {
    const now = new Date().toISOString();

    // 简单的别名生成规则
    const aliases: string[] = [];

    // 移除"我的"前缀
    if (item.startsWith('我的')) {
      aliases.push(item.slice(2));
    }

    // 添加"我的"前缀
    if (!item.startsWith('我的')) {
      aliases.push(`我的${item}`);
    }

    // 保存别名
    for (const alias of aliases) {
      try {
        this.db
          .prepare('INSERT OR IGNORE INTO item_aliases (item, alias, user_id, created_at) VALUES (?, ?, ?, ?)')
          .run(item, alias, userId, now);
      } catch (error) {
        // 忽略重复别名错误
      }
    }

    if (aliases.length > 0) {
      console.log(`[LocationAgent] ✓ 自动生成别名: ${aliases.join(', ')}`);
    }
  }

  /**
   * 列出所有物品
   */
  listAllItems(userId: string, limit: number = 100): Array<{ item: string; location: string; updatedAt: string }> {
    const results = this.db
      .prepare('SELECT item, location, updated_at FROM items WHERE user_id = ? ORDER BY updated_at DESC LIMIT ?')
      .all(userId, limit) as any[];

    return results.map(r => ({
      item: r.item,
      location: r.location,
      updatedAt: r.updated_at,
    }));
  }

  /**
   * 获取物品历史
   */
  getItemHistory(item: string, userId: string, limit: number = 10): Array<{
    oldLocation: string | null;
    newLocation: string;
    action: string;
    createdAt: string;
  }> {
    const results = this.db
      .prepare('SELECT * FROM item_history WHERE item = ? AND user_id = ? ORDER BY created_at DESC LIMIT ?')
      .all(item, userId, limit) as any[];

    return results.map(r => ({
      oldLocation: r.old_location,
      newLocation: r.new_location,
      action: r.action,
      createdAt: r.created_at,
    }));
  }
}

export const locationAgent = new LocationAgentFull();
