/**
 * API 测试脚本
 * 测试所有 API 端点的基本功能
 */

const BASE_URL = 'http://localhost:8000';
const USER_ID = 'test_user';

async function testHealthCheck() {
  console.log('\n🏥 测试健康检查...');
  const response = await fetch(`${BASE_URL}/health`);
  const data = await response.json();

  console.log('  ✅ 状态:', data.status);
  console.log('  ✅ 版本:', data.version);

  if (data.status !== 'ok') {
    throw new Error('健康检查失败');
  }
}

async function testChat() {
  console.log('\n💬 测试普通对话...');
  const response = await fetch(`${BASE_URL}/api/v1/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: '什么是 Bun？',
      userId: USER_ID,
    }),
  });

  const data = await response.json();
  console.log('  ✅ 响应:', data.message.slice(0, 100) + '...');

  if (!data.success) {
    throw new Error('Chat 测试失败');
  }
}

async function testCreatePillLocation() {
  console.log('\n📍 测试创建位置记录 Pill...');
  const response = await fetch(`${BASE_URL}/api/v1/pill`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      content: '钥匙放在桌子上了',
      userId: USER_ID,
    }),
  });

  const data = await response.json();
  console.log('  ✅ Pill ID:', data.pill?.id);
  console.log('  ✅ Pill 类型:', data.pill?.pillType);
  console.log('  ✅ 消息:', data.message);

  if (!data.success) {
    throw new Error('创建位置 Pill 失败: ' + data.error);
  }

  return data.pill?.id;
}

async function testCreatePillReminder() {
  console.log('\n⏰ 测试创建提醒 Pill...');
  const response = await fetch(`${BASE_URL}/api/v1/pill`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      content: '下午3点提醒我开会',
      userId: USER_ID,
    }),
  });

  const data = await response.json();
  console.log('  ✅ Pill ID:', data.pill?.id);
  console.log('  ✅ Pill 类型:', data.pill?.pillType);
  console.log('  ✅ 消息:', data.message);

  if (!data.success) {
    throw new Error('创建提醒 Pill 失败: ' + data.error);
  }

  return data.pill?.id;
}

async function testCreatePillIdea() {
  console.log('\n💡 测试创建想法 Pill...');
  const response = await fetch(`${BASE_URL}/api/v1/pill`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      content: 'Bun 的性能真的很不错，值得在生产环境试试',
      userId: USER_ID,
    }),
  });

  const data = await response.json();
  console.log('  ✅ Pill ID:', data.pill?.id);
  console.log('  ✅ Pill 类型:', data.pill?.pillType);
  console.log('  ✅ 消息:', data.message);

  if (!data.success) {
    throw new Error('创建想法 Pill 失败: ' + data.error);
  }

  return data.pill?.id;
}

async function testListPills() {
  console.log('\n📋 测试列出 Pills...');
  const response = await fetch(`${BASE_URL}/api/v1/pill/list?userId=${USER_ID}&limit=10`);
  const data = await response.json();

  console.log('  ✅ Pills 数量:', data.pills?.length);
  console.log('  ✅ 总数:', data.total);
  console.log('  ✅ 有更多:', data.hasMore);

  if (!data.success) {
    throw new Error('列出 Pills 失败');
  }

  // 显示前3个 Pill
  if (data.pills && data.pills.length > 0) {
    console.log('\n  前3个 Pills:');
    data.pills.slice(0, 3).forEach((pill: any, i: number) => {
      console.log(`    ${i + 1}. ${pill.icon} ${pill.content.slice(0, 30)}...`);
    });
  }
}

async function testGetPill(pillId: string) {
  console.log(`\n🔍 测试获取单个 Pill (${pillId})...`);
  const response = await fetch(`${BASE_URL}/api/v1/pill/${pillId}`);
  const data = await response.json();

  console.log('  ✅ Pill 内容:', data.pill?.content);
  console.log('  ✅ Pill 类型:', data.pill?.pillType);

  if (!data.success) {
    throw new Error('获取 Pill 失败');
  }
}

async function testSearchPillsExact() {
  console.log('\n🔎 测试精确搜索...');
  const response = await fetch(`${BASE_URL}/api/v1/pill/search`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: '钥匙',
      userId: USER_ID,
      searchMode: 'exact',
    }),
  });

  const data = await response.json();
  console.log('  ✅ 搜索结果数量:', data.results?.length);
  console.log('  ✅ 总数:', data.total);

  if (data.results && data.results.length > 0) {
    console.log('  ✅ 第一个结果:', data.results[0].content);
  }

  if (!data.success) {
    throw new Error('精确搜索失败');
  }
}

async function testSearchPillsSemantic() {
  console.log('\n🧠 测试语义搜索...');
  console.log('  ⚠️  需要 Qdrant 支持，如果未配置会跳过');

  const response = await fetch(`${BASE_URL}/api/v1/pill/search`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: '钥匙在哪里？',
      userId: USER_ID,
      searchMode: 'semantic',
    }),
  });

  const data = await response.json();
  console.log('  ✅ 搜索结果数量:', data.results?.length);
  console.log('  ✅ AI 摘要:', data.answer || '无');

  if (data.results && data.results.length > 0) {
    console.log('  ✅ 第一个结果:', data.results[0].content);
    console.log('  ✅ 相关度:', data.results[0].relevanceScore);
  }
}

// 主测试函数
async function main() {
  console.log('🚀 开始 API 测试...');
  console.log('==================================');

  try {
    // 1. 健康检查
    await testHealthCheck();

    // 2. 测试对话
    await testChat();

    // 3. 创建不同类型的 Pills
    const locationPillId = await testCreatePillLocation();
    const reminderPillId = await testCreatePillReminder();
    const ideaPillId = await testCreatePillIdea();

    // 等待一下，让数据库写入完成
    await new Promise(resolve => setTimeout(resolve, 500));

    // 4. 列出 Pills
    await testListPills();

    // 5. 获取单个 Pill
    if (locationPillId) {
      await testGetPill(locationPillId);
    }

    // 6. 测试搜索
    await testSearchPillsExact();
    await testSearchPillsSemantic();

    console.log('\n==================================');
    console.log('✅ 所有测试通过！');
    console.log('==================================\n');
  } catch (error: any) {
    console.error('\n==================================');
    console.error('❌ 测试失败:', error.message);
    console.error('==================================\n');
    process.exit(1);
  }
}

// 检查服务是否启动
async function checkServer() {
  try {
    const response = await fetch(`${BASE_URL}/health`, {
      signal: AbortSignal.timeout(3000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

// 入口
(async () => {
  console.log('检查服务器是否启动...');
  const serverRunning = await checkServer();

  if (!serverRunning) {
    console.error('❌ 服务器未启动！');
    console.error('请先运行: bun run dev');
    process.exit(1);
  }

  await main();
})();
