# AI Idea Pills 💊

AI-powered Idea Pills - 基于 Bun + TypeScript 的闪念胶囊系统，快速捕捉、智能整理、轻松检索你的灵光一现。

## ✨ 特性

- 🚀 **极速性能**: 基于 Bun 运行时，比 Node.js 快 3-4 倍
- 💊 **智能分类**: AI 自动识别并分类你的想法（位置、提醒、想法、链接）
- 🔍 **混合搜索**: 支持精确搜索（FTS5）和语义搜索（Qdrant 向量库）
- 🤖 **多 Agent 架构**: 专门的 Agent 处理不同类型的任务
- 📱 **移动友好**: 三 Tab 设计（Chat / Pills / Search），底部操作栏
- 🔒 **类型安全**: 完整的 TypeScript 类型定义
- 🌐 **RESTful API**: 标准 JSON API，易于集成

## 🏗️ 架构

```
┌─────────────────────────────────────────────────────┐
│                   用户输入                           │
└─────────────────┬───────────────────────────────────┘
                  │
        ┌─────────┴─────────┐
        │   Chat Tab        │   普通对话（不记录）
        │   Pills Tab       │   创建胶囊（永久记录）
        │   Search Tab      │   搜索胶囊
        └─────────┬─────────┘
                  │
        ┌─────────┴─────────┐
        │   API 路由层       │
        │  /api/v1/chat     │
        │  /api/v1/pill     │
        │  /api/v1/pill/search │
        └─────────┬─────────┘
                  │
        ┌─────────┴─────────┐
        │   PillAgent       │  ← 中枢，负责意图识别
        └─────────┬─────────┘
                  │
    ┌─────────────┼─────────────┐
    │             │             │
┌───▼───┐    ┌───▼───┐    ┌───▼───┐
│Location│    │Reminder│   │ Idea  │
│ Agent  │    │ Agent  │   │ Agent │
└────────┘    └────────┘   └───────┘
    │             │             │
┌───▼─────────────▼─────────────▼───┐
│     SQLite + Qdrant 存储层         │
└────────────────────────────────────┘
```

## 🚀 快速开始

### 前置要求

- [Bun](https://bun.sh) >= 1.0.0
- [Qdrant](https://qdrant.tech) (可选，用于语义搜索)

### 安装

```bash
# 安装依赖
bun install

# 复制环境变量配置
cp .env.example .env

# 编辑 .env，填入你的 API Key
vim .env
```

### 配置环境变量

编辑 `.env` 文件：

```bash
# 必需配置
OPENAI_API_BASE=https://api.siliconflow.cn/v1
OPENAI_API_KEY=your_api_key_here
ROUTER_MODEL=Pro/deepseek-ai/DeepSeek-V3.1-Terminus
AGENT_MODEL=Pro/deepseek-ai/DeepSeek-V3.1-Terminus
EMBEDDING_MODEL=Qwen/Qwen3-Embedding-8B

# 可选：Qdrant（不配置会降级到仅 SQLite）
QDRANT_URL=http://localhost:6333
```

### 启动服务

```bash
# 开发模式（热重载）
bun run dev

# 生产模式
bun run start
```

服务启动后访问：
- **Health Check**: http://localhost:8000/health
- **API 文档**: http://localhost:8000/

## 📖 API 使用

### 1. 普通对话

```bash
curl -X POST http://localhost:8000/api/v1/chat \
  -H "Content-Type: application/json" \
  -d '{
    "message": "什么是 Bun？",
    "userId": "user_123"
  }'
```

### 2. 创建 Pill

```bash
# 位置记录
curl -X POST http://localhost:8000/api/v1/pill \
  -H "Content-Type: application/json" \
  -d '{
    "content": "钥匙放在桌子上了",
    "userId": "user_123"
  }'
```

### 3. 搜索 Pill

```bash
# 语义搜索
curl -X POST http://localhost:8000/api/v1/pill/search \
  -H "Content-Type: application/json" \
  -d '{
    "query": "钥匙在哪？",
    "userId": "user_123",
    "searchMode": "semantic"
  }'
```

### 4. 列出 Pills

```bash
curl "http://localhost:8000/api/v1/pill/list?userId=user_123&limit=20"
```

## 🎨 Pill 类型

| 类型 | 图标 | 颜色 | 说明 | 示例 |
|------|------|------|------|------|
| `location` | 📍 | 蓝色 | 物品位置记录 | "钥匙放在桌子上" |
| `reminder` | ⏰ | 橙色 | 提醒事项 | "下午3点提醒我开会" |
| `idea` | 💡 | 黄色 | 想法笔记 | "Bun 性能很不错" |
| `link` | 🔗 | 绿色 | 链接/项目 | "https://github.com/..." |

## 🔧 开发

### 项目结构

```
ai-idea-pills/
├── src/
│   ├── agents/            # Agent 实现
│   ├── core/              # 核心模块
│   ├── routes/            # API 路由
│   └── server.ts          # 主服务器
├── data/                  # 数据存储
├── tests/                 # 测试
└── package.json
```

## 📊 性能

相比 Python + Flask 版本：

| 指标 | Python | Bun | 提升 |
|------|--------|-----|------|
| 启动时间 | 2-3s | 0.5s | **4-6x** |
| 简单请求 | 50ms | 20ms | **2.5x** |
| 并发能力 | 600 req/s | 1500 req/s | **2.5x** |

## 📄 License

MIT

---

**灵感来源**: 罗永浩的闪念胶囊（Smartisan OS）
