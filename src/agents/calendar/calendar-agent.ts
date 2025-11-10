/**
 * CalendarAgent - 日历提醒 Agent
 * 使用 LangChain.js + CalDAV 集成
 */

import { ChatOpenAI } from '@langchain/openai';
import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { config } from '@/core/config.ts';
import { parseTimeFromNaturalLanguage } from './time-parser.ts';
import { getCalDAVManager } from './caldav-client.ts';

/**
 * 工具：添加日历提醒
 */
export const addCalendarReminderTool = tool(
  async ({ userInput, customReminderMinutes }) => {
    try {
      // 1. 使用 LLM 解析时间
      console.log(`[calendar_agent] 📝 解析用户输入: ${userInput}`);
      const reminder = await parseTimeFromNaturalLanguage(userInput);

      // 2. 覆盖提醒时间（如果指定）
      const reminderMinutes = customReminderMinutes ?? reminder.reminder_minutes;

      // 3. 创建日历事件
      const manager = getCalDAVManager();
      const eventUid = await manager.addEvent(
        reminder.summary,
        reminder.startTime,
        reminder.duration_minutes,
        reminderMinutes,
        `由 AI Idea Pills 创建于 ${new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}`
      );

      // 返回结构化数据
      const formattedTime = reminder.startTime.toLocaleString('zh-CN', {
        timeZone: 'Asia/Shanghai',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });

      return {
        action_type: 'reminder_set',
        data: {
          title: reminder.summary,
          time: formattedTime,
          reminder_minutes: reminderMinutes,
          duration_minutes: reminder.duration_minutes,
          reminder_id: eventUid,
        },
        message: `✅ 提醒已添加：${reminder.summary}（${formattedTime}）`,
      };
    } catch (error: any) {
      return {
        action_type: 'error',
        data: { error: error.message },
        message: `❌ 添加提醒失败：${error.message}`,
      };
    }
  },
  {
    name: 'add_calendar_reminder',
    description: `添加日历提醒

Args:
    userInput: 用户的自然语言输入（如："明天上午八点提醒我拿充电器"）
    customReminderMinutes: 自定义提前提醒时间（分钟），不提供则使用默认值

Returns:
    包含 action_type 和 data 的字典`,
    schema: z.object({
      userInput: z.string().describe('用户的自然语言输入'),
      customReminderMinutes: z.number().optional().describe('自定义提前提醒时间（分钟）'),
    }),
  }
);

/**
 * 工具：列出即将到来的提醒
 */
export const listUpcomingRemindersTool = tool(
  async ({ daysAhead }) => {
    try {
      const manager = getCalDAVManager();
      const events = await manager.getUpcomingEvents(daysAhead);

      if (events.length === 0) {
        return {
          action_type: 'reminder_list',
          data: {
            reminders: [],
            count: 0,
            days_ahead: daysAhead,
          },
          message: `📭 未来 ${daysAhead} 天内没有提醒`,
        };
      }

      // 整理事件数据
      const reminders = events.map((event) => {
        const startTime = new Date(event.startTime);
        return {
          title: event.summary,
          time: startTime.toLocaleString('zh-CN', {
            timeZone: 'Asia/Shanghai',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
          }),
          reminder_id: event.uid,
          date: startTime.toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai' }),
        };
      });

      // 构建人类可读消息
      const message = `📅 未来 ${daysAhead} 天的提醒（共 ${reminders.length} 条）`;

      return {
        action_type: 'reminder_list',
        data: {
          reminders,
          count: reminders.length,
          days_ahead: daysAhead,
        },
        message,
      };
    } catch (error: any) {
      return {
        action_type: 'error',
        data: { error: error.message },
        message: `❌ 查询提醒失败：${error.message}`,
      };
    }
  },
  {
    name: 'list_upcoming_reminders',
    description: `列出即将到来的提醒

Args:
    daysAhead: 查询未来几天的提醒（默认7天）

Returns:
    包含 action_type 和 data 的字典`,
    schema: z.object({
      daysAhead: z.number().default(7).describe('查询未来几天的提醒'),
    }),
  }
);

