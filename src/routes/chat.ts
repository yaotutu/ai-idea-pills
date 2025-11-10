import { Hono } from 'hono';
import { chatAgent } from '@/agents/chat/chat-agent.ts';
import { z } from 'zod';

const chat = new Hono();

// 请求验证 Schema
const ChatRequestSchema = z.object({
  message: z.string().min(1).max(5000),
  userId: z.string().default('default'),
});

/**
 * POST /api/v1/chat
 * 普通对话
 */
chat.post('/', async (c) => {
  try {
    const body = await c.req.json();
    const { message, userId } = ChatRequestSchema.parse(body);

    const result = await chatAgent.invoke(message, userId);

    return c.json({
      success: true,
      type: 'chat',
      message: result.message,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error('Chat error:', error);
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

export default chat;
