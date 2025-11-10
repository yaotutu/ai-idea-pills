import { nanoid } from 'nanoid';
import type {
  Pill,
  PillType,
  PillStatus,
  ProcessedData,
} from './types.ts';

/**
 * Pill 图标映射
 */
export const PILL_ICONS: Record<PillType, string> = {
  location: '📍',
  reminder: '⏰',
  idea: '💡',
  link: '🔗',
};

/**
 * Pill 颜色映射
 */
export const PILL_COLORS: Record<PillType, string> = {
  location: 'blue',
  reminder: 'orange',
  idea: 'yellow',
  link: 'green',
};

/**
 * 创建新 Pill
 */
export function createPill(params: {
  content: string;
  userId: string;
  pillType?: PillType;
  status?: PillStatus;
  processedData?: ProcessedData;
}): Pill {
  const now = new Date();

  return {
    id: nanoid(),
    content: params.content,
    pillType: params.pillType || 'idea',
    status: params.status || 'pending',
    createdAt: now,
    updatedAt: now,
    userId: params.userId,
    processedData: params.processedData,
  };
}

/**
 * 更新 Pill
 */
export function updatePill(
  pill: Pill,
  updates: Partial<Pick<Pill, 'pillType' | 'status' | 'processedData' | 'errorMessage'>>
): Pill {
  return {
    ...pill,
    ...updates,
    updatedAt: new Date(),
  };
}

/**
 * 标记 Pill 为已处理
 */
export function markPillAsProcessed(
  pill: Pill,
  pillType: PillType,
  processedData: ProcessedData
): Pill {
  return updatePill(pill, {
    pillType,
    status: 'processed',
    processedData,
  });
}

/**
 * 标记 Pill 为失败
 */
export function markPillAsFailed(
  pill: Pill,
  errorMessage: string
): Pill {
  return updatePill(pill, {
    status: 'failed',
    errorMessage,
  });
}

/**
 * 获取 Pill 图标
 */
export function getPillIcon(pillType: PillType): string {
  return PILL_ICONS[pillType] || '💊';
}

/**
 * 获取 Pill 颜色
 */
export function getPillColor(pillType: PillType): string {
  return PILL_COLORS[pillType] || 'gray';
}

/**
 * Pill 转换为 API 响应格式
 */
export function pillToResponse(pill: Pill) {
  return {
    ...pill,
    icon: getPillIcon(pill.pillType),
    color: getPillColor(pill.pillType),
  };
}

/**
 * Pills 批量转换为 API 响应格式
 */
export function pillsToResponse(pills: Pill[]) {
  return pills.map(pillToResponse);
}

/**
 * 格式化 Pill 消息
 */
export function formatPillMessage(pill: Pill): string {
  const icon = getPillIcon(pill.pillType);

  switch (pill.status) {
    case 'processed':
      return `${icon} 已处理：${pill.content}`;
    case 'pending':
      return `${icon} 已记录，等待处理：${pill.content}`;
    case 'failed':
      return `❌ 处理失败：${pill.errorMessage || '未知错误'}`;
    default:
      return pill.content;
  }
}

/**
 * 从 SQLite 行转换为 Pill 对象
 */
export function rowToPill(row: any): Pill {
  return {
    id: row.id,
    content: row.content,
    pillType: row.pill_type,
    status: row.status,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
    userId: row.user_id,
    processedData: row.processed_data ? JSON.parse(row.processed_data) : undefined,
    errorMessage: row.error_message,
  };
}

/**
 * Pill 对象转换为 SQLite 行
 */
export function pillToRow(pill: Pill): any {
  return {
    id: pill.id,
    content: pill.content,
    pill_type: pill.pillType,
    status: pill.status,
    created_at: pill.createdAt.toISOString(),
    updated_at: pill.updatedAt.toISOString(),
    user_id: pill.userId,
    processed_data: pill.processedData ? JSON.stringify(pill.processedData) : null,
    error_message: pill.errorMessage || null,
  };
}
