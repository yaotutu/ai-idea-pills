/**
 * 完整流程测试：记录 → 查询 → 更新
 */

const API_BASE = 'http://localhost:8000';

interface PillResponse {
  success: boolean;
  pill?: {
    id: string;
    content: string;
    pillType: string;
    processedData?: any;
  };
  message?: string;
  error?: string;
}

async function testPill(description: string, content: string, userId: string = 'test_complete') {
  console.log(`\n${description}`);
  console.log(`  输入: "${content}"`);

  const response = await fetch(`${API_BASE}/api/v1/pill`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content, userId }),
  });

  const result: PillResponse = await response.json();
  console.log(`  ${result.success ? '✅' : '❌'} ${result.message || result.error}`);

  if (result.pill?.processedData) {
    const data = result.pill.processedData as any;
    if (data.action) {
      console.log(`  操作: ${data.action}`);
    }
  }

  await new Promise(resolve => setTimeout(resolve, 500));
  return result;
}

async function main() {
  console.log('🧪 完整流程测试\n');
  console.log('='.repeat(60));

  // Location 流程测试
  console.log('\n【物品位置管理】');
  await testPill('1️⃣ 记录物品位置', '钥匙放在玄关柜上');
  await testPill('2️⃣ 查询物品位置', '钥匙在哪？');
  await testPill('3️⃣ 更新物品位置', '钥匙放在书房桌上了');
  await testPill('4️⃣ 再次查询', '钥匙在哪？');

  // Reminder 流程测试
  console.log('\n【提醒管理】');
  await testPill('5️⃣ 设置提醒', '明天下午3点提醒我开会');
  await testPill('6️⃣ 设置另一个提醒', '周五早上9点提醒我交报告');

  // Link 流程测试
  console.log('\n【链接保存】');
  await testPill('7️⃣ 保存链接', 'https://github.com/langchain-ai/langgraphjs 很有用的项目');
  await testPill('8️⃣ 保存另一个链接', '看到好文章 https://docs.langchain.com');

  // Idea 流程测试
  console.log('\n【想法记录】');
  await testPill('9️⃣ 记录想法', '今天天气真好，适合出去走走');
  await testPill('🔟 记录另一个想法', '需要学习 TypeScript 的高级特性');

  console.log('\n' + '='.repeat(60));
  console.log('\n✨ 完整流程测试完成！');
  console.log('\n📊 测试覆盖：');
  console.log('  ✅ Location: 记录 → 查询 → 更新 → 再次查询');
  console.log('  ✅ Reminder: 多个提醒设置');
  console.log('  ✅ Link: 链接保存');
  console.log('  ✅ Idea: 想法记录');
}

main().catch(console.error);
