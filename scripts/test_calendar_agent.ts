#!/usr/bin/env bun
/**
 * CalendarAgent 测试脚本
 * 测试时间解析和日历提醒功能
 */

import { parseTimeFromNaturalLanguage } from '../src/core/time-parser.ts';
import { calendarAgent } from '../src/agents/calendar-agent.ts';

console.log('🧪 CalendarAgent 测试开始\n');

// 测试时间解析
const testCases = [
  '明天上午八点提醒我拿充电器',
  '后天中午12点提醒我吃药',
  '下周五下午三点开会',
  '今天下午5点提醒我下班',
];

async function testTimeParser() {
  console.log('=== 测试 1: 时间解析功能 ===\n');

  for (const testCase of testCases) {
    try {
      console.log(`输入: "${testCase}"`);
      const result = await parseTimeFromNaturalLanguage(testCase);
      console.log(`✅ 解析成功:`);
      console.log(`   - 提醒内容: ${result.summary}`);
      console.log(`   - 时间: ${result.startTime.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}`);
      console.log(`   - 提前提醒: ${result.reminder_minutes} 分钟`);
      console.log(`   - 持续时间: ${result.duration_minutes} 分钟`);
    } catch (error: any) {
      console.log(`❌ 解析失败: ${error.message}`);
    }
    console.log('');
  }
}

async function testCalendarAgent() {
  console.log('=== 测试 2: CalendarAgent 集成 ===\n');

  const queries = [
    '明天上午九点提醒我开会',
    '查看我今天的提醒',
    '列出本周的安排',
  ];

  for (const query of queries) {
    try {
      console.log(`输入: "${query}"`);
      const result = await calendarAgent.invoke(query, 'test_user');
      console.log(`✅ 处理结果:`);
      console.log(`   - action_type: ${result.action_type}`);
      console.log(`   - message: ${result.message}`);
      if (result.data) {
        console.log(`   - data:`, result.data);
      }
    } catch (error: any) {
      console.log(`❌ 处理失败: ${error.message}`);
    }
    console.log('');
  }
}

async function main() {
  try {
    await testTimeParser();
    await testCalendarAgent();

    console.log('\n🎉 CalendarAgent 测试完成！');
    console.log('\n注意：');
    console.log('  - 完整的 CalDAV 功能需要配置 .env 中的 CalDAV 相关参数');
    console.log('  - 如果未配置 CalDAV，添加提醒功能将不可用');
    console.log('  - 时间解析功能可以正常工作，不依赖 CalDAV');
  } catch (error: any) {
    console.error('\n❌ 测试失败:', error.message);
    process.exit(1);
  }
}

main();
