#!/usr/bin/env bun
/**
 * NoteAgent 快速测试
 */

import { noteAgent } from '../src/agents/note-agent.ts';

const TEST_USER = 'note_test_user';

console.log('🧪 NoteAgent 快速测试\n');

async function testNoteAgent() {
  console.log('测试 1: 保存普通笔记');
  const result1 = await noteAgent.invoke('这是一条测试笔记', TEST_USER);
  console.log('  结果:', result1.message);
  console.log('  成功:', result1.success ? '✅' : '❌');

  console.log('\n测试 2: 分析 GitHub 项目');
  const result2 = await noteAgent.invoke('vercel/next.js', TEST_USER);
  console.log('  结果:', result2.message);
  console.log('  成功:', result2.success ? '✅' : '❌');
  if (result2.repo) {
    console.log('  项目:', `${result2.repo.owner}/${result2.repo.name}`);
    console.log('  Stars:', result2.repo.stars);
  }

  console.log('\n测试 3: 列出笔记');
  const result3 = await noteAgent.listNotes(TEST_USER, 5);
  console.log('  找到笔记数:', result3.count);
  console.log('  成功:', result3.success ? '✅' : '❌');

  console.log('\n🎉 测试完成\n');
}

testNoteAgent().catch(console.error);
