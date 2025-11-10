#!/usr/bin/env bun
/**
 * 端到端集成测试
 * 测试完整的用户使用流程
 */

import { pillAgentSupervisor } from '../src/agents/pill-agent-supervisor.ts';
import { pillDb } from '../src/core/database.ts';
import { searchEngine } from '../src/core/search-engine.ts';

console.log('🧪 AI Idea Pills 端到端集成测试\n');
console.log('='.repeat(60));

const TEST_USER = 'e2e_test_user';
let testsPassed = 0;
let testsFailed = 0;

/**
 * 测试工具函数
 */
async function runTest(testName: string, testFn: () => Promise<void>): Promise<void> {
  try {
    console.log(`\n📋 测试: ${testName}`);
    await testFn();
    console.log(`✅ 通过`);
    testsPassed++;
  } catch (error: any) {
    console.log(`❌ 失败: ${error.message}`);
    testsFailed++;
  }
}

/**
 * 主测试流程
 */
async function main() {
  console.log(`\n开始测试用户旅程...\n`);

  // ========== 场景 1: 记录物品位置 ==========
  console.log('\n【场景 1】用户记录物品位置');
  console.log('-'.repeat(60));

  await runTest('记录钱包位置', async () => {
    const result = await pillAgentSupervisor.invoke('钱包放在客厅桌上', TEST_USER);
    if (!result.success) throw new Error('记录失败');
    if (!result.message.includes('钱包')) throw new Error('消息不正确');
    console.log(`  → ${result.message}`);
  });

  await runTest('记录钥匙位置', async () => {
    const result = await pillAgentSupervisor.invoke('钥匙在书房抽屉里', TEST_USER);
    if (!result.success) throw new Error('记录失败');
    console.log(`  → ${result.message}`);
  });

  // ========== 场景 2: 查询物品位置 ==========
  console.log('\n【场景 2】用户查询物品位置');
  console.log('-'.repeat(60));

  await runTest('查询钱包在哪里', async () => {
    const result = await pillAgentSupervisor.invoke('钱包在哪里', TEST_USER);
    if (!result.success) throw new Error('查询失败');
    if (!result.message.includes('客厅桌上')) throw new Error('位置不正确');
    console.log(`  → ${result.message}`);
  });

  await runTest('查询钥匙在哪', async () => {
    const result = await pillAgentSupervisor.invoke('钥匙在哪', TEST_USER);
    if (!result.success) throw new Error('查询失败');
    if (!result.message.includes('书房')) throw new Error('位置不正确');
    console.log(`  → ${result.message}`);
  });

  // ========== 场景 3: 添加日历提醒 ==========
  console.log('\n【场景 3】用户添加日历提醒');
  console.log('-'.repeat(60));

  await runTest('添加明天的提醒', async () => {
    const result = await pillAgentSupervisor.invoke('明天上午10点提醒我开会', TEST_USER);
    if (!result.success) throw new Error('添加失败');
    if (!result.message.includes('提醒')) throw new Error('消息不正确');
    console.log(`  → ${result.message}`);
  });

  // ========== 场景 4: 保存链接和想法 ==========
  console.log('\n【场景 4】用户保存链接和想法');
  console.log('-'.repeat(60));

  await runTest('保存有趣的链接', async () => {
    const result = await pillAgentSupervisor.invoke(
      'https://example.com 这是一个有趣的网站',
      TEST_USER
    );
    if (!result.success) throw new Error('保存失败');
    console.log(`  → ${result.message}`);
  });

  await runTest('记录学习心得', async () => {
    const result = await pillAgentSupervisor.invoke(
      '今天学习了 TypeScript 的高级类型，收获很大',
      TEST_USER
    );
    if (!result.success) throw new Error('记录失败');
    console.log(`  → ${result.message}`);
  });

  // ========== 场景 5: 标记路由测试 ==========
  console.log('\n【场景 5】用户使用标记保存笔记');
  console.log('-'.repeat(60));

  await runTest('使用 #note 标记', async () => {
    const result = await pillAgentSupervisor.invoke(
      '#note 需要深入研究 LangChain 的 Agent 架构',
      TEST_USER
    );
    if (!result.success) throw new Error('保存失败');
    console.log(`  → ${result.message}`);
  });

  await runTest('GitHub URL 自动识别', async () => {
    const result = await pillAgentSupervisor.invoke(
      'https://github.com/anthropics/claude-code',
      TEST_USER
    );
    if (!result.success) throw new Error('保存失败');
    console.log(`  → ${result.message}`);
  });

  // ========== 场景 6: 数据查询和统计 ==========
  console.log('\n【场景 6】查询和统计数据');
  console.log('-'.repeat(60));

  await runTest('列出所有 Pills', async () => {
    const pills = pillDb.list({ userId: TEST_USER, limit: 100 });
    if (pills.length === 0) throw new Error('没有找到 Pills');
    console.log(`  → 找到 ${pills.length} 条记录`);
  });

  await runTest('按类型统计', async () => {
    const count = pillDb.count({ userId: TEST_USER });
    if (count === 0) throw new Error('统计失败');
    console.log(`  → 总计 ${count} 条记录`);
  });

  await runTest('搜索 Pills（精确匹配）', async () => {
    const result = await searchEngine.search({
      query: '钱包',
      userId: TEST_USER,
      searchMode: 'exact',
      limit: 10,
    });
    console.log(`  → 搜索到 ${result.total} 条相关记录`);
  });

  // ========== 测试总结 ==========
  console.log('\n' + '='.repeat(60));
  console.log('\n📊 测试总结\n');
  console.log(`总测试数: ${testsPassed + testsFailed}`);
  console.log(`✅ 通过: ${testsPassed}`);
  console.log(`❌ 失败: ${testsFailed}`);
  console.log(`成功率: ${((testsPassed / (testsPassed + testsFailed)) * 100).toFixed(2)}%`);

  if (testsFailed === 0) {
    console.log('\n🎉 所有测试通过！系统运行正常。\n');
    console.log('✨ AI Idea Pills 已准备就绪！\n');
  } else {
    console.log('\n⚠️  部分测试失败，请检查！\n');
    process.exit(1);
  }

  // 清理测试数据（可选）
  console.log('💡 提示：测试数据已保存在数据库中，用户ID: ' + TEST_USER);
  console.log('   如需清理，请手动删除数据库文件或使用特定用户ID查询\n');
}

main().catch((error) => {
  console.error('\n💥 测试执行失败:', error);
  process.exit(1);
});
