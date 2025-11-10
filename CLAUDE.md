# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概述

AI Idea Pills - 基于 Bun + TypeScript 的智能闪念胶囊系统。用户可以快速记录想法,系统会通过两层路由架构(关键词路由 + LLM 路由)自动分类并智能处理。

**核心功能**: 快速记录想法并自动分类为物品位置、日历提醒、想法笔记或链接收集,支持精确搜索和语义搜索。

## 核心技术栈

- **运行时**: Bun (>=1.0.0) - 所有命令使用 `bun` 而非 `node`
- **Web 框架**: Hono (轻量级 Web 框架)
- **数据库**: bun:sqlite (内置 SQLite) + FTS5 全文搜索
- **向量数据库**: Qdrant (可选,用于语义搜索)
- **AI 框架**: LangChain + OpenAI API
- **类型安全**: Zod 运行时验证

## 常用命令

```bash
# 开发模式 (热重载)
bun run dev

# 生产模式
bun run start

# 运行所有测试
bun test

# 运行单个测试文件 (测试前需先启动服务)
bun test_complete_flow.ts
bun test_intent_recognition.ts
bun test_location_query.ts

# 类型检查
bun run typecheck

# 安装依赖
bun install
```

## 核心架构

### 双入口设计

系统提供两个核心入口点:

- **Chat 入口** (`POST /api/v1/chat`): 纯聊天对话,不记录到数据库,由 `ChatAgent` 处理
- **Pill 入口** (`POST /api/v1/pill`): 记录想法,自动分类处理,由 `PillAgent` 路由到对应的 Agent

### 两层路由系统 (PillAgent)

`PillAgent` 使用两层路由架构识别用户意图,优先级从高到低:

1. **第一层: 关键词路由** (`src/core/keyword-router.ts`)
   - 基于正则表达式快速匹配关键词
   - 日历关键词 (提醒/明天/会议/下周等) → Calendar Agent
   - 性能极快,无 API 调用

