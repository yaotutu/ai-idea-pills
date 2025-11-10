/**
 * 时间解析模块
 * 使用 LLM 从自然语言中提取时间信息
 */

import { ChatOpenAI } from '@langchain/openai';
import { StructuredOutputParser } from '@langchain/core/output_parsers';
import { PromptTemplate } from '@langchain/core/prompts';
import { z } from 'zod';
import { config } from '@/core/config.ts';

/**
 * 日历提醒模型
 */
const CalendarReminderSchema = z.object({
  summary: z.string().describe('提醒内容（简洁明了）'),
  datetime_iso: z.string().describe('提醒时间（ISO 8601格式：YYYY-MM-DDTHH:MM:SS）'),
  reminder_minutes: z.number().default(10).describe('提前提醒时间（分钟，默认10分钟）'),
  duration_minutes: z.number().default(30).describe('事件持续时间（分钟，默认30分钟）'),
});

export type CalendarReminder = z.infer<typeof CalendarReminderSchema> & {
  startTime: Date;
};

/**
 * 使用 LLM 从自然语言中提取时间信息
 */
export async function parseTimeFromNaturalLanguage(userInput: string): Promise<CalendarReminder> {
  const now = new Date();
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const nextWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const dayAfterTomorrow = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000);

  // LLM 和解析器
  const llm = new ChatOpenAI({
    modelName: config.agentModel,
    temperature: 0,
    configuration: {
      baseURL: config.openaiApiBase,
      apiKey: config.openaiApiKey,
    },
  });

  const parser = StructuredOutputParser.fromZodSchema(CalendarReminderSchema);

  const prompt = PromptTemplate.fromTemplate(
    `你是时间提取专家。从用户输入中提取日历提醒信息。

当前时间：{current_time}
当前日期：{current_date}
明天日期：{tomorrow_date}
后天日期：{day_after_tomorrow_date}
下周日期：{next_week_date}

请提取：
1. summary：提醒内容（简洁明了，去掉"提醒我"等词）
2. datetime_iso：提醒时间（ISO 8601格式：YYYY-MM-DDTHH:MM:SS）
3. reminder_minutes：提前提醒时间（分钟，默认10分钟）
4. duration_minutes：事件持续时间（分钟，默认30分钟）

时间转换规则：
- "明天" = {tomorrow_date}
- "后天" = {day_after_tomorrow_date}
- "下周" = {next_week_date}
- "上午X点" = T0X:00:00（如上午8点 = T08:00:00）
- "下午X点" = T(X+12):00:00（如下午3点 = T15:00:00）
- "晚上八点" = T20:00:00
- "中午" = T12:00:00
- 如果只说"明天"没说具体时间，默认上午9点

提醒时间提取：
- 如果用户说"提前X分钟提醒"，提取X
- 如果用户说"提前半小时"，设置为30分钟
- 如果用户说"提前一小时"，设置为60分钟
- 否则使用默认10分钟

示例：
输入："明天上午八点提醒我拿充电器"
输出：
- summary: "拿充电器"
- datetime_iso: "{tomorrow_date}T08:00:00"
- reminder_minutes: 10
- duration_minutes: 30

输入："下周五下午三点开会，提前半小时提醒我"
输出：
- summary: "开会"
- datetime_iso: "{next_week_date}T15:00:00"（根据当前日期计算下周五）
- reminder_minutes: 30
- duration_minutes: 30

用户输入：{user_input}

{format_instructions}

请直接输出 JSON，不要有其他文字。`
  );

  const chain = prompt.pipe(llm).pipe(parser);

  try {
    const result = await chain.invoke({
      user_input: userInput,
      current_time: now.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' }),
      current_date: now.toISOString().split('T')[0],
      tomorrow_date: tomorrow.toISOString().split('T')[0],
      day_after_tomorrow_date: dayAfterTomorrow.toISOString().split('T')[0],
      next_week_date: nextWeek.toISOString().split('T')[0],
      format_instructions: parser.getFormatInstructions(),
    });

    // 将 ISO 字符串转换为 Date 对象
    const startTime = new Date(result.datetime_iso);

    // 验证时间是否在未来
    if (startTime < now) {
      throw new Error(`提醒时间 ${startTime.toISOString()} 必须在未来`);
    }

    return {
      ...result,
      startTime,
    };
  } catch (error: any) {
    throw new Error(`无法解析时间：${error.message}`);
  }
}
