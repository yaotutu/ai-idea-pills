import { z } from 'zod';

/**
 * 配置模式定义
 */
const ConfigSchema = z.object({
  // Server Configuration
  port: z.coerce.number().default(8000),
  nodeEnv: z.enum(['development', 'production', 'test']).default('development'),

  // OpenAI API Configuration
  openaiApiBase: z.string().url(),
  openaiApiKey: z.string().min(1),

  // Model Configuration
  routerModel: z.string().min(1),
  agentModel: z.string().min(1),
  embeddingModel: z.string().min(1),

  // System Configuration
  userId: z.string().default('default'),
  dataDir: z.string().default('./data'),

  // Qdrant Configuration
  qdrantUrl: z.string().url().default('http://localhost:6333'),
  qdrantApiKey: z.string().optional(),

  // Optional: Zep Memory
  zepApiKey: z.string().optional(),
  zepApiUrl: z.string().url().optional(),

  // Optional: CalDAV
  caldavUrl: z.string().url().optional(),
  caldavUsername: z.string().optional(),
  caldavPassword: z.string().optional(),
  caldavCalendarName: z.string().default('AI Idea Pills'),
  caldavDefaultReminderMinutes: z.coerce.number().default(10),

  // Logging
  logLevel: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  logFile: z.string().default('./logs/server.log'),
});

export type Config = z.infer<typeof ConfigSchema>;

/**
 * 从环境变量加载配置
 */
function loadConfigFromEnv(): Config {
  const rawConfig = {
    port: process.env.PORT,
    nodeEnv: process.env.NODE_ENV,

    openaiApiBase: process.env.OPENAI_API_BASE,
    openaiApiKey: process.env.OPENAI_API_KEY,

    routerModel: process.env.ROUTER_MODEL,
    agentModel: process.env.AGENT_MODEL,
    embeddingModel: process.env.EMBEDDING_MODEL,

    userId: process.env.USER_ID,
    dataDir: process.env.DATA_DIR,

    qdrantUrl: process.env.QDRANT_URL,
    qdrantApiKey: process.env.QDRANT_API_KEY,

    zepApiKey: process.env.ZEP_API_KEY,
    zepApiUrl: process.env.ZEP_API_URL,

    caldavUrl: process.env.CALDAV_URL,
    caldavUsername: process.env.CALDAV_USERNAME,
    caldavPassword: process.env.CALDAV_PASSWORD,
    caldavCalendarName: process.env.CALDAV_CALENDAR_NAME,
    caldavDefaultReminderMinutes: process.env.CALDAV_DEFAULT_REMINDER_MINUTES,

    logLevel: process.env.LOG_LEVEL,
    logFile: process.env.LOG_FILE,
  };

  const result = ConfigSchema.safeParse(rawConfig);

  if (!result.success) {
    console.error('❌ 配置验证失败:');
    console.error(result.error.format());
    throw new Error('Invalid configuration');
  }

  return result.data;
}

/**
 * 验证配置
 */
export function validateConfig(config: Config): void {
  const errors: string[] = [];

  // 检查必需的配置
  if (!config.openaiApiBase) {
    errors.push('OPENAI_API_BASE is required');
  }
  if (!config.openaiApiKey) {
    errors.push('OPENAI_API_KEY is required');
  }
  if (!config.routerModel) {
    errors.push('ROUTER_MODEL is required');
  }
  if (!config.agentModel) {
    errors.push('AGENT_MODEL is required');
  }
  if (!config.embeddingModel) {
    errors.push('EMBEDDING_MODEL is required');
  }

  if (errors.length > 0) {
    throw new Error(`Configuration errors:\n${errors.join('\n')}`);
  }
}

/**
 * 全局配置实例
 */
export const config = loadConfigFromEnv();

// 启动时验证配置
validateConfig(config);

console.log('✅ 配置加载成功');
console.log(`📍 数据目录: ${config.dataDir}`);
console.log(`🔧 环境: ${config.nodeEnv}`);
console.log(`🚀 端口: ${config.port}`);