2. **第二层: LLM 路由** (`src/agents/pill-agent.ts`)
   - 使用 LangChain `StructuredOutputParser` 进行意图识别
   - 分类为 4 种 Pill 类型:
     - `location` → Location Agent (物品位置记录/查询)
     - `reminder` → Calendar Agent (日历提醒)
     - `link` → Note Agent (URL 链接,包括 GitHub 项目分析)
     - `idea` → Note Agent (普通想法,包括 #note 标记的笔记)

### Agent 职责划分

每个 Agent 继承自 `BaseAgent` (`src/agents/base-agent.ts`),必须实现 `invoke()` 方法:

- **PillAgent** (`src/agents/pill-agent.ts`):
  - 中枢路由器,负责意图识别和分发
  - 使用 LangChain StructuredOutputParser
  - 调用对应的 Agent 并保存 Pill 到数据库

- **LocationAgent** (`src/agents/location-agent-full.ts`):
  - 处理物品位置的记录、更新和查询
  - 查询时先用 FTS5 精确搜索,失败后回退到向量语义搜索
  - 返回 `LocationData: { item, location, action }`

- **CalendarAgent** (`src/agents/calendar-agent.ts`):
  - 处理日历提醒,使用 `TimeParser` 解析时间
  - 可选集成 CalDAV 同步到日历应用
  - 返回 `ReminderData: { event, time, calendarId?, eventUid? }`

- **NoteAgent** (`src/agents/note-agent.ts`):
  - 处理想法、笔记和链接
  - 支持 GitHub URL 项目信息抓取
  - 返回 `IdeaData` 或 `LinkData`

- **ChatAgent** (`src/routes/chat.ts`):
  - 处理不记录的普通对话
  - 不创建 Pill,直接返回回复

### 数据存储架构

系统采用混合存储策略,支持精确搜索和语义搜索:

1. **SQLite** (`src/core/database.ts` + `src/core/database-schema.ts`):
   - 使用 `bun:sqlite` (Bun 内置,不要用 better-sqlite3)
   - 主表: `pills` (结构化数据,包含 JSON processedData)
   - FTS5 虚拟表: `pills_fts` (全文搜索索引)
   - WAL 模式支持并发读写
   - 数据文件: `./data/pills.db`

2. **Qdrant** (`src/core/vector-store.ts`):
   - Collection: `pills_{userId}` (每用户独立集合)
   - 向量维度: 1024 (Qwen3-Embedding-8B)
   - **可选组件**: 不配置 `QDRANT_URL` 会自动降级到仅 SQLite FTS5
   - 用于语义搜索,补充 FTS5 精确搜索

3. **搜索引擎** (`src/core/search-engine.ts`):
   - 统一封装搜索逻辑
   - `exact` 模式: 使用 SQLite FTS5
   - `semantic` 模式: 优先 Qdrant,回退到 FTS5

### API 路由

所有 API 路由在 `/api/v1/` 下,实现在 `src/routes/`:

- `POST /api/v1/chat` - 普通对话 (不记录,ChatAgent 处理)
- `POST /api/v1/pill` - 创建 Pill (记录,PillAgent 路由)
- `POST /api/v1/pill/search` - 搜索 Pill (支持 exact/semantic 两种模式)
- `GET /api/v1/pill/list` - 列出 Pill (支持分页和类型过滤)
- `GET /api/v1/pill/:id` - 获取单个 Pill

健康检查: `GET /health`

## 环境变量配置

参考 `.env.example` 文件,复制并修改为 `.env`。

### 必需配置

```bash
# OpenAI API (兼容 OpenAI 格式的任何端点)
OPENAI_API_BASE=https://api.siliconflow.cn/v1
OPENAI_API_KEY=your_api_key_here

# 模型配置
ROUTER_MODEL=Pro/deepseek-ai/DeepSeek-V3.1-Terminus  # 路由模型
AGENT_MODEL=Pro/deepseek-ai/DeepSeek-V3.1-Terminus   # Agent 模型
EMBEDDING_MODEL=Qwen/Qwen3-Embedding-8B              # 向量化模型

# 服务配置
PORT=8000
DATA_DIR=./data
```

### 可选配置

```bash
# Qdrant 向量数据库 (不配置会降级到仅 SQLite FTS5)
QDRANT_URL=http://localhost:6333
QDRANT_API_KEY=

# CalDAV 日历同步 (不配置则提醒仅存数据库)
CALDAV_URL=https://caldav.icloud.com
CALDAV_USERNAME=your_email@example.com
CALDAV_PASSWORD=your_app_specific_password
CALDAV_CALENDAR_NAME=AI Idea Pills

# Zep 对话记忆 (当前未使用)
ZEP_API_KEY=
ZEP_API_URL=
```

**注意**: Bun 会自动加载 `.env` 文件,不需要 `dotenv` 包。

## 数据模型 (src/core/types.ts)

### Pill 核心类型

```typescript
type PillType = 'location' | 'reminder' | 'idea' | 'link'
type PillStatus = 'processed' | 'pending' | 'failed'

interface Pill {
  id: string;              // nanoid 生成
  content: string;         // 用户原始输入
  pillType: PillType;
  status: PillStatus;
  userId: string;
  processedData?: ProcessedData;  // 根据 pillType 不同而不同
  errorMessage?: string;   // status=failed 时的错误信息
  createdAt: Date;
  updatedAt: Date;
}
```

### ProcessedData 联合类型

每种 Pill 类型有不同的处理结果,使用类型区分:

```typescript
type ProcessedData = LocationData | ReminderData | IdeaData | LinkData

LocationData: { type: 'location', item, location, action: 'created'|'updated'|'queried' }
ReminderData: { type: 'reminder', event, time, calendarId?, eventUid? }
IdeaData: { type: 'idea', tags?, summary? }
LinkData: { type: 'link', url, title?, description?, projectInfo? }
```

### Pill 操作模型 (src/core/pill-model.ts)

核心函数:
- `createPill()` - 创建新 Pill (status=pending)
- `markPillAsProcessed()` - 标记为已处理 (status=processed)
- `markPillAsFailed()` - 标记为失败 (status=failed)
- `pillToResponse()` - 转换为 API 响应格式 (添加 icon/color)

## 关键设计模式

1. **统一错误处理**:
   - 所有 Agent 异常都会被 `PillAgent` 捕获
   - 失败的 Pill 会被 `markPillAsFailed()` 标记,保存 errorMessage
   - 失败的 Pill 仍会存入数据库,便于调试

2. **类型安全**:
   - 所有 API 输入使用 Zod schema 验证 (`CreatePillInput`, `SearchPillInput`)
   - TypeScript 严格模式
   - ProcessedData 使用联合类型和类型区分器

3. **降级策略**:
   - Qdrant 不可用时自动降级到 SQLite FTS5
   - CalDAV 不可用时提醒仅存数据库
   - 向量化是异步非阻塞的,失败不影响主流程

4. **幂等性设计**:
   - Pill ID 使用 nanoid,全局唯一
   - CalDAV 事件使用 eventUid,可安全重复创建

5. **两层路由优化**:
   - 第一层关键词路由无 API 调用,极快
   - 第二层 LLM 路由使用 LangChain,结构化输出

## 测试

所有测试文件位于项目根目录,使用 Bun 内置测试框架。

### 测试文件

- `test_complete_flow.ts` - 完整流程测试 (Chat/Pill/Search)
- `test_intent_recognition.ts` - 路由意图识别测试
- `test_location_query.ts` - 位置查询场景测试
- `test_wallet_debug.ts` - 特定场景调试

### 运行测试

**重要**: 测试前必须先启动开发服务器 (因为测试通过 HTTP 调用 API)

```bash
# 终端1: 启动服务
bun run dev

# 终端2: 运行测试
bun test                        # 运行所有测试
bun test_complete_flow.ts       # 运行单个测试
```

## 开发注意事项

### Bun 特定

- **必须使用 `bun:sqlite`**,不要用 `better-sqlite3` (package.json 里有是历史遗留)
- **不需要 `dotenv`**,Bun 自动加载 `.env` 文件
- **所有命令用 `bun`**,不要用 `node` 或 `npm`

### Agent 开发

- 新 Agent 必须继承 `BaseAgent` 并实现 `invoke(query: string, userId: string)` 方法
- Agent 返回格式必须符合对应的 `ProcessedData` 类型 (LocationData/ReminderData/IdeaData/LinkData)
- 失败时抛出异常即可,`PillAgent` 会统一处理

### 数据模型

- 新增 Pill 类型需同时修改:
  1. `src/core/types.ts` (添加类型定义)
  2. `src/core/database-schema.ts` (数据库 schema)
  3. `src/agents/pill-agent.ts` (路由逻辑)
  4. `src/core/pill-model.ts` (pillToResponse 添加 icon/color)

### 路由系统

- 路由优先级: **关键词路由 > LLM 路由** (两层架构)
- 添加关键词路由: 修改 `src/core/keyword-router.ts`
- LLM 路由的 prompt 在 `src/agents/pill-agent.ts` 的 `PromptTemplate`

## 项目结构

```
ai-idea-pills/
├── src/
│   ├── agents/           # Agent 实现
│   │   ├── base-agent.ts           # Agent 基类
│   │   ├── pill-agent.ts           # 中枢路由 Agent
│   │   ├── location-agent-full.ts  # 位置 Agent
│   │   ├── calendar-agent.ts       # 日历 Agent
│   │   ├── note-agent.ts           # 笔记 Agent
│   │   └── chat-agent.ts           # 聊天 Agent
│   ├── core/             # 核心模块
│   │   ├── types.ts                # 类型定义
│   │   ├── config.ts               # 配置管理
│   │   ├── database.ts             # SQLite 封装
│   │   ├── database-schema.ts      # 数据库 schema
│   │   ├── vector-store.ts         # Qdrant 封装
│   │   ├── search-engine.ts        # 搜索引擎
│   │   ├── keyword-router.ts       # 关键词路由
│   │   ├── time-parser.ts          # 时间解析
│   │   ├── caldav-client.ts        # CalDAV 客户端
│   │   └── pill-model.ts           # Pill 模型操作
│   ├── routes/           # API 路由
│   │   ├── chat.ts                 # Chat API
│   │   └── pill.ts                 # Pill API
│   └── server.ts         # 主服务器入口
├── data/                 # 数据存储目录
│   └── pills.db          # SQLite 数据库
├── test_*.ts             # 测试文件
├── .env.example          # 环境变量示例
└── package.json
```

## 性能优化

- **关键词路由优先**: 无 API 调用,极快匹配日历类提醒
- **FTS5 全文搜索**: 适合精确关键词查询,速度快
- **语义搜索**: 适合模糊查询 ("钥匙在哪"),需要 Qdrant
- **混合搜索策略**: Location Agent 先用 FTS5,失败后回退到向量搜索
- **SQLite WAL 模式**: 支持并发读写,无锁冲突
- **异步向量化**: Pill 保存到 Qdrant 是异步的,不阻塞主流程



## 重要规则
- test开头的脚本不应该放在根目录，应该统一放在tests文件夹下
- 优先使用函数式编程，避免使用类