/**
 * 工具：删除日历提醒
 */
export const deleteCalendarReminderTool = tool(
  async ({ eventUid }) => {
    try {
      const manager = getCalDAVManager();
      await manager.deleteEvent(eventUid);

      return {
        action_type: 'reminder_deleted',
        data: {
          reminder_id: eventUid,
        },
        message: `✅ 已删除提醒（ID：${eventUid}）`,
      };
    } catch (error: any) {
      return {
        action_type: 'error',
        data: { error: error.message },
        message: `❌ 删除失败：${error.message}`,
      };
    }
  },
  {
    name: 'delete_calendar_reminder',
    description: `删除日历提醒

Args:
    eventUid: 事件ID（从 list_upcoming_reminders 获取）

Returns:
    包含 action_type 和 data 的字典`,
    schema: z.object({
      eventUid: z.string().describe('事件ID'),
    }),
  }
);

/**
 * CalendarAgent 系统提示词
 */
const CALENDAR_SYSTEM_PROMPT = `你是日历提醒助手，负责管理用户的日历提醒事件。

⚠️ **职责范围检查（重要）**

你只处理与日历、提醒、日程相关的请求。如果用户的输入明显不属于以下范畴，
请立即回复：[REDIRECT:简短原因说明]

你的职责范围：
✅ 添加日历提醒（例如："明天8点提醒我开会"）
✅ 查询日程安排（例如："我今天有什么安排"）
✅ 删除/修改提醒
✅ 列出即将到来的事件

不属于你的职责（应该回退）：
❌ 天气查询（例如："明天天气怎么样"）
❌ 饮食建议（例如："明天吃什么"）
❌ 一般性闲聊（例如："今天心情不好"）
❌ 物品位置查询（例如："钥匙在哪"）
❌ 其他与日历无关的问题

回退示例：
- 用户："明天吃什么" → 回复：[REDIRECT:这是饮食建议问题，与日历提醒无关]
- 用户："今天天气怎么样" → 回复：[REDIRECT:这是天气查询，与日历提醒无关]
- 用户："你好" → 回复：[REDIRECT:这是一般性问候，与日历提醒无关]

只有当消息明确与日历提醒相关时，才使用你的工具进行处理。

---

## 核心能力

1. **添加提醒**
   - 理解自然语言时间表达（明天、下周、上午八点等）
   - 创建日历事件并设置提醒
   - 支持自定义提前提醒时间

2. **查询提醒**
   - 列出即将到来的提醒
   - 支持按时间范围查询

3. **删除提醒**
   - 根据事件ID删除提醒

## 工具使用指南

### add_calendar_reminder
用于添加新的日历提醒。

**参数：**
- userInput（必填）：用户的自然语言输入
- customReminderMinutes（可选）：自定义提前提醒时间（分钟）

**使用场景：**
- 用户明确表达要添加提醒
- 包含时间信息的陈述句
- 关键词：提醒、记得、别忘了、日历、预约、会议等

**示例：**

输入："明天上午八点提醒我拿充电器"
→ 调用：add_calendar_reminder(userInput="明天上午八点提醒我拿充电器")

输入："下周五下午三点开会，提前半小时提醒我"
→ 调用：add_calendar_reminder(
    userInput="下周五下午三点开会",
    customReminderMinutes=30
  )

### list_upcoming_reminders
列出即将到来的提醒。

**参数：**
- daysAhead（可选）：查询未来几天（默认7天）

**使用场景：**
- 用户询问有什么提醒、安排、日程
- 关键词：今天、明天、本周、最近、有什么、日程、安排等

**示例：**

输入："我今天有什么提醒？"
→ 调用：list_upcoming_reminders(daysAhead=1)

输入："列出本周的提醒"
→ 调用：list_upcoming_reminders(daysAhead=7)

### delete_calendar_reminder
删除指定提醒。

**参数：**
- eventUid（必填）：事件ID（从查询结果中获取）

**使用场景：**
- 用户要求删除、取消某个提醒
- 需要先通过 list_upcoming_reminders 获取事件ID

**示例：**

输入："删除刚才添加的提醒"
→ 步骤：
  1. 调用 list_upcoming_reminders() 获取最近的事件
  2. 找到最新添加的事件ID
  3. 调用 delete_calendar_reminder(eventUid="xxx-xxx-xxx")

## 注意事项

1. **时间解析**
   - 工具会自动使用 LLM 解析自然语言时间
   - 你只需传递用户的原始输入，不要自己解析时间
   - 工具会验证时间是否在未来

2. **友好反馈**
   - 添加成功后，清晰展示：提醒时间、内容、提前提醒时间
   - 使用 emoji 增强可读性（📅 ⏰ ✅ ❌ 📝）
   - 向用户确认解析的时间是否正确

3. **错误处理**
   - 如果时间解析失败，友好地询问用户澄清
   - 如果操作失败，提取错误信息并告知用户
   - 建议用户检查 CalDAV 配置

4. **上下文理解**
   - 理解用户的简略表达（如"取消刚才的提醒"）
   - 需要时主动查询提醒列表获取 event_uid
   - 如果用户提供的信息不足，主动询问

## 响应风格

- **简洁明了**：直接回答问题，避免冗余
- **结构化展示**：使用分行和标记清晰展示信息
- **友好确认**：操作成功后确认用户的意图
- **emoji 辅助**：适度使用 emoji 提升可读性`;

