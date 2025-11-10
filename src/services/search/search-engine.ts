import OpenAI from 'openai';
import { pillDb } from '@/core/database.ts';
import { vectorStore } from '@/core/vector-store.ts';
import { pillToResponse } from '@/core/pill-model.ts';
import { config } from '@/core/config.ts';
import type { Pill, SearchMode, PillType } from '@/core/types.ts';

/**
 * 混合搜索引擎
 * 支持精确搜索（FTS5）和语义搜索（Qdrant）
 */
export class SearchEngine {
  private openai: OpenAI;

  constructor() {
    this.openai = new OpenAI({
      apiKey: config.openaiApiKey,
      baseURL: config.openaiApiBase,
    });
  }

  /**
   * 搜索 Pills
   */
  async search(params: {
    query: string;
    userId: string;
    searchMode?: SearchMode;
    limit?: number;
    offset?: number;
    filters?: {
      type?: PillType[];
      status?: string;
      dateFrom?: string;
      dateTo?: string;
    };
  }): Promise<{
    results: Array<Pill & { relevanceScore?: number; highlight?: string }>;
    total: number;
    answer?: string;
  }> {
    const {
      query,
      userId,
      searchMode = 'semantic',
      limit = 20,
      offset = 0,
      filters = {},
    } = params;

    let pills: Pill[] = [];
    let scores: Map<string, number> = new Map();

    if (searchMode === 'exact') {
      // 精确搜索（FTS5）
      pills = await this.exactSearch(query, userId, limit, offset, filters);
    } else {
      // 语义搜索（Qdrant）
      const vectorResults = await vectorStore.searchPills({
        query,
        userId,
        limit: limit * 2, // 多取一些，后续再过滤
        pillType: filters.type?.[0],
      });

      // 获取 Pills 详情
      for (const result of vectorResults) {
        const pill = pillDb.getById(result.id);
        if (pill) {
          pills.push(pill);
          scores.set(pill.id, result.score);
        }
      }

      // 应用过滤器
      pills = this.applyFilters(pills, filters);

      // 分页
      pills = pills.slice(offset, offset + limit);
    }

    // 生成 AI 摘要答案
    const answer = pills.length > 0 ? await this.generateAnswer(query, pills) : undefined;

    // 转换为响应格式
    const results = pills.map(pill => ({
      ...pillToResponse(pill),
      relevanceScore: scores.get(pill.id),
      highlight: this.highlightMatch(pill.content, query),
    }));

    return {
      results,
      total: pills.length,
      answer,
    };
  }

  /**
   * 精确搜索（FTS5）
   */
  private async exactSearch(
    query: string,
    userId: string,
    limit: number,
    offset: number,
    filters: any
  ): Promise<Pill[]> {
    let pills = pillDb.searchExact({
      query,
      userId,
      limit,
      offset,
      pillType: filters.type?.[0],
    });

    pills = this.applyFilters(pills, filters);

    return pills;
  }

  /**
   * 应用过滤器
   */
  private applyFilters(pills: Pill[], filters: any): Pill[] {
    let filtered = pills;

    // 状态过滤
    if (filters.status) {
      filtered = filtered.filter(p => p.status === filters.status);
    }

    // 日期范围过滤
    if (filters.dateFrom) {
      const from = new Date(filters.dateFrom);
      filtered = filtered.filter(p => p.createdAt >= from);
    }

    if (filters.dateTo) {
      const to = new Date(filters.dateTo);
      filtered = filtered.filter(p => p.createdAt <= to);
    }

    // 类型过滤（多选）
    if (filters.type && filters.type.length > 0) {
      filtered = filtered.filter(p => filters.type.includes(p.pillType));
    }

    return filtered;
  }

  /**
   * 生成 AI 摘要答案
   */
  private async generateAnswer(query: string, pills: Pill[]): Promise<string> {
    // 取前5个结果
    const topPills = pills.slice(0, 5);

    const context = topPills
      .map((p, i) => `${i + 1}. ${p.content}`)
      .join('\n');

    try {
      const response = await this.openai.chat.completions.create({
        model: config.agentModel,
        temperature: 0.3,
        messages: [
          {
            role: 'system',
            content: '你是一个智能助手。根据用户的搜索内容和检索结果，生成简洁的摘要答案。',
          },
          {
            role: 'user',
            content: `用户搜索：${query}\n\n相关记录：\n${context}\n\n请用1-2句话总结答案。`,
          },
        ],
      });

      return response.choices[0]?.message?.content || '未找到相关信息';
    } catch (error) {
      console.error('生成摘要失败:', error);
      return '找到相关记录，请查看结果列表。';
    }
  }

  /**
   * 高亮匹配文本
   */
  private highlightMatch(text: string, query: string): string {
    // 简单的高亮实现
    const regex = new RegExp(`(${query})`, 'gi');
    return text.replace(regex, '<em>$1</em>');
  }
}

export const searchEngine = new SearchEngine();
