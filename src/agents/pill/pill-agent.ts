/**
 * PillAgent - 简化版两层路由架构
 *
 * 架构: 关键词路由 → LLM 路由
 * - 第一层: KeywordRouter (快速匹配日历/位置关键词)
 * - 第二层: LLM Chain (意图识别: location/reminder/idea/link)
 */

import { ChatOpenAI } from '@langchain/openai';
import { StructuredOutputParser } from '@langchain/core/output_parsers';
import { PromptTemplate } from '@langchain/core/prompts';
import { z } from 'zod';
import { locationAgent } from '@/agents/location/location-agent.ts';
import { calendarAgent } from '@/agents/calendar/calendar-agent.ts';
import { noteAgent } from '@/agents/note/note-agent.ts';
import { KeywordRouter } from '@/utils/routing/keyword-router.ts';
import { pillDb } from '@/core/database.ts';
import { vectorStore } from '@/core/vector-store.ts';
import {
  createPill,
  markPillAsProcessed,
  markPillAsFailed,
  pillToResponse,
} from '@/core/pill-model.ts';
import { config } from '@/core/config.ts';
import type { Pill, PillType, IdeaData, LinkData } from '@/core/types.ts';

/**
 * PillAgent - 使用 LangChain 的简单两层路由
 */
export class PillAgent {
  name = 'PillAgent';
  private llm: ChatOpenAI;
  private parser: StructuredOutputParser<any>;
  private chain: any;

  constructor() {
    // 初始化 LLM（用于第二层路由）
    this.llm = new ChatOpenAI({
      modelName: config.agentModel,
      temperature: 0,
      configuration: {
        baseURL: config.openaiApiBase,
        apiKey: config.openaiApiKey,
      },
    });

    // 定义输出格式
    this.parser = StructuredOutputParser.fromZodSchema(
      z.object({
        pill_type: z.enum(['location', 'reminder', 'idea', 'link']).describe('胶囊类型'),
      })
    );

    // 创建 LLM 路由 prompt
    const promptTemplate = PromptTemplate.fromTemplate(
      `你是一个意图识别专家。分析用户输入,判断属于哪种类型。

分类标准:
- location: 物品位置相关
  - 记录位置: "钥匙放在桌子上"、"我的手机在书房"
  - 查询位置: "钥匙在哪?"、"我的钱包在哪里?"
  - 特征: 涉及物品和位置,或询问位置

- reminder: 日历提醒相关
  - 特征: 时间词(明天、下周、8点) + 动作词(提醒、记得、会议)
  - 示例: "明天8点提醒我开会"

- link: 包含链接或URL
  - 特征: 包含 http:// 或 https://
  - 包括 GitHub URL、带 #note 标记的链接

- idea: 其他想法、笔记、随想
  - 带 #note 标记的笔记: "#note 学习了 TypeScript"
  - 普通想法: "Bun 性能不错"
  - 特征: 不属于以上任何类型

用户输入: {query}

{format_instructions}

请直接输出 JSON,不要有其他文字。`
    );

    // 创建 chain
    this.chain = promptTemplate.pipe(this.llm).pipe(this.parser);

    console.log('[PillAgent] ✓ 初始化完成 (两层路由架构)');
  }

