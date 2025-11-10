/**
 * Zep Chat 记忆管理器
 * 专门用于记录和管理对话历史
 */

import { Zep } from '@getzep/zep-cloud';
import { config } from '@/core/config.ts';

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  metadata?: Record<string, any>;
}

/**
 * ZepChatMemory - 对话历史记忆管理
 */
export class ZepChatMemory {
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

    console.log('[ZepChat] 🚀 初始化 Chat 记忆系统...');

    try {
      // 检查是否配置了 Zep API Key
      if (!config.zepApiKey) {
        console.warn('[ZepChat] ⚠️  ZEP_API_KEY 未配置，跳过初始化');
        return;
      }

      // 初始化 Zep Cloud 客户端
      this.client = new Zep({
        apiKey: config.zepApiKey,
      });

      // 确保 user 和 thread 存在
      await this.ensureUserAndThread();

      this.initialized = true;
      console.log('[ZepChat] ✓ Chat 记忆系统初始化完成');
    } catch (error: any) {
      console.error('[ZepChat] ✗ 初始化失败:', error.message);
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
      const sessionId = `chat_${this.userId}`;

      // 1. 创建或获取 user
      try {
        await this.client.user.get(this.userId);
        console.log(`[ZepChat] ✓ User 已存在: ${this.userId}`);
      } catch {
        // User 不存在，创建新 user
        await this.client.user.add({
          userId: this.userId,
          email: `${this.userId}@pills.local`,
          metadata: {
            app: 'ai-idea-pills',
            type: 'chat',
            createdAt: new Date().toISOString(),
          },
        });
        console.log(`[ZepChat] ✓ 创建新 user: ${this.userId}`);
      }

      // 2. 创建或获取 session
      try {
        await this.client.memory.getSession(sessionId);
        console.log(`[ZepChat] ✓ Session 已存在: ${sessionId}`);
      } catch {
        // Session 不存在，创建新 session
        await this.client.memory.addSession({
          sessionId,
          userId: this.userId,
          metadata: {
            type: 'chat',
            createdAt: new Date().toISOString(),
          },
        });
        console.log(`[ZepChat] ✓ 创建新 session: ${sessionId}`);
      }
    } catch (error: any) {
      console.error('[ZepChat] ⚠️  创建 user/session 失败:', error.message);
    }
  }

  /**
   * 添加单条消息
   */
  async addMessage(message: ChatMessage): Promise<boolean> {
    await this.ensureInitialized();

    if (!this.client) {
      return false;
    }

    try {
      const sessionId = `chat_${this.userId}`;

      await this.client.memory.add(sessionId, {
        messages: [
          {
            role: message.role,
            content: message.content,
            roleType: message.role === 'user' ? 'user' : 'assistant',
          },
        ],
      });

      console.log(`[ZepChat] ✓ 记录消息 (${message.role}): ${message.content.slice(0, 50)}...`);
      return true;
    } catch (error: any) {
      console.error('[ZepChat] ✗ 添加消息失败:', error.message);
      return false;
    }
  }

  /**
   * 添加完整交互（用户输入 + 助手响应）
   */
  async addInteraction(userInput: string, assistantResponse: string, metadata?: Record<string, any>): Promise<boolean> {
    await this.ensureInitialized();

    if (!this.client) {
      return false;
    }

    try {
      const sessionId = `chat_${this.userId}`;

      await this.client.memory.add(sessionId, {
        messages: [
          {
            role: 'user',
            content: userInput,
            roleType: 'user',
          },
          {
            role: 'assistant',
            content: assistantResponse,
            roleType: 'assistant',
          },
        ],
      });

      console.log(`[ZepChat] ✓ 记录交互: ${userInput.slice(0, 30)}... -> ${assistantResponse.slice(0, 30)}...`);
      return true;
    } catch (error: any) {
      console.error('[ZepChat] ✗ 记录交互失败:', error.message);
      return false;
    }
  }

  /**
   * 搜索历史对话
   */
  async searchMemory(query: string, limit: number = 5): Promise<ChatMessage[]> {
    await this.ensureInitialized();

    if (!this.client) {
      return [];
    }

    try {
      const sessionId = `chat_${this.userId}`;

      // 使用 Zep 的语义搜索
      const results = await this.client.memory.searchSessions({
        text: query,
        sessionIds: [sessionId],
        limit,
      });

      const messages: ChatMessage[] = [];

      if (results && results.results) {
        for (const result of results.results) {
          if (result.message) {
            messages.push({
              role: result.message.role === 'user' ? 'user' : 'assistant',
              content: result.message.content,
              metadata: result.message.metadata || {},
            });
          }
        }
      }

      console.log(`[ZepChat] ✓ 搜索到 ${messages.length} 条相关对话`);
      return messages;
    } catch (error: any) {
      console.error('[ZepChat] ✗ 搜索失败:', error.message);
      return [];
    }
  }

  /**
   * 获取最近的上下文
   */
  async getRecentContext(limit: number = 10): Promise<ChatMessage[]> {
    await this.ensureInitialized();

    if (!this.client) {
      return [];
    }

    try {
      const sessionId = `chat_${this.userId}`;

      const memory = await this.client.memory.get(sessionId);

      if (!memory || !memory.messages) {
        return [];
      }

      const messages: ChatMessage[] = [];

      // 获取最近的 N 条消息
      const recentMessages = memory.messages.slice(-limit);

      for (const msg of recentMessages) {
        messages.push({
          role: msg.role === 'user' ? 'user' : 'assistant',
          content: msg.content,
          metadata: msg.metadata || {},
        });
      }

      console.log(`[ZepChat] ✓ 获取最近 ${messages.length} 条上下文`);
      return messages;
    } catch (error: any) {
      console.error('[ZepChat] ✗ 获取上下文失败:', error.message);
      return [];
    }
  }

  /**
   * 获取会话摘要
   */
  async getSessionSummary(): Promise<string | null> {
    await this.ensureInitialized();

    if (!this.client) {
      return null;
    }

    try {
      const sessionId = `chat_${this.userId}`;

      const memory = await this.client.memory.get(sessionId);

      if (memory && memory.summary) {
        console.log(`[ZepChat] ✓ 获取会话摘要: ${memory.summary.slice(0, 100)}...`);
        return memory.summary;
      }

      return null;
    } catch (error: any) {
      console.error('[ZepChat] ✗ 获取摘要失败:', error.message);
      return null;
    }
  }

  /**
   * 清除会话历史
   */
  async clearHistory(): Promise<boolean> {
    await this.ensureInitialized();

    if (!this.client) {
      return false;
    }

    try {
      const sessionId = `chat_${this.userId}`;

      await this.client.memory.deleteSession(sessionId);

      // 重新创建 session
      await this.client.memory.addSession({
        sessionId,
        userId: this.userId,
        metadata: {
          type: 'chat',
          createdAt: new Date().toISOString(),
        },
      });

      console.log('[ZepChat] ✓ 会话历史已清除');
      return true;
    } catch (error: any) {
      console.error('[ZepChat] ✗ 清除历史失败:', error.message);
      return false;
    }
  }
}

/**
 * 全局单例
 */
let zepChatMemoryInstance: ZepChatMemory | null = null;

export function getZepChatMemory(userId?: string): ZepChatMemory {
  if (!zepChatMemoryInstance) {
    zepChatMemoryInstance = new ZepChatMemory(userId);
  }
  return zepChatMemoryInstance;
}
