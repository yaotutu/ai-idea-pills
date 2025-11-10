import { z } from 'zod';

/**
 * Pill 类型枚举
 */
export const PillType = {
  LOCATION: 'location',   // 位置记录
  REMINDER: 'reminder',   // 提醒事项
  IDEA: 'idea',           // 想法笔记
  LINK: 'link',           // 链接/项目
} as const;

export type PillType = typeof PillType[keyof typeof PillType];

/**
 * Pill 状态枚举
 */
export const PillStatus = {
  PROCESSED: 'processed',  // 已自动处理
  PENDING: 'pending',      // 待手动处理
  FAILED: 'failed',        // 处理失败
} as const;

export type PillStatus = typeof PillStatus[keyof typeof PillStatus];

/**
 * 搜索模式枚举
 */
export const SearchMode = {
  SEMANTIC: 'semantic',  // 语义搜索
  EXACT: 'exact',       // 精确搜索
} as const;

export type SearchMode = typeof SearchMode[keyof typeof SearchMode];

/**
 * Pill 数据模型
 */
export interface Pill {
  id: string;
  content: string;
  pillType: PillType;
  status: PillStatus;
  createdAt: Date;
  updatedAt: Date;
  userId: string;
  processedData?: ProcessedData;
  errorMessage?: string;
}

/**
 * 处理后的数据（根据类型不同而不同）
 */
export type ProcessedData =
  | LocationData
  | ReminderData
  | IdeaData
  | LinkData;

/**
 * 位置数据
 */
export interface LocationData {
  type: 'location';
  item: string;
  location: string;
  action: 'created' | 'updated' | 'queried';
}

/**
 * 提醒数据
 */
export interface ReminderData {
  type: 'reminder';
  event: string;
  time: string;
  calendarId?: string;
  eventUid?: string;
}

/**
 * 想法数据
 */
export interface IdeaData {
  type: 'idea';
  tags?: string[];
  summary?: string;
}

/**
 * 链接数据
 */
export interface LinkData {
  type: 'link';
  url: string;
  title?: string;
  description?: string;
  projectInfo?: {
    owner: string;
    repo: string;
    stars?: number;
    language?: string;
  };
}

/**
 * API 响应格式
 */
export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
  timestamp: string;
}

/**
 * Pill 创建响应
 */
export interface PillCreatedResponse extends ApiResponse {
  type: 'pill_created';
  pill: Pill & {
    icon: string;
    color: string;
  };
}

/**
 * Pill 搜索响应
 */
export interface PillSearchResponse extends ApiResponse {
  type: 'pill_search';
  query: string;
  searchMode: SearchMode;
  results: Array<Pill & {
    icon: string;
    relevanceScore?: number;
    highlight?: string;
  }>;
  total: number;
  answer?: string;  // AI 生成的摘要答案
}

/**
 * Pill 列表响应
 */
export interface PillListResponse extends ApiResponse {
  pills: Array<Pill & { icon: string; color: string }>;
  total: number;
  hasMore: boolean;
}

/**
 * Chat 响应
 */
export interface ChatResponse extends ApiResponse {
  type: 'chat';
  message: string;
}

/**
 * Zod Schema 定义（用于验证）
 */
export const PillSchema = z.object({
  id: z.string(),
  content: z.string().min(1).max(5000),
  pillType: z.enum(['location', 'reminder', 'idea', 'link']),
  status: z.enum(['processed', 'pending', 'failed']),
  createdAt: z.date(),
  updatedAt: z.date(),
  userId: z.string(),
  processedData: z.any().optional(),
  errorMessage: z.string().optional(),
});

/**
 * Pill 创建输入验证
 */
export const CreatePillInput = z.object({
  content: z.string().min(1).max(5000),
  userId: z.string(),
});

/**
 * Pill 搜索输入验证
 */
export const SearchPillInput = z.object({
  query: z.string().min(1),
  userId: z.string(),
  searchMode: z.enum(['semantic', 'exact']).default('semantic'),
  filters: z.object({
    type: z.array(z.enum(['location', 'reminder', 'idea', 'link'])).optional(),
    status: z.enum(['processed', 'pending', 'failed']).optional(),
    dateFrom: z.string().optional(),
    dateTo: z.string().optional(),
  }).optional(),
});