  async invoke(query: string, userId: string): Promise<any> {
    console.log(`[PillAgent] 📨 收到请求: "${query}"`);

    // 创建 Pill
    let pill = createPill({
      content: query,
      userId,
    });

    try {
      // ========== 第一层: 关键词路由 ==========
      const keywordResult = KeywordRouter.match(query);
      if (keywordResult.matched) {
        console.log(`[PillAgent] ⚡ 关键词路由匹配: ${keywordResult.targetAgent}`);
        console.log(`[PillAgent]    关键词: ${keywordResult.matchedKeywords.join(', ')}`);

        if (keywordResult.targetAgent === 'calendar_agent') {
          const reminderData = await calendarAgent.invoke(query, userId);
          pill = markPillAsProcessed(pill, 'reminder', reminderData);

          pillDb.create(pill);

          return {
            success: true,
            type: 'pill_created',
            pill: pillToResponse(pill),
            message: this.formatSuccessMessage(pill),
            timestamp: new Date().toISOString(),
          };
        }
      }

      // ========== 第二层: LLM 路由 ==========
      console.log('[PillAgent] 🤖 使用 LLM 路由进行意图识别');
      const pillType = await this.analyzePillType(query);
      console.log(`[PillAgent]    识别结果: ${pillType}`);

      // 根据类型分发处理
      switch (pillType) {
        case 'location':
          const locationData = await locationAgent.invoke(query, userId);
          pill = markPillAsProcessed(pill, 'location', locationData);
          break;

        case 'reminder':
          const reminderData = await calendarAgent.invoke(query, userId);
          pill = markPillAsProcessed(pill, 'reminder', reminderData);
          break;

        case 'link':
          const linkData = await this.processLinkOrNote(query, userId);
          pill = markPillAsProcessed(pill, linkData.type as PillType, linkData);
          break;

        case 'idea':
        default:
          const ideaData = await this.processLinkOrNote(query, userId);
          pill = markPillAsProcessed(pill, 'idea', ideaData);
          break;
      }

      // 保存到数据库
      pillDb.create(pill);

      // 保存到向量存储（异步,不阻塞）
      vectorStore.addPill(pill).catch((err) => {
        console.error('[PillAgent] 向量存储失败:', err);
      });

      // 返回结果
      return {
        success: true,
        type: 'pill_created',
        pill: pillToResponse(pill),
        message: this.formatSuccessMessage(pill),
        timestamp: new Date().toISOString(),
      };
    } catch (error: any) {
      console.error(`[PillAgent] ✗ 处理失败: ${error.message}`);

      pill = markPillAsFailed(pill, error.message);
      pillDb.create(pill);

      return {
        success: false,
        type: 'pill_created',
        pill: pillToResponse(pill),
        message: `处理失败: ${error.message}`,
        error: error.message,
        timestamp: new Date().toISOString(),
      };
    }
  }

  /**
   * 使用 LLM Chain 分析 Pill 类型
   */
  private async analyzePillType(query: string): Promise<PillType> {
    try {
      const result = await this.chain.invoke({
        query,
        format_instructions: this.parser.getFormatInstructions(),
      });

      return result.pill_type as PillType;
    } catch (error) {
      console.error('[PillAgent] 意图识别失败,默认为 idea:', error);
      return 'idea';
    }
  }

  /**
   * 处理链接或笔记 (#note 标记、GitHub URL 等)
   */
  private async processLinkOrNote(query: string, userId: string): Promise<IdeaData | LinkData> {
    // 检测 #note 标记
    const hasNoteTag = /^#note\s*/i.test(query) || /^#笔记\s*/i.test(query);

    // 检测 GitHub URL
    const githubUrlPattern = /https?:\/\/github\.com\/[\w-]+\/[\w-]+/;
    const isGithubUrl = githubUrlPattern.test(query);

    // 检测普通链接
    const urlPattern = /https?:\/\/[^\s]+/;
    const hasUrl = urlPattern.test(query);

    if (hasNoteTag || isGithubUrl) {
      // 调用 NoteAgent 处理
      const cleanMessage = query.replace(/^#note\s*/i, '').replace(/^#笔记\s*/i, '');
      const noteResult = await noteAgent.invoke(cleanMessage, userId);

      return {
        type: 'idea',
        summary: noteResult.message || '[笔记]',
      };
    } else if (hasUrl) {
      // 处理普通链接
      const urlMatch = query.match(urlPattern);
      const url = urlMatch ? urlMatch[0] : '';
      const title = query.replace(url, '').trim() || undefined;

      return {
        type: 'link',
        url,
        title,
      };
    } else {
      // 普通想法
      return {
        type: 'idea',
        summary: query.slice(0, 100),
      };
    }
  }

  /**
   * 格式化成功消息
   */
  private formatSuccessMessage(pill: Pill): string {
    switch (pill.pillType) {
      case 'location':
        const locData = pill.processedData as any;
        if (locData.action === 'queried') {
          return `📍 查询结果: ${locData.item} 在 ${locData.location}`;
        }
        return `📍 ${locData.action === 'created' ? '已记录' : '已更新'}: ${locData.item} 在 ${locData.location}`;

      case 'reminder':
        const remData = pill.processedData as any;
        if (remData.message) {
          return remData.message;
        }
        return `⏰ 提醒处理完成`;

      case 'link':
        const linkData = pill.processedData as any;
        return `🔗 已保存链接: ${linkData.url}`;

      case 'idea':
        return `💡 想法已记录`;

      default:
        return '✅ 胶囊已创建';
    }
  }
}

/**
 * 导出单例
 */
export const pillAgent = new PillAgent();
