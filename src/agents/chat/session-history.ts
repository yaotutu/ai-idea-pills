/**
 * 会话历史管理器
 * 内存缓存 + Zep 持久化，减少远程调用
 */

import { ZepChatMemory, ChatMessage, getZepChatMemory } from './zep-chat-memory.ts';

export interface SessionHistoryOptions {
  maxHistoryLength?: number;  // 最大历史长度
  refreshInterval?: number;   // 刷新间隔（毫秒）
  userId?: string;
}

/**
 * SessionHistory - 会话历史管理
 *
 * 设计理念：
 * - 首次访问从 Zep 加载历史
 * - 后续请求使用内存缓存
 * - 定期刷新（可选）
 * - 异步写入 Zep 持久化
 */
export class SessionHistory {
  private cache: ChatMessage[] = [];
  private zepMemory: ZepChatMemory;
  private userId: string;
  private maxHistoryLength: number;
  private refreshInterval: number;
  private lastRefreshTime: number = 0;
  private loadedFromZep: boolean = false;

  constructor(options: SessionHistoryOptions = {}) {
    this.userId = options.userId || 'default';
    this.maxHistoryLength = options.maxHistoryLength || 20;
    this.refreshInterval = options.refreshInterval || 60000; // 默认 60 秒

    this.zepMemory = getZepChatMemory(this.userId);
  }

  /**
   * 确保已从 Zep 加载历史
   */
  private async ensureLoaded(): Promise<void> {
    if (this.loadedFromZep) {
      // 检查是否需要刷新
      const now = Date.now();
      if (now - this.lastRefreshTime < this.refreshInterval) {
        return;
      }
    }

    // 从 Zep 加载历史
    try {
      const history = await this.zepMemory.getRecentContext(this.maxHistoryLength);
      this.cache = history;
      this.loadedFromZep = true;
      this.lastRefreshTime = Date.now();

      console.log(`[SessionHistory] ✓ 从 Zep 加载 ${history.length} 条历史`);
    } catch (error: any) {
      console.error('[SessionHistory] ✗ 加载历史失败:', error.message);
    }
  }

  /**
   * 添加消息到历史
   */
  async addMessage(message: ChatMessage): Promise<void> {
    await this.ensureLoaded();

    // 添加到内存缓存
    this.cache.push(message);

    // 限制缓存长度
    if (this.cache.length > this.maxHistoryLength) {
      this.cache = this.cache.slice(-this.maxHistoryLength);
    }

    // 异步写入 Zep（不阻塞）
    this.zepMemory.addMessage(message).catch(error => {
      console.error('[SessionHistory] ⚠️  写入 Zep 失败:', error);
    });
  }

  /**
   * 添加交互（用户输入 + 助手响应）
   */
  async addInteraction(userInput: string, assistantResponse: string, metadata?: Record<string, any>): Promise<void> {
    await this.ensureLoaded();

    // 添加到内存缓存
    this.cache.push(
      { role: 'user', content: userInput, metadata },
      { role: 'assistant', content: assistantResponse, metadata }
    );

    // 限制缓存长度
    if (this.cache.length > this.maxHistoryLength) {
      this.cache = this.cache.slice(-this.maxHistoryLength);
    }

    // 异步写入 Zep（不阻塞）
    this.zepMemory.addInteraction(userInput, assistantResponse, metadata).catch(error => {
      console.error('[SessionHistory] ⚠️  写入 Zep 失败:', error);
    });
  }

  /**
   * 获取历史消息
   */
  async getHistory(limit?: number): Promise<ChatMessage[]> {
    await this.ensureLoaded();

    if (limit && limit < this.cache.length) {
      return this.cache.slice(-limit);
    }

    return [...this.cache];
  }

  /**
   * 获取格式化的上下文（用于 LLM）
   */
  async getFormattedContext(limit?: number): Promise<Array<{ role: string; content: string }>> {
    const history = await this.getHistory(limit);

    return history.map(msg => ({
      role: msg.role,
      content: msg.content,
    }));
  }

  /**
   * 搜索历史（使用 Zep 语义搜索）
   */
  async searchHistory(query: string, limit: number = 5): Promise<ChatMessage[]> {
    try {
      const results = await this.zepMemory.searchMemory(query, limit);
      console.log(`[SessionHistory] ✓ 搜索到 ${results.length} 条相关历史`);
      return results;
    } catch (error: any) {
      console.error('[SessionHistory] ✗ 搜索失败:', error.message);
      return [];
    }
  }

  /**
   * 获取会话摘要
   */
  async getSummary(): Promise<string | null> {
    try {
      const summary = await this.zepMemory.getSessionSummary();
      return summary;
    } catch (error: any) {
      console.error('[SessionHistory] ✗ 获取摘要失败:', error.message);
      return null;
    }
  }

  /**
   * 清除历史
   */
  async clear(): Promise<void> {
    this.cache = [];
    this.loadedFromZep = false;
    this.lastRefreshTime = 0;

    try {
      await this.zepMemory.clearHistory();
      console.log('[SessionHistory] ✓ 历史已清除');
    } catch (error: any) {
      console.error('[SessionHistory] ✗ 清除历史失败:', error.message);
    }
  }

  /**
   * 手动刷新（从 Zep 重新加载）
   */
  async refresh(): Promise<void> {
    this.loadedFromZep = false;
    this.lastRefreshTime = 0;
    await this.ensureLoaded();
  }

  /**
   * 获取缓存状态
   */
  getCacheInfo(): { size: number; loaded: boolean; lastRefresh: number } {
    return {
      size: this.cache.length,
      loaded: this.loadedFromZep,
      lastRefresh: this.lastRefreshTime,
    };
  }
}

/**
 * 全局会话历史管理器实例（按 userId 缓存）
 */
const sessionHistoryInstances = new Map<string, SessionHistory>();

export function getSessionHistory(userId: string = 'default', options?: SessionHistoryOptions): SessionHistory {
  if (!sessionHistoryInstances.has(userId)) {
    sessionHistoryInstances.set(
      userId,
      new SessionHistory({ ...options, userId })
    );
  }

  return sessionHistoryInstances.get(userId)!;
}
