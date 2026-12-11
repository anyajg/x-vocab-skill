# x-vocab-skill

一个开源的技术英语学习 Skill：定时抓取 AI 技术账号的推文，筛出**半技术词**（通用词频高、但在技术语境下语义偏移的词，如 `leaky abstraction` 里的 `leaky`），用 LLM 生成当前语境下的精确释义、高频搭配和领域例句，再通过**飞书应用机器人**以交互卡片推送到用户私聊。用户点「已掌握」或「忽略」后，该词从此不再推送；发送 `/export` 可导出 Anki 兼容的 `.apkg`。

复习完全交给 Anki，本项目不实现自己的复习系统，也没有多用户管理后台。

## 技术栈

- Node.js 22 + TypeScript（ESM）
- SQLite 单文件持久化（`better-sqlite3`）
- Express 接收飞书回调 + `node-cron` 定时抓取
- 飞书**自建应用机器人**（支持卡片按钮回调，不是自定义 Webhook）
- OpenAI 兼容 LLM 接口（OpenAI / DeepSeek / 通义 / Ollama 均可）
- fxtwitter v2 公共接口抓取推文，不接 X 官方 API

## 快速开始

### Docker（推荐）

```bash
docker compose up --build
curl http://localhost:3000/healthz   # {"status":"ok"}
```

首次启动默认处于 **mock 模式**（`FEISHU_MOCK=true`、`LLM_MOCK=true`）：卡片和 LLM 结果只打印到日志，不需要任何凭证即可验证服务链路。要接入真实飞书和 LLM：

```bash
cp .env.example .env
# 编辑 .env：填入飞书凭证，设置 FEISHU_MOCK=false、LLM_MOCK=false
docker compose up --build
```

SQLite 文件持久化在宿主机 `./data/vocab.sqlite`（容器内 `/app/data/vocab.sqlite`）。

### 本地开发

```bash
npm install
cp .env.example .env       # 至少设置 FEISHU_MOCK=true、LLM_MOCK=true
npm run dev                # tsx watch，HTTP + cron
npm test                   # vitest
npm run cycle:once         # 手动跑一次完整链路（抓取→筛选→富化→推卡）
npm run build && npm start # 运行编译产物
```

## 飞书自建应用配置

1. 在[飞书开放平台](https://open.feishu.cn/)创建**企业自建应用**，启用「机器人」能力。
2. 开通权限：
   - `im:message`（或 `im:message:send_as_bot`）：发送消息
   - `im:resource`：上传/发送文件
   - 可选 `contact:user.id:readonly`：按手机号等解析 open_id
3. 事件订阅 → 请求地址填写 `https://你的域名/feishu/events`，设置 Encrypt Key 与 Verification Token，并添加事件：
   - `im.message.receive_v1`（接收私聊消息，用于注册与 `/export`）
   - `card.action.trigger`（卡片按钮回调）
4. 发布应用版本，权限变更需重新发布才生效。
5. 回调 URL 必须公网可达；本地开发可用 `ngrok` / `cloudflared` 暴露 `3000` 端口。
6. 用户首次私聊机器人即自动注册，随后按周期收到学习卡片。

签名校验使用原始请求字节计算 `SHA256(timestamp + nonce + encryptKey + rawBody)`，加密载荷用 AES-256-CBC 解密；这两步与 challenge 回显都在 `src/feishu/events.ts`。

## 环境变量

完整模板见 [.env.example](.env.example)。

| 变量 | 说明 | 默认值 |
|---|---|---|
| `PORT` | HTTP 端口 | `3000` |
| `LOG_LEVEL` | `debug/info/warn/error` | `info` |
| `DATABASE_PATH` | SQLite 文件路径 | `./data/vocab.sqlite` |
| `FEISHU_APP_ID` / `FEISHU_APP_SECRET` | 自建应用凭证 | 空 |
| `FEISHU_ENCRYPT_KEY` / `FEISHU_VERIFICATION_TOKEN` | 事件订阅安全配置 | 空 |
| `FEISHU_MOCK` | 只打印卡片不发送 | `false` |
| `LLM_BASE_URL` | OpenAI 兼容接口地址 | `https://api.openai.com/v1` |
| `LLM_API_KEY` / `LLM_MODEL` | LLM 凭证与模型 | 空 / `gpt-4o-mini` |
| `LLM_TIMEOUT_MS` | 请求超时 | `30000` |
| `LLM_MOCK` | 使用合成富化结果，不调用 LLM | `false` |
| `FX_ACCOUNTS` | 抓取账号，逗号分隔 | 空 |
| `FX_USER_AGENT` | 请求 fxtwitter 的 UA（缺失会 401） | `x-vocab-skill/1.0` |
| `FX_MAX_PAGES` | cursor 翻页上限 | `3` |
| `FX_MOCK_FILE` | fxtwitter v2 JSON fixture 路径，跳过联网 | 空 |
| `FETCH_CRON` | cron 表达式 | `0 */6 * * *` |
| `WORDS_PER_TWEET` | 每条推文最多选几个词 | `2` |

## 核心链路

```
cron / cycle:once
  → fetchTweets(since)              fxtwitter v2，按 author 过滤、增量去重
  → extractCandidates(text)         分词 → 词形还原 → CEFR/半技术词库打分
  → enrichCandidate(word, sentence) OpenAI 兼容 LLM，输出严格 JSON（失败重试一次）
  → insertProcessedTweet()          富化结果缓存在 enrichments JSON
  → fanOutToUsers()                 按每个用户的 known/learning/ignored 过滤
  → sendCard() + markPushed()       推交互卡片，写 learning_words

飞书回调
  → url_verification                challenge 回显
  → card.action.trigger             解析 {a: known|ignore, w: lemma}，回写画像 + toast
  → im.message.receive_v1           首次私聊注册；/export 生成 .apkg 并发文件消息
```

SQLite 表：`app_state`（水位）、`users`、`known_words`、`learning_words`、`ignored_words`、`processed_tweets`。`(open_id, lemma)` 复合主键保证不会重复推送同一个词。

## 常用命令

| 命令 | 用途 |
|---|---|
| `npm run dev` | 开发模式启动（HTTP + cron） |
| `npm run build` | 编译到 `dist/` 并复制 SQL/JSON 资源 |
| `npm start` | 运行编译产物 |
| `npm run cycle:once` | 手动执行一轮完整链路，便于调试 |
| `npm test` | 运行 vitest 测试 |

## Anki 导出

私聊发送 `/export`，机器人会先回复「正在生成…」，随后把 `.apkg` 作为文件消息发回。导入 Anki 后可见自定义笔记类型 `X Vocab Skill — Semi-technical Word`，字段为 `word / meaning / collocations / example`，正面显示单词、背面显示释义/搭配/例句。note ID 按用户与词稳定派生，重复导入会更新同一张卡而不是新建。

## 许可

代码：[MIT](LICENSE)。内置 NGSL/AWL 派生词表数据与署名要求见 [DATA_LICENSES.md](DATA_LICENSES.md)。
