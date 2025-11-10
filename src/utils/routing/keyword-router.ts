/**
 * 关键词路由器 - 基于关键词的快速 Agent 路由
 *
 * 在调用 Supervisor（LLM 路由）之前，通过关键词匹配快速路由到特定 Agent。
 * 这样可以：
 * 1. 提高路由准确率（避免 LLM 误判）
 * 2. 加快响应速度（减少 LLM 调用）
 * 3. 降低成本（减少 API 调用）
 *
 * 当前支持的路由：
 * - calendar_agent: 日历提醒相关
 */

export interface RoutingResult {
  matched: boolean; // 是否匹配到关键词
  targetAgent: string | null; // 目标 Agent 名称（如果匹配）
  originalMessage: string; // 原始消息（不修改）
  matchedKeywords: string[]; // 匹配到的关键词（用于调试）
}

export class KeywordRouter {
  // Calendar Agent 的关键词规则
  // 1. 显式标记（最高优先级）
  private static readonly CALENDAR_TAGS = [
    /^#提醒\s*/,
    /^#calendar\s*/,
    /^#日历\s*/,
    /^#日程\s*/,
    /^\/remind\s*/,
    /^\/提醒\s*/,
  ];

  // 2. 动作关键词
  private static readonly CALENDAR_ACTION_KEYWORDS = [
    '提醒',
    '记得',
    '别忘了',
    '别忘记',
    '不要忘',
    '打卡',
    '日历',
    '日程',
    '会议',
    '预约',
    '安排',
  ];

  // 3. 时间表达式
  private static readonly CALENDAR_TIME_EXPRESSIONS = [
    // 相对日期
    '今天',
    '明天',
    '后天',
    '大后天',
    '昨天',
    '前天',
    // 相对时间
    '今早',
    '今晚',
    '明早',
    '明晚',
    // 周相关
    '本周',
    '下周',
    '下下周',
    '上周',
    '周一',
    '周二',
    '周三',
    '周四',
    '周五',
    '周六',
    '周日',
    '星期一',
    '星期二',
    '星期三',
    '星期四',
    '星期五',
    '星期六',
    '星期日',
    // 时段
    '上午',
    '下午',
    '中午',
    '晚上',
    '早上',
    '傍晚',
    '深夜',
    '凌晨',
  ];

  // 时间点表达式（正则）
  private static readonly CALENDAR_TIME_PATTERNS = [
    /\d+[点時时]/, // 8点、9點、10时
    /\d+:\d+/, // 8:00、14:30
    /\d+月\d+[日号號]/, // 12月25日、1月1号
  ];

  // 非日历关键词（用于排除）
  private static readonly NON_CALENDAR_PATTERNS = [
    // 天气相关
    '天气',
    '温度',
    '气温',
    '冷',
    '热',
    // 疑问词
    '穿什么',
    '吃什么',
    '做什么',
    '怎么样',
    '如何',
    '怎样',
    '什么',
    '哪里',
    '哪儿',
    '哪个',
    '哪些',
    '谁',
    '为什么',
    // 活动动词
    '去',
    '玩',
    '看',
    '逛',
    '玩儿',
    '发生',
    '干',
    '搞',
    // 生活场景
    '电影',
    '游戏',
    '节目',
    '活动',
    '餐厅',
    '地方',
    '好玩',
    // 问候语和心情相关
    '好',
    '您好',
    '你好',
    'hi',
    'hello',
    '心情',
    '不错',
    '开心',
    '难过',
    '高兴',
    // 学习相关
    '学习',
    '心得',
    '笔记',
  ];

