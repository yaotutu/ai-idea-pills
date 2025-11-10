/**
 * 调试"钱包在哪？"查询问题
 */

import { Database } from 'bun:sqlite';

const API_BASE = 'http://localhost:8000';

async function debugWalletQuery() {
  console.log('🔍 调试"钱包在哪？"查询问题\n');

  // 1. 检查数据库中的物品
  console.log('1️⃣ 检查数据库中的物品...');
  const db = new Database('./data/sqlite/items.db');
  const items = db.prepare('SELECT * FROM items WHERE user_id = ?').all('test_user') as any[];

  console.log(`   找到 ${items.length} 个物品：`);
  items.forEach(item => {
    console.log(`   - ${item.item} -> ${item.location}`);
  });

  // 2. 先记录"钥匙"
  console.log('\n2️⃣ 记录钥匙位置...');
  const recordResponse = await fetch(`${API_BASE}/api/v1/pill`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      content: '钥匙放在桌子上',
      userId: 'test_user',
    }),
  });

  const recordResult = await recordResponse.json();
  console.log(`   结果: ${recordResult.success ? '✅' : '❌'}`);
  console.log(`   消息: ${recordResult.message}`);

  // 等待一下
  await new Promise(resolve => setTimeout(resolve, 1000));

  // 3. 查询"钥匙在哪？"
  console.log('\n3️⃣ 查询"钥匙在哪？"...');
  const queryResponse = await fetch(`${API_BASE}/api/v1/pill`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      content: '钥匙在哪？',
      userId: 'test_user',
    }),
  });

  const queryResult = await queryResponse.json();
  console.log(`   结果: ${queryResult.success ? '✅' : '❌'}`);
  console.log(`   消息: ${queryResult.message}`);
  console.log(`   类型: ${queryResult.pill?.pillType}`);
  if (queryResult.pill?.processedData) {
    console.log(`   数据:`, queryResult.pill.processedData);
  }
  if (!queryResult.success) {
    console.log(`   错误: ${queryResult.error}`);
  }

  // 4. 查询数据库确认数据
  console.log('\n4️⃣ 再次检查数据库...');
  const itemsAfter = db.prepare('SELECT * FROM items WHERE user_id = ?').all('test_user') as any[];
  console.log(`   找到 ${itemsAfter.length} 个物品：`);
  itemsAfter.forEach(item => {
    console.log(`   - "${item.item}" -> "${item.location}"`);
  });

  db.close();
}

debugWalletQuery().catch(console.error);
