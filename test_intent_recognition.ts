/**
 * 测试 PillAgent 意图识别
 * 验证 LangChain.js 实现是否能正确分类不同类型的 Pill
 */

const API_BASE = 'http://localhost:8000';

interface PillResponse {
  success: boolean;
  pill?: {
    id: string;
    content: string;
    pillType: string;
    status: string;
    processedData?: any;
  };
  message?: string;
  error?: string;
}

async function testPill(content: string, expectedType: string) {
  console.log(`\n📝 测试: "${content}"`);
  console.log(`   预期类型: ${expectedType}`);

  try {
    const response = await fetch(`${API_BASE}/api/v1/pill`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content,
        userId: 'test_user',
      }),
    });

    const result: PillResponse = await response.json();

    if (result.success && result.pill) {
      const actualType = result.pill.pillType;
      const match = actualType === expectedType ? '✅' : '❌';
      console.log(`   ${match} 实际类型: ${actualType}`);
      console.log(`   状态: ${result.pill.status}`);
      if (result.message) {
        console.log(`   消息: ${result.message}`);
      }
      return actualType === expectedType;
    } else {
      console.log(`   ❌ 失败: ${result.error || '未知错误'}`);
      return false;
    }
  } catch (error: any) {
    console.log(`   ❌ 请求失败: ${error.message}`);
    return false;
  }
}

async function main() {
  console.log('🧪 开始测试 PillAgent 意图识别（LangChain.js 版本）\n');
  console.log('=' .repeat(60));

  const tests = [
    // Location 类型测试
    { content: '钥匙放在客厅桌上了', expectedType: 'location' },
    { content: '我的手机在书房', expectedType: 'location' },
    { content: '钱包在哪？', expectedType: 'location' },

    // Reminder 类型测试
    { content: '明天下午3点提醒我开会', expectedType: 'reminder' },
    { content: '周五早上9点提醒我交报告', expectedType: 'reminder' },

    // Link 类型测试
    { content: 'https://github.com/langchain-ai/langgraphjs 这个项目不错', expectedType: 'link' },
    { content: '看到一篇好文章 https://example.com/article', expectedType: 'link' },

    // Idea 类型测试
    { content: '今天天气真好', expectedType: 'idea' },
    { content: '需要学习 TypeScript 的高级特性', expectedType: 'idea' },
  ];

  let passed = 0;
  let failed = 0;

  for (const test of tests) {
    const result = await testPill(test.content, test.expectedType);
    if (result) {
      passed++;
    } else {
      failed++;
    }
    await new Promise(resolve => setTimeout(resolve, 500)); // 避免请求过快
  }

  console.log('\n' + '='.repeat(60));
  console.log(`\n📊 测试结果: ${passed}/${tests.length} 通过`);
  console.log(`   ✅ 通过: ${passed}`);
  console.log(`   ❌ 失败: ${failed}`);

  if (failed === 0) {
    console.log('\n🎉 所有测试通过！意图识别正常工作。');
  } else {
    console.log('\n⚠️  部分测试失败，需要检查意图识别逻辑。');
  }
}

main().catch(console.error);
