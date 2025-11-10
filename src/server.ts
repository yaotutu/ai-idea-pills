import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { config } from '@/core/config.ts';
import chatRoutes from '@/routes/chat.ts';
import pillRoutes from '@/routes/pill.ts';

// 创建应用
const app = new Hono();

// 中间件
app.use('*', cors());
app.use('*', logger());

// 健康检查
app.get('/health', (c) => {
  return c.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    version: '0.1.0',
  });
});

// 根路径
app.get('/', (c) => {
  return c.json({
    name: 'AI Idea Pills',
    version: '0.1.0',
    description: 'Capture, organize, and retrieve your fleeting thoughts',
    endpoints: {
      chat: 'POST /api/v1/chat',
      createPill: 'POST /api/v1/pill',
      searchPills: 'POST /api/v1/pill/search',
      listPills: 'GET /api/v1/pill/list',
      getPill: 'GET /api/v1/pill/:id',
    },
  });
});

// API 路由
app.route('/api/v1/chat', chatRoutes);
app.route('/api/v1/pill', pillRoutes);

// 404 处理
app.notFound((c) => {
  return c.json(
    {
      success: false,
      error: 'Not found',
      timestamp: new Date().toISOString(),
    },
    404
  );
});

// 错误处理
app.onError((err, c) => {
  console.error('Server error:', err);
  return c.json(
    {
      success: false,
      error: err.message || 'Internal server error',
      timestamp: new Date().toISOString(),
    },
    500
  );
});

// 启动服务器
console.log('🚀 启动 AI Idea Pills 服务器...');
console.log(`📍 端口: ${config.port}`);
console.log(`🔧 环境: ${config.nodeEnv}`);
console.log(`📂 数据目录: ${config.dataDir}`);
console.log('');
console.log('API 端点:');
console.log(`  - POST   http://localhost:${config.port}/api/v1/chat`);
console.log(`  - POST   http://localhost:${config.port}/api/v1/pill`);
console.log(`  - POST   http://localhost:${config.port}/api/v1/pill/search`);
console.log(`  - GET    http://localhost:${config.port}/api/v1/pill/list`);
console.log(`  - GET    http://localhost:${config.port}/api/v1/pill/:id`);
console.log('');

export default {
  port: config.port,
  fetch: app.fetch,
};
