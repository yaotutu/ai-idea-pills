import { Hono } from 'hono';
import { pillAgent } from '@/agents/pill/pill-agent.ts';
import { searchEngine } from '@/services/search/search-engine.ts';
import { pillDb } from '@/core/database.ts';
import { pillsToResponse } from '@/core/pill-model.ts';
import { z } from 'zod';

const pill = new Hono();

// 请求验证 Schema
const CreatePillSchema = z.object({
  content: z.string().min(1).max(5000),
  userId: z.string().default('default'),
});

const SearchPillSchema = z.object({
  query: z.string().min(1),
  userId: z.string().default('default'),
  searchMode: z.enum(['semantic', 'exact']).default('semantic'),
  limit: z.coerce.number().min(1).max(100).default(20),
  offset: z.coerce.number().min(0).default(0),
  filters: z
    .object({
      type: z.array(z.enum(['location', 'reminder', 'idea', 'link'])).optional(),
      status: z.enum(['processed', 'pending', 'failed']).optional(),
      dateFrom: z.string().optional(),
      dateTo: z.string().optional(),
    })
    .optional(),
});

/**
 * POST /api/v1/pill
 * 创建新 Pill
 */
pill.post('/', async (c) => {
  try {
    const body = await c.req.json();
    const { content, userId } = CreatePillSchema.parse(body);

    const result = await pillAgent.invoke(content, userId);

    return c.json(result);
  } catch (error: any) {
    console.error('Create pill error:', error);
    return c.json(
      {
        success: false,
        error: error.message || 'Internal server error',
        timestamp: new Date().toISOString(),
      },
      500
    );
  }
});

/**
 * POST /api/v1/pill/search
 * 搜索 Pills
 */
pill.post('/search', async (c) => {
  try {
    const body = await c.req.json();
    const params = SearchPillSchema.parse(body);

    const result = await searchEngine.search(params);

    return c.json({
      success: true,
      type: 'pill_search',
      query: params.query,
      searchMode: params.searchMode,
      results: result.results,
      total: result.total,
      answer: result.answer,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error('Search pills error:', error);
    return c.json(
      {
        success: false,
        error: error.message || 'Internal server error',
        timestamp: new Date().toISOString(),
      },
      500
    );
  }
});

/**
 * GET /api/v1/pill/list
 * 列出 Pills（分页）
 */
pill.get('/list', async (c) => {
  try {
    const userId = c.req.query('userId') || 'default';
    const limit = parseInt(c.req.query('limit') || '20');
    const offset = parseInt(c.req.query('offset') || '0');
    const type = c.req.query('type') as any;
    const status = c.req.query('status') as any;

    const pills = pillDb.list({
      userId,
      limit,
      offset,
      pillType: type,
      status,
    });

    const total = pillDb.count({ userId, pillType: type, status });

    return c.json({
      success: true,
      pills: pillsToResponse(pills),
      total,
      hasMore: offset + limit < total,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error('List pills error:', error);
    return c.json(
      {
        success: false,
        error: error.message || 'Internal server error',
        timestamp: new Date().toISOString(),
      },
      500
    );
  }
});

/**
 * GET /api/v1/pill/:id
 * 获取单个 Pill 详情
 */
pill.get('/:id', async (c) => {
  try {
    const id = c.req.param('id');
    const pillData = pillDb.getById(id);

    if (!pillData) {
      return c.json(
        {
          success: false,
          error: 'Pill not found',
          timestamp: new Date().toISOString(),
        },
        404
      );
    }

    return c.json({
      success: true,
      pill: pillsToResponse([pillData])[0],
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error('Get pill error:', error);
    return c.json(
      {
        success: false,
        error: error.message || 'Internal server error',
        timestamp: new Date().toISOString(),
      },
      500
    );
  }
});

export default pill;
