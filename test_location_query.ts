/**
 * 测试 LocationAgent 查询功能
 */

const API_BASE = 'http://localhost:8000';

async function testLocationQuery() {
  console.log('🧪 测试 LocationAgent 查询功能\n');

  // 1. 先记录一个物品
  console.log('1️⃣ 记录钱包位置...');
  const recordResponse = await fetch(`${API_BASE}/api/v1/pill`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      content: '钱包放在卧室抽屉里',
      userId: 'test_user_2',
    }),
  });

  const recordResult = await recordResponse.json();
  console.log('   结果:', recordResult.success ? '✅' : '❌');
  console.log('   消息:', recordResult.message);
  console.log('   类型:', recordResult.pill?.pillType);

  // 等待一下
  await new Promise(resolve => setTimeout(resolve, 1000));

  // 2. 查询物品位置
  console.log('\n2️⃣ 查询钱包位置...');
  const queryResponse = await fetch(`${API_BASE}/api/v1/pill`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      content: '钱包在哪？',
      userId: 'test_user_2',
    }),
  });

  const queryResult = await queryResponse.json();
  console.log('   结果:', queryResult.success ? '✅' : '❌');
  console.log('   消息:', queryResult.message);
  console.log('   类型:', queryResult.pill?.pillType);
  if (!queryResult.success) {
    console.log('   错误:', queryResult.error);
  }

  // 3. 尝试其他查询方式
  console.log('\n3️⃣ 查询钱包位置（另一种说法）...');
  const query2Response = await fetch(`${API_BASE}/api/v1/pill`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      content: '我的钱包在哪里？',
      userId: 'test_user_2',
    }),
  });

  const query2Result = await query2Response.json();
  console.log('   结果:', query2Result.success ? '✅' : '❌');
  console.log('   消息:', query2Result.message);
  console.log('   类型:', query2Result.pill?.pillType);
  if (!query2Result.success) {
    console.log('   错误:', query2Result.error);
  }
}

testLocationQuery().catch(console.error);
