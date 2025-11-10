/**
 * Zep Pill 记忆管理器
 * 专门用于记录和管理胶囊操作历史
 */

import { Zep } from '@getzep/zep-cloud';
import { config } from '@/core/config.ts';

export interface PillMemoryRecord {
  operation: 'create' | 'query' | 'update' | 'search';
  pillType: 'location' | 'reminder' | 'link' | 'idea';
  content: string;
  result?: any;
  metadata?: Record<string, any>;
}

/**
 * ZepPillMemory - 胶囊操作历史记忆管理
 */
export class ZepPillMemory {
  private client: Zep | null = null;
  private initialized = false;
  private userId: string;

  constructor(userId: string = config.userId) {
    this.userId = userId;
  }

  /**
   * 延迟初始化 Zep 客户端
   */
  private async ensureInitialized(): Promise<void> {
    if (this.initialized) {
      return;
    }

    console.log('[ZepPill] 🚀 初始化 Pill 记忆系统...');

    try {
      // 检查是否配置了 Zep API Key
      if (!config.zepApiKey) {
        console.warn('[ZepPill] ⚠️  ZEP_API_KEY 未配置，跳过初始化');
        return;
      }

      // 初始化 Zep Cloud 客户端
      this.client = new Zep({
        apiKey: config.zepApiKey,
      });

      // 确保 user 和 thread 存在
      await this.ensureUserAndThread();

      this.initialized = true;
      console.log('[ZepPill] ✓ Pill 记忆系统初始化完成');
    } catch (error: any) {
      console.error('[ZepPill] ✗ 初始化失败:', error.message);
      this.client = null;
    }
  }

  /**
   * 确保 user 和 thread 存在
   */
  private async ensureUserAndThread(): Promise<void> {
    if (!this.client) {
      return;
    }

    try {
      const sessionId = `pill_${this.userId}`;

      // 1. 创建或获取 user
      try {
        await this.client.user.get(this.userId);
        console.log(`[ZepPill] ✓ User 已存在: ${this.userId}`);
      } catch {
        // User 不存在，创建新 user
        await this.client.user.add({
          userId: this.userId,
          email: `${this.userId}@pills.local`,
          metadata: {
            app: 'ai-idea-pills',
            type: 'pill',
            createdAt: new Date().toISOString(),
          },
        });
        console.log(`[ZepPill] ✓ 创建新 user: ${this.userId}`);
      }

      // 2. 创建或获取 session
      try {
        await this.client.memory.getSession(sessionId);
        console.log(`[ZepPill] ✓ Session 已存在: ${sessionId}`);
      } catch {
        // Session 不存在，创建新 session
        await this.client.memory.addSession({
          sessionId,
          userId: this.userId,
          metadata: {
            type: 'pill',
            createdAt: new Date().toISOString(),
          },
        });
        console.log(`[ZepPill] ✓ 创建新 session: ${sessionId}`);
      }
    } catch (error: any) {
      console.error('[ZepPill] ⚠️  创建 user/session 失败:', error.message);
    }
  }

  /**
   * 记录胶囊操作
   */
  async recordOperation(record: PillMemoryRecord): Promise<boolean> {
    await this.ensureInitialized();

    if (!this.client) {
      return false;
    }

    try {
      const sessionId = `pill_${this.userId}`;

      // 构建操作描述
      const operationDesc = this.formatOperationDescription(record);

      await this.client.memory.add(sessionId, {
        messages: [
          {
            role: 'user',
            content: record.content,
            roleType: 'user',
          },
          {
            role: 'assistant',
            content: operationDesc,
            roleType: 'assistant',
            metadata: {
              operation: record.operation,
              pillType: record.pillType,
              timestamp: new Date().toISOString(),
              ...record.metadata,
            },
          },
        ],
      });

      console.log(`[ZepPill] ✓ 记录操作 (${record.operation}/${record.pillType}): ${record.content.slice(0, 50)}...`);
      return true;
    } catch (error: any) {
      console.error('[ZepPill] ✗ 记录操作失败:', error.message);
      return false;
    }
  }

