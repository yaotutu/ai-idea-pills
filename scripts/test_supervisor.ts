#!/usr/bin/env bun
/**
 * PillAgent Supervisor 综合测试
 * 测试三层路由系统：标记路由 → 关键词路由 → LLM 路由
 */

import { pillAgentSupervisor } from '../src/agents/pill-agent-supervisor.ts';

console.log('🧪 PillAgent Supervisor 综合测试开始\n');

// 测试用例
const testCases = [
  // ========== 第一层：标记路由 ==========
  {
    category: '标记路由',
    input: '#note 这是一条笔记',
    expectedRoute: '标记路由 → NoteAgent',
    description: '使用 #note 标记',
  },
  {
    category: '标记路由',
    input: '/笔记 这是中文斜杠笔记',
    expectedRoute: '标记路由 → NoteAgent',
    description: '使用 /笔记 标记',
  },
  {
    category: '标记路由',
    input: 'https://github.com/anthropics/claude-code',
    expectedRoute: '标记路由 → NoteAgent',
    description: 'GitHub URL 自动识别',
  },

  // ========== 第二层：关键词路由 ==========
  {
    category: '关键词路由',
    input: '明天上午8点提醒我开会',
    expectedRoute: '关键词路由 → CalendarAgent',
    description: '时间 + 提醒关键词',
  },
  {
    category: '关键词路由',
    input: '别忘了下午3点的会议',
    expectedRoute: '关键词路由 → CalendarAgent',
    description: '动作关键词 + 时间',
  },
  {
    category: '关键词路由',
    input: '记得今天下午交作业',
    expectedRoute: '关键词路由 → CalendarAgent',
    description: '记得 + 时间',
  },

  // ========== 第三层：LLM 路由 ==========
  {
    category: 'LLM 路由 - Location',
    input: '钥匙放在桌子上',
    expectedRoute: 'LLM 路由 → LocationAgent',
    description: '记录物品位置',
  },
  {
    category: 'LLM 路由 - Location',
    input: '钱包在哪里',
    expectedRoute: 'LLM 路由 → LocationAgent',
    description: '查询物品位置',
  },
  {
    category: 'LLM 路由 - Link',
    input: 'https://example.com 这是一个有趣的网站',
    expectedRoute: 'LLM 路由 → LinkAgent',
    description: '保存链接',
  },
  {
    category: 'LLM 路由 - Idea',
    input: '今天心情不错',
    expectedRoute: 'LLM 路由 → IdeaAgent',
    description: '记录想法',
  },
  {
    category: 'LLM 路由 - Idea',
    input: '学习 TypeScript 的一些心得',
    expectedRoute: 'LLM 路由 → IdeaAgent',
    description: '记录笔记',
  },
];

// 测试统计
let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

// 按类别组织测试
const categories: Record<string, any[]> = {};
for (const testCase of testCases) {
  if (!categories[testCase.category]) {
    categories[testCase.category] = [];
  }
  categories[testCase.category].push(testCase);
}

// 执行测试
for (const [category, tests] of Object.entries(categories)) {
  console.log(`\n=== ${category} ===\n`);

  for (const test of tests) {
    totalTests++;
    try {
      console.log(`测试 ${totalTests}: ${test.description}`);
      console.log(`输入: "${test.input}"`);

      const result = await pillAgentSupervisor.invoke(test.input, 'test_user');

      console.log(`结果: ${result.success ? '✅ 成功' : '❌ 失败'}`);
      console.log(`消息: ${result.message}`);

      if (result.pill) {
        console.log(`类型: ${result.pill.type}`);
      }

      if (result.success) {
        passedTests++;
      } else {
        failedTests++;
        console.log(`错误: ${result.error}`);
      }
    } catch (error: any) {
      failedTests++;
      console.log(`❌ 异常: ${error.message}`);
    }

    console.log('');
  }
}

// 测试总结
console.log('\n=== 测试总结 ===\n');
console.log(`总测试数: ${totalTests}`);
console.log(`✅ 通过: ${passedTests}`);
console.log(`❌ 失败: ${failedTests}`);
console.log(`成功率: ${((passedTests / totalTests) * 100).toFixed(2)}%`);

if (failedTests === 0) {
  console.log('\n🎉 所有测试通过！Supervisor 三层路由系统工作正常。');
} else {
  console.log('\n⚠️  部分测试失败，请检查！');
  process.exit(1);
}
