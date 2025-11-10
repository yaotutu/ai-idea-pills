#!/usr/bin/env bun
/**
 * ChatAgent 测试脚本
 * 测试独立对话系统功能
 */

import { chatAgent } from '../src/agents/chat-agent.ts';

console.log('🧪 ChatAgent 测试开始\n');
console.log('='.repeat(60));

const TEST_USER = 'chat_test_user';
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
  console.log(`\n开始测试 ChatAgent...\\n`);

  // ========== 测试 1: 基础对话 ==========
  console.log('\n【测试 1】基础对话');
  console.log('-'.repeat(60));

  await runTest('简单问候', async () => {
    const result = await chatAgent.invoke('你好，请介绍一下自己', TEST_USER);
    if (!result.success) throw new Error('对话失败');
    if (!result.message || result.message.length === 0) throw new Error('没有返回消息');
    console.log(`  → ${result.message.substring(0, 100)}...`);
  });

  await runTest('询问功能', async () => {
    const result = await chatAgent.invoke('你能做什么？', TEST_USER);
    if (!result.success) throw new Error('对话失败');
    console.log(`  → ${result.message.substring(0, 100)}...`);
  });

  // ========== 测试 2: 上下文对话 ==========
  console.log('\n【测试 2】上下文对话');
  console.log('-'.repeat(60));

  await runTest('设置上下文', async () => {
    const result = await chatAgent.invoke('我最喜欢的颜色是蓝色', TEST_USER);
    if (!result.success) throw new Error('对话失败');
    console.log(`  → ${result.message.substring(0, 100)}...`);
  });

  await runTest('引用上下文', async () => {
    const result = await chatAgent.invoke('我刚才说我喜欢什么颜色？', TEST_USER);
    if (!result.success) throw new Error('对话失败');
    if (!result.message.includes('蓝') && !result.message.includes('blue')) {
      throw new Error('未能记住上下文');
    }
    console.log(`  → ${result.message}`);
  });

  // ========== 测试 3: 技术问答 ==========
  console.log('\n【测试 3】技术问答');
  console.log('-'.repeat(60));

  await runTest('技术问题', async () => {
    const result = await chatAgent.invoke('什么是 Bun？', TEST_USER);
    if (!result.success) throw new Error('对话失败');
    console.log(`  → ${result.message.substring(0, 150)}...`);
  });

  // ========== 测试 4: 错误处理 ==========
  console.log('\n【测试 4】错误处理');
  console.log('-'.repeat(60));

  await runTest('空消息处理', async () => {
    try {
      // 这应该在路由层被拦截，但我们测试 Agent 层的健壮性
      const result = await chatAgent.invoke('', TEST_USER);
      // 如果没有抛出错误，检查是否有合理的响应
      if (result.success) {
        console.log(`  → Agent 处理了空消息: ${result.message.substring(0, 50)}...`);
      }
    } catch (error: any) {
      // 预期行为：可能会抛出错误
      console.log(`  → 正确拒绝了空消息: ${error.message}`);
    }
  });

  // ========== 测试 5: 会话管理 ==========
  console.log('\n【测试 5】会话管理');
  console.log('-'.repeat(60));

  await runTest('获取会话摘要', async () => {
    const summary = await chatAgent.getSessionSummary(TEST_USER);
    if (summary) {
      console.log(`  → 会话摘要: ${summary}`);
    } else {
      console.log(`  → 未启用 Zep Memory 或没有摘要`);
    }
  });

  // ========== 测试总结 ==========
  console.log('\n' + '='.repeat(60));
  console.log('\n📊 测试总结\n');
  console.log(`总测试数: ${testsPassed + testsFailed}`);
  console.log(`✅ 通过: ${testsPassed}`);
  console.log(`❌ 失败: ${testsFailed}`);
  console.log(`成功率: ${((testsPassed / (testsPassed + testsFailed)) * 100).toFixed(2)}%`);

  if (testsFailed === 0) {
    console.log('\n🎉 所有测试通过！ChatAgent 运行正常。\n');
  } else {
    console.log('\n⚠️  部分测试失败，请检查！\n');
    process.exit(1);
  }
}

main().catch((error) => {
  console.error('\n💥 测试执行失败:', error);
  process.exit(1);
});
