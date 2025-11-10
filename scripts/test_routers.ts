#!/usr/bin/env bun
/**
 * 路由系统测试脚本
 * 测试标记路由（TagParser）和关键词路由（KeywordRouter）
 */

import { TagParser } from '../src/core/tag-parser.ts';
import { KeywordRouter } from '../src/core/keyword-router.ts';

console.log('🧪 路由系统测试开始\n');

// ========== 测试 1: TagParser ==========
console.log('=== 测试 1: TagParser（标记路由）===\n');

const tagTestCases: Array<[string, boolean, string | null, string | null]> = [
  // [输入, 应该有标记, 期望的Agent, 期望的标记类型]
  ['#note 这是一条笔记', true, 'note_agent', 'note'],
  ['#笔记 这是一条中文笔记', true, 'note_agent', 'note'],
  ['/note 这是斜杠格式笔记', true, 'note_agent', 'note'],
  ['/笔记 这是斜杠中文笔记', true, 'note_agent', 'note'],
  ['#github https://github.com/owner/repo', true, 'note_agent', 'github'],
  ['https://github.com/owner/repo', true, 'note_agent', 'auto_github'],
  ['github.com/owner/repo', true, 'note_agent', 'auto_github'],
  ['owner/repo', true, 'note_agent', 'auto_github'],
  ['这是一条普通消息', false, null, null],
  ['明天提醒我开会', false, null, null],
];

let tagPassed = 0;
let tagFailed = 0;

for (const [input, shouldHaveTag, expectedAgent, expectedTagType] of tagTestCases) {
  const result = TagParser.parse(input);
  const isCorrect =
    result.hasTag === shouldHaveTag &&
    result.targetAgent === expectedAgent &&
    result.tagType === expectedTagType;

  if (isCorrect) {
    console.log(`✅ "${input}"`);
    console.log(
      `   → Agent: ${result.targetAgent}, TagType: ${result.tagType}, Clean: "${result.cleanMessage}"`
    );
    tagPassed++;
  } else {
    console.log(`❌ "${input}"`);
    console.log(
      `   期望: hasTag=${shouldHaveTag}, agent=${expectedAgent}, type=${expectedTagType}`
    );
    console.log(
      `   实际: hasTag=${result.hasTag}, agent=${result.targetAgent}, type=${result.tagType}`
    );
    tagFailed++;
  }
  console.log('');
}

console.log(`TagParser 测试结果: ${tagPassed}/${tagTestCases.length} 通过\n`);

// ========== 测试 2: KeywordRouter ==========
console.log('=== 测试 2: KeywordRouter（关键词路由）===\n');

const keywordTestCases: Array<[string, boolean, string]> = [
  // [输入, 应该匹配, 期望的Agent]
  // 应该匹配的
  ['明天上午8点提醒我开会', true, 'calendar_agent'],
  ['下午3点提醒我拿充电器', true, 'calendar_agent'],
  ['别忘了明天的会议', true, 'calendar_agent'],
  ['记得今天下午交作业', true, 'calendar_agent'],
  ['#提醒 明天开会', true, 'calendar_agent'],
  ['周五下午有什么安排', true, 'calendar_agent'],
  ['今天的日程是什么', true, 'calendar_agent'],

  // 不应该匹配的
  ['明天天气怎么样', false, ''],
  ['明天吃什么', false, ''],
  ['早上好', false, ''],
  ['晚上好', false, ''],
  ['今天心情不好', false, ''],
  ['钥匙在哪里', false, ''],
  ['这是一条普通消息', false, ''],
];

const keywordResults = KeywordRouter.test(keywordTestCases);

console.log(
  `KeywordRouter 测试结果: ${keywordResults.passed}/${keywordResults.total} 通过\n`
);

// 显示详细结果
for (const detail of keywordResults.details) {
  if (detail.passed) {
    console.log(`✅ "${detail.message}"`);
    console.log(`   → Agent: ${detail.actual.agent}, 关键词: ${detail.keywords.join(', ')}`);
  } else {
    console.log(`❌ "${detail.message}"`);
    console.log(
      `   期望: matched=${detail.expected.matched}, agent=${detail.expected.agent}`
    );
    console.log(
      `   实际: matched=${detail.actual.matched}, agent=${detail.actual.agent}`
    );
    console.log(`   关键词: ${detail.keywords.join(', ')}`);
  }
  console.log('');
}

// ========== 总结 ==========
console.log('=== 测试总结 ===\n');

const totalTests = tagTestCases.length + keywordTestCases.length;
const totalPassed = tagPassed + keywordResults.passed;
const totalFailed = tagFailed + keywordResults.failed;

console.log(`总测试数: ${totalTests}`);
console.log(`✅ 通过: ${totalPassed}`);
console.log(`❌ 失败: ${totalFailed}`);
console.log(`成功率: ${((totalPassed / totalTests) * 100).toFixed(2)}%`);

if (totalFailed === 0) {
  console.log('\n🎉 所有测试通过！');
} else {
  console.log('\n⚠️  部分测试失败，请检查！');
  process.exit(1);
}