  /**
   * 匹配消息并返回路由结果
   */
  static match(message: string): RoutingResult {
    const matchedKeywords: string[] = [];

    // 0. 排除问候语（最高优先级）
    // 问候语模式：早上好、晚上好、上午好等
    const GREETING_PATTERN = /^(早上|上午|下午|晚上|中午|今天|明天|晚安)好/;
    if (GREETING_PATTERN.test(message)) {
      // 明确的问候语，不路由
      return {
        matched: false,
        targetAgent: null,
        originalMessage: message,
        matchedKeywords: ['排除:问候语'],
      };
    }

    // 1. 检查显式标记（最高优先级）
    for (const tagPattern of this.CALENDAR_TAGS) {
      if (tagPattern.test(message)) {
        matchedKeywords.push(`标记:${tagPattern.source}`);
        return {
          matched: true,
          targetAgent: 'calendar_agent',
          originalMessage: message,
          matchedKeywords,
        };
      }
    }

    // 2. 检查动作关键词
    let actionMatched = false;
    for (const keyword of this.CALENDAR_ACTION_KEYWORDS) {
      if (message.includes(keyword)) {
        matchedKeywords.push(`动作:${keyword}`);
        actionMatched = true;
      }
    }

    // 3. 检查时间表达式
    let timeMatched = false;
    for (const timeExpr of this.CALENDAR_TIME_EXPRESSIONS) {
      if (message.includes(timeExpr)) {
        matchedKeywords.push(`时间:${timeExpr}`);
        timeMatched = true;
      }
    }

    // 4. 检查时间点表达式（正则）
    for (const timePattern of this.CALENDAR_TIME_PATTERNS) {
      if (timePattern.test(message)) {
        matchedKeywords.push(`时间点:${timePattern.source}`);
        timeMatched = true;
      }
    }

    // 5. 路由决策
    // 优先级：动作关键词 > 动作+时间组合 > 单独时间词（需谨慎）
    if (actionMatched) {
      // 有动作关键词，直接路由
      return {
        matched: true,
        targetAgent: 'calendar_agent',
        originalMessage: message,
        matchedKeywords,
      };
    }

    // 只有时间词，没有动作词 - 需要更谨慎
    if (timeMatched) {
      // 检查是否包含排除关键词（必须在检查时间点之前）
      const hasNonCalendar = this.NON_CALENDAR_PATTERNS.some((pattern) =>
        message.includes(pattern)
      );
      if (hasNonCalendar) {
        // 包含非日历关键词，不路由
        return {
          matched: false,
          targetAgent: null,
          originalMessage: message,
          matchedKeywords: ['排除:非日历关键词'],
        };
      }

      // 单独时间词需要更严格的检查
      // 必须满足以下条件之一：
      // 1. 消息长度足够（>= 5 字，说明有上下文）
      // 2. 包含具体时间点（如 "8点"、"10:30"）
      const hasTimePoint = this.CALENDAR_TIME_PATTERNS.some((pattern) =>
        pattern.test(message)
      );
      const messageLength = message.length;

      if (hasTimePoint || messageLength >= 5) {
        // 有时间点或有足够上下文，可以路由
        return {
          matched: true,
          targetAgent: 'calendar_agent',
          originalMessage: message,
          matchedKeywords,
        };
      }
    }

    // 没有匹配
    return {
      matched: false,
      targetAgent: null,
      originalMessage: message,
      matchedKeywords: [],
    };
  }

  /**
   * 测试关键词路由器
   */
  static test(
    testCases: Array<[string, boolean, string]>
  ): {
    total: number;
    passed: number;
    failed: number;
    details: Array<{
      message: string;
      expected: { matched: boolean; agent: string };
      actual: { matched: boolean; agent: string | null };
      keywords: string[];
      passed: boolean;
    }>;
  } {
    const results = {
      total: testCases.length,
      passed: 0,
      failed: 0,
      details: [] as Array<{
        message: string;
        expected: { matched: boolean; agent: string };
        actual: { matched: boolean; agent: string | null };
        keywords: string[];
        passed: boolean;
      }>,
    };

    for (const [message, shouldMatch, expectedAgent] of testCases) {
      const result = this.match(message);
      const isCorrect =
        result.matched === shouldMatch &&
        (!shouldMatch || result.targetAgent === expectedAgent);

      if (isCorrect) {
        results.passed++;
      } else {
        results.failed++;
      }

      results.details.push({
        message,
        expected: { matched: shouldMatch, agent: expectedAgent },
        actual: { matched: result.matched, agent: result.targetAgent },
        keywords: result.matchedKeywords,
        passed: isCorrect,
      });
    }

    return results;
  }
}
