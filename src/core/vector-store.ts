import { QdrantClient } from '@qdrant/js-client-rest';
import OpenAI from 'openai';
import { config } from './config.ts';
import type { Pill } from './types.ts';

/**
 * 向量维度（Qwen3-Embedding-8B）
 */
const VECTOR_DIMENSION = 4096;

/**
 * 集合名称
 */
const COLLECTION_NAME = 'pills';

/**
 * Qdrant 向量存储管理器
 */
export class VectorStore {
  private client: QdrantClient;
  private openai: OpenAI;
  private initialized: boolean = false;

  constructor() {
    // 初始化 Qdrant 客户端
    this.client = new QdrantClient({
      url: config.qdrantUrl,
      apiKey: config.qdrantApiKey,
    });

    // 初始化 OpenAI 客户端（用于 embedding）
    this.openai = new OpenAI({
      apiKey: config.openaiApiKey,
      baseURL: config.openaiApiBase,
    });

    console.log(`✅ Qdrant 客户端初始化成功: ${config.qdrantUrl}`);
  }

  /**
   * 确保集合已创建
   */
  private async ensureCollection(): Promise<void> {
    if (this.initialized) return;

    try {
      // 检查集合是否存在
      const collections = await this.client.getCollections();
      const exists = collections.collections.some(c => c.name === COLLECTION_NAME);

      if (!exists) {
        // 创建集合
        await this.client.createCollection(COLLECTION_NAME, {
          vectors: {
            size: VECTOR_DIMENSION,
            distance: 'Cosine',
          },
        });
        console.log(`✅ Qdrant 集合已创建: ${COLLECTION_NAME}`);
      }

      this.initialized = true;
    } catch (error) {
      console.error('❌ Qdrant 集合初始化失败:', error);
      throw error;
    }
  }

  /**
   * 生成文本的向量嵌入
   */
  private async getEmbedding(text: string): Promise<number[]> {
    try {
      const response = await this.openai.embeddings.create({
        model: config.embeddingModel,
        input: text,
      });

      return response.data[0]!.embedding;
    } catch (error) {
      console.error('❌ 向量嵌入生成失败:', error);
      throw error;
    }
  }

  /**
   * 添加 Pill 到向量存储
   */
  async addPill(pill: Pill): Promise<void> {
    await this.ensureCollection();

    try {
      // 生成向量
      const embedding = await this.getEmbedding(pill.content);

      // 插入 Qdrant
      await this.client.upsert(COLLECTION_NAME, {
        wait: true,
        points: [
          {
            id: pill.id,
            vector: embedding,
            payload: {
              content: pill.content,
              pillType: pill.pillType,
              status: pill.status,
              userId: pill.userId,
              createdAt: pill.createdAt.toISOString(),
            },
          },
        ],
      });

      console.log(`✅ Pill 已添加到向量存储: ${pill.id}`);
    } catch (error) {
      console.error('❌ 添加 Pill 到向量存储失败:', error);
      // 不抛出错误，允许降级（只使用 SQLite）
    }
  }

  /**
   * 批量添加 Pills 到向量存储
   */
  async addPills(pills: Pill[]): Promise<void> {
    await this.ensureCollection();

    try {
      // 批量生成向量
      const embeddings = await Promise.all(
        pills.map(pill => this.getEmbedding(pill.content))
      );

      // 批量插入
      await this.client.upsert(COLLECTION_NAME, {
        wait: true,
        points: pills.map((pill, index) => ({
          id: pill.id,
          vector: embeddings[index]!,
          payload: {
            content: pill.content,
            pillType: pill.pillType,
            status: pill.status,
            userId: pill.userId,
            createdAt: pill.createdAt.toISOString(),
          },
        })),
      });

      console.log(`✅ ${pills.length} 个 Pills 已添加到向量存储`);
    } catch (error) {
      console.error('❌ 批量添加 Pills 到向量存储失败:', error);
    }
  }

  /**
   * 语义搜索 Pills
   */
  async searchPills(params: {
    query: string;
    userId: string;
    limit?: number;
    pillType?: string;
  }): Promise<Array<{ id: string; score: number }>> {
    await this.ensureCollection();

    const { query, userId, limit = 10, pillType } = params;

    try {
      // 生成查询向量
      const queryEmbedding = await this.getEmbedding(query);

      // 构建过滤器
      const filter: any = {
        must: [
          {
            key: 'userId',
            match: { value: userId },
          },
        ],
      };

      if (pillType) {
        filter.must.push({
          key: 'pillType',
          match: { value: pillType },
        });
      }

      // 搜索
      const results = await this.client.search(COLLECTION_NAME, {
        vector: queryEmbedding,
        filter,
        limit,
        with_payload: false,
      });

      return results.map(result => ({
        id: result.id as string,
        score: result.score,
      }));
    } catch (error) {
      console.error('❌ 向量搜索失败:', error);
      return [];
    }
  }

  /**
   * 删除 Pill
   */
  async deletePill(id: string): Promise<void> {
    await this.ensureCollection();

    try {
      await this.client.delete(COLLECTION_NAME, {
        wait: true,
        points: [id],
      });

      console.log(`✅ Pill 已从向量存储删除: ${id}`);
    } catch (error) {
      console.error('❌ 删除 Pill 失败:', error);
    }
  }

  /**
   * 清空集合
   */
  async clearCollection(): Promise<void> {
    await this.ensureCollection();

    try {
      await this.client.deleteCollection(COLLECTION_NAME);
      this.initialized = false;
      console.log(`✅ 向量集合已清空: ${COLLECTION_NAME}`);
    } catch (error) {
      console.error('❌ 清空向量集合失败:', error);
    }
  }

  /**
   * 健康检查
   */
  async healthCheck(): Promise<boolean> {
    try {
      await this.client.getCollections();
      return true;
    } catch (error) {
      console.error('❌ Qdrant 健康检查失败:', error);
      return false;
    }
  }
}

/**
 * 全局向量存储实例
 */
export const vectorStore = new VectorStore();
