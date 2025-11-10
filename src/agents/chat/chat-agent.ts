/**
 * ChatAgent - 独立对话系统
 *
 * 功能：
 * - 普通对话能力（不记录到 Pill 数据库）
 * - 使用 Zep Chat Memory 进行会话历史管理
 * - 使用 SessionHistory 进行会话缓存
 * - 支持上下文对话
 */

import { ChatOpenAI } from '@langchain/openai';
import { PromptTemplate } from '@langchain/core/prompts';
import { StringOutputParser } from '@langchain/core/output_parsers';
import { config } from '@/core/config.ts';
import { ZepChatMemory } from './zep-chat-memory.ts';
import { SessionHistory } from './session-history.ts';
import type { ChatMessage } from '@/core/types.ts';

export interface ChatAgentResponse {
  success: boolean;
  message: string;
  timestamp: string;
  error?: string;
}

export class ChatAgent {
  name = 'ChatAgent';
  private llm: ChatOpenAI;
  private chain: any;
  private zepMemory: ZepChatMemory | null = null;
  private sessionHistoryCache: Map<string, SessionHistory> = new Map();

  constructor() {
    // 初始化 LLM
    this.llm = new ChatOpenAI({
      modelName: config.agentModel,
      temperature: 0.7, // 对话模式使用稍高的温度
      configuration: {
        baseURL: config.openaiApiBase,
        apiKey: config.openaiApiKey,
      },
    });

    // 创建 prompt（支持上下文对话）
    const promptTemplate = PromptTemplate.fromTemplate(
      `你是 AI Idea Pills 的智能助手，友好、专业、乐于助人。

{chat_history}

当前用户输入：{user_input}

请根据对话历史和当前输入，给出自然、有帮助的回复。`
    );

    // 创建 chain
    const parser = new StringOutputParser();
    this.chain = promptTemplate.pipe(this.llm).pipe(parser);

    // 尝试初始化 Zep Memory（如果配置了）
    this.initZepMemory();

    console.log('[ChatAgent] ✓ 初始化完成');
  }

  /**
   * 初始化 Zep Memory（可选）
   */
  private initZepMemory(): void {
    try {
      if (config.zepApiKey || config.zepApiUrl) {
        this.zepMemory = new ZepChatMemory(config.userId);
        console.log('[ChatAgent] ✓ Zep Memory 已启用');
      } else {
        console.log('[ChatAgent] ⚠️  Zep Memory 未配置，使用内存缓存模式');
      }
    } catch (error) {
      console.warn('[ChatAgent] ⚠️  Zep Memory 初始化失败，降级到内存缓存模式:', error);
      this.zepMemory = null;
    }
  }

  /**
   * 获取用户的会话历史管理器
   */
  private getSessionHistory(userId: string): SessionHistory {
    if (!this.sessionHistoryCache.has(userId)) {
      const sessionHistory = new SessionHistory({ userId });
      this.sessionHistoryCache.set(userId, sessionHistory);
    }
    return this.sessionHistoryCache.get(userId)!;
  }

  /**
   * 处理对话请求
   */
  async invoke(userInput: string, userId: string): Promise<ChatAgentResponse> {
    console.log(`[ChatAgent] 📨 收到对话: "${userInput}" (用户: ${userId})`);

    try {
      // 1. 获取会话历史
      const sessionHistory = this.getSessionHistory(userId);
      const recentMessages = await sessionHistory.getHistory(10); // 获取最近 10 条消息

      // 2. 格式化对话历史
      const chatHistory = this.formatChatHistory(recentMessages);

      // 3. 调用 LLM 生成回复
      const assistantResponse = await this.chain.invoke({
        chat_history: chatHistory,
        user_input: userInput,
      });

      // 4. 保存到会话历史
      await sessionHistory.addInteraction(userInput, assistantResponse, {
        agent: 'chat_agent',
        timestamp: new Date().toISOString(),
      });

      console.log(`[ChatAgent] ✓ 对话完成`);

      return {
        success: true,
        message: assistantResponse,
        timestamp: new Date().toISOString(),
      };
    } catch (error: any) {
      console.error(`[ChatAgent] ✗ 对话失败: ${error.message}`);

      return {
        success: false,
        message: '对话处理失败，请稍后重试。',
        timestamp: new Date().toISOString(),
        error: error.message,
      };
    }
  }

  /**
   * 格式化对话历史为 prompt 格式
   */
  private formatChatHistory(messages: ChatMessage[]): string {
    if (messages.length === 0) {
      return '（这是新的对话）';
    }

    return messages
      .map((msg) => {
        const role = msg.role === 'user' ? '用户' : '助手';
        return `${role}: ${msg.content}`;
      })
      .join('\n');
  }

  /**
   * 清除用户的会话历史（可选功能）
   */
  async clearHistory(userId: string): Promise<void> {
    console.log(`[ChatAgent] 🗑️  清除用户 ${userId} 的会话历史`);

    // 清除内存缓存
    this.sessionHistoryCache.delete(userId);

    // 如果使用 Zep，也清除 Zep 中的历史（可选）
    // 注意：Zep 通常不提供清除历史的 API，这里仅清除本地缓存
  }

  /**
   * 获取会话摘要（可选功能）
   */
  async getSessionSummary(userId: string): Promise<string | null> {
    const sessionHistory = this.getSessionHistory(userId);

    try {
      const summary = await sessionHistory.getSummary();
      return summary;
    } catch (error) {
      console.warn('[ChatAgent] 获取会话摘要失败:', error);
      return null;
    }
  }
}

export const chatAgent = new ChatAgent();