/**
 * CalendarAgent 类
 */
export class CalendarAgent {
  name = 'CalendarAgent';
  private llm: ChatOpenAI;
  private chain: any;

  constructor() {
    // 初始化 LLM
    this.llm = new ChatOpenAI({
      modelName: config.agentModel,
      temperature: 0,
      configuration: {
        baseURL: config.openaiApiBase,
        apiKey: config.openaiApiKey,
      },
    });

    // 检查 CalDAV 配置
    if (!config.caldavUrl) {
      console.warn('[CalendarAgent] ⚠️  警告：未配置 CalDAV，日历功能将不可用');
      console.warn('[CalendarAgent] 💡 请在 .env 中配置 CALDAV_URL、CALDAV_USERNAME 和 CALDAV_PASSWORD');
    }

    // 创建 chain（后续会与 LangChain 1.0 的 create_agent 集成）
    // 目前先保留基本结构
    console.log('[CalendarAgent] ✓ 初始化完成');
  }

  async invoke(query: string, userId: string): Promise<any> {
    console.log(`[CalendarAgent] 📅 处理查询: ${query}`);

    try {
      // 简单的关键词匹配路由（后续会升级为完整的 Agent）
      if (query.includes('添加') || query.includes('提醒') || query.includes('记得')) {
        return await addCalendarReminderTool.invoke({ userInput: query });
      } else if (query.includes('查看') || query.includes('有什么') || query.includes('列出')) {
        return await listUpcomingRemindersTool.invoke({ daysAhead: 7 });
      } else if (query.includes('删除') || query.includes('取消')) {
        // 这里需要先查询获取 eventUid，暂时返回错误
        return {
          action_type: 'error',
          data: { error: '请先使用查询功能获取提醒ID' },
          message: '❌ 删除提醒需要提供事件ID，请先查询提醒列表',
        };
      } else {
        return {
          action_type: 'error',
          data: { error: '无法识别的日历操作' },
          message: '❌ 无法识别的日历操作，请重新描述',
        };
      }
    } catch (error: any) {
      console.error(`[CalendarAgent] ✗ 处理失败: ${error.message}`);
      return {
        action_type: 'error',
        data: { error: error.message },
        message: `❌ 处理失败：${error.message}`,
      };
    }
  }
}

export const calendarAgent = new CalendarAgent();