  /**
   * 格式化操作描述
   */
  private formatOperationDescription(record: PillMemoryRecord): string {
    const { operation, pillType, result } = record;

    let desc = `[${operation}/${pillType}] `;

    switch (pillType) {
      case 'location':
        if (operation === 'create' || operation === 'update') {
          desc += `记录物品位置：${result?.item} -> ${result?.location}`;
        } else if (operation === 'query') {
          desc += `查询物品位置：${result?.item} (${result?.location || '未找到'})`;
        }
        break;

      case 'reminder':
        if (operation === 'create') {
          desc += `创建提醒：${result?.event} @ ${result?.time}`;
        } else if (operation === 'query') {
          desc += `查询提醒：${result?.event || ''}`;
        }
        break;

      case 'link':
        desc += `保存链接：${result?.url || ''}`;
        break;

      case 'idea':
        desc += `记录想法：${result?.summary || ''}`;
        break;
    }

    return desc;
  }

  /**
   * 搜索胶囊操作历史（用于物品查询的语义兜底）
   */
  async searchOperations(query: string, limit: number = 5): Promise<Array<{ content: string; metadata?: any }>> {
    await this.ensureInitialized();

    if (!this.client) {
      return [];
    }

    try {
      const sessionId = `pill_${this.userId}`;

      // 使用 Zep 的语义搜索
      const results = await this.client.memory.searchSessions({
        text: query,
        sessionIds: [sessionId],
        limit,
      });

      const operations: Array<{ content: string; metadata?: any }> = [];

      if (results && results.results) {
        for (const result of results.results) {
          if (result.message) {
            operations.push({
              content: result.message.content,
              metadata: result.message.metadata || {},
            });
          }
        }
      }

      console.log(`[ZepPill] ✓ 搜索到 ${operations.length} 条相关操作`);
      return operations;
    } catch (error: any) {
      console.error('[ZepPill] ✗ 搜索失败:', error.message);
      return [];
    }
  }

  /**
   * 获取最近的操作记录
   */
  async getRecentOperations(limit: number = 10): Promise<Array<{ content: string; metadata?: any }>> {
    await this.ensureInitialized();

    if (!this.client) {
      return [];
    }

    try {
      const sessionId = `pill_${this.userId}`;

      const memory = await this.client.memory.get(sessionId);

      if (!memory || !memory.messages) {
        return [];
      }

      const operations: Array<{ content: string; metadata?: any }> = [];

      // 获取最近的 N 条消息（仅 assistant 角色，因为它包含操作结果）
      const recentMessages = memory.messages
        .filter(msg => msg.role === 'assistant')
        .slice(-limit);

      for (const msg of recentMessages) {
        operations.push({
          content: msg.content,
          metadata: msg.metadata || {},
        });
      }

      console.log(`[ZepPill] ✓ 获取最近 ${operations.length} 条操作`);
      return operations;
    } catch (error: any) {
      console.error('[ZepPill] ✗ 获取操作记录失败:', error.message);
      return [];
    }
  }

  /**
   * 清除操作历史
   */
  async clearHistory(): Promise<boolean> {
    await this.ensureInitialized();

    if (!this.client) {
      return false;
    }

    try {
      const sessionId = `pill_${this.userId}`;

      await this.client.memory.deleteSession(sessionId);

      // 重新创建 session
      await this.client.memory.addSession({
        sessionId,
        userId: this.userId,
        metadata: {
          type: 'pill',
          createdAt: new Date().toISOString(),
        },
      });

      console.log('[ZepPill] ✓ 操作历史已清除');
      return true;
    } catch (error: any) {
      console.error('[ZepPill] ✗ 清除历史失败:', error.message);
      return false;
    }
  }
}

/**
 * 全局单例
 */
let zepPillMemoryInstance: ZepPillMemory | null = null;

export function getZepPillMemory(userId?: string): ZepPillMemory {
  if (!zepPillMemoryInstance) {
    zepPillMemoryInstance = new ZepPillMemory(userId);
  }
  return zepPillMemoryInstance;
}
