# Whoop × Claude 教练系统（Path B）

> Mac mini 24/7 守护 → Whoop Webhook → Obsidian Knowledge Layer → Claude 教练 Skill

## 架构图

```
┌──────────────┐    Webhook     ┌────────────────────────┐
│  Whoop Cloud │ ─────────────► │ Cloudflare Tunnel      │
└──────────────┘   (HTTPS)      │  (公网入口)            │
                                 └───────────┬────────────┘
                                             │
                                             ▼
                                 ┌────────────────────────┐
                                 │ Mac mini               │
                                 │  ┌──────────────────┐  │
                                 │  │ Webhook Server   │  │
                                 │  │  (Bun/TS)        │  │
                                 │  │  :3001           │  │
                                 │  └────────┬─────────┘  │
                                 │           │ 写入 MD     │
                                 │           ▼            │
                                 │  ┌──────────────────┐  │
                                 │  │ Obsidian Vault   │  │
                                 │  │  /Health/Whoop/  │  │
                                 │  │  /Health/训练计划│  │
                                 │  │  /Health/饮食基线│  │
                                 │  └────────┬─────────┘  │
                                 └───────────┼────────────┘
                                             │ 读取
                                             ▼
                                 ┌────────────────────────┐
                                 │ Claude（桌面/Code/iPad）│
                                 │  + whoop-coach skill   │
                                 │  → 晨间/晚间/周度报告   │
                                 └────────────────────────┘
```

## 时间预算（专注工时）

| 阶段 | 工时 | 说明 |
|---|---|---|
| 1. Whoop Developer App + 首次 OAuth | 30 min | 注册、拿 Client ID/Secret、跑通授权 |
| 2. Webhook Server 部署到 Mac mini | 45 min | `bun install` + `.env` + 启动 |
| 3. Cloudflare Tunnel 打通公网 | 30 min | `cloudflared` + DNS 记录 |
| 4. Whoop Webhook 注册 + 握手验证 | 20 min | 在 Developer Dashboard 填 URL |
| 5. Obsidian 模板 + 训练计划/饮食基线初始化 | 45 min | 填你自己的内容 |
| 6. whoop-coach Skill 装入 Claude | 15 min | 复制到 `~/.claude/skills/` |
| 7. launchd 晨晚推送 | 30 min | plist 上车 |
| 8. 端到端联调 + prompt 微调 | 2-3 小时 | 跑一周你会想调三次 |
| **合计** | **~6-8 小时** | 一个周末（或 2-3 个晚上）可收敛到 v1 |

Prompt 长期迭代另算——真正"好用"的教练感通常要 2-4 周根据你的数据反馈调 SKILL.md。

## 部署顺序

按 `docs/01-whoop-setup.md` → `docs/02-webhook-deploy.md` → `docs/03-tunnel.md` → `docs/04-obsidian.md` → `docs/05-skill-install.md` → `docs/06-scheduling.md` 依次走。

每个文档都是 copy-paste ready 的。

## 关键设计决策

1. **Webhook 而非轮询**：Whoop 数据延迟产生（比如早上睡眠数据要到起床后 10-30 分钟才出），Webhook 驱动比定时轮询更准。
2. **Obsidian 作为唯一真相源**：所有健康数据沉淀到 Markdown，Claude 既能当日读也能做 30 天趋势分析，且你人肉也能翻。
3. **Skill 分三档触发**（晨/晚/周），每档模板固定——保证每次输出格式一致，方便你做长期对比。
4. **"训练计划 + 饮食基线"作为常量文件**：Claude 不是每次重新问你练什么、吃什么，而是把你的周期化计划当背景读进去。这是"教练感"的核心。
5. **Green/Yellow/Red 三档强度调整**：基于 Recovery % 的简单决策规则，避免过度复杂的算法，可解释性强。

## 文件清单

```
whoop-claude-coach/
├── README.md                              ← 你在这
├── docs/
│   ├── 01-whoop-setup.md                 Whoop Dev App 创建 + OAuth
│   ├── 02-webhook-deploy.md              Webhook server 部署
│   ├── 03-tunnel.md                      Cloudflare Tunnel
│   ├── 04-obsidian.md                    Vault 结构 + 模板
│   ├── 05-skill-install.md               装 whoop-coach skill
│   └── 06-scheduling.md                  launchd 定时
├── webhook-server/                       Bun + TypeScript
│   ├── package.json
│   ├── tsconfig.json
│   ├── .env.example
│   └── src/
│       ├── index.ts                      HTTP server + webhook handler
│       ├── whoop-client.ts               Whoop API v2 client
│       ├── oauth.ts                      OAuth flow + token refresh
│       ├── obsidian-writer.ts            Markdown 生成 + 写入 vault
│       └── types.ts                      Whoop API 类型
├── obsidian-templates/
│   ├── Whoop-Daily-Template.md           每日 note 模板
│   ├── 训练计划.md                        你的周期化计划骨架
│   └── 饮食基线.md                        热量/宏量营养素基线
├── claude-skill/
│   └── whoop-coach/
│       └── SKILL.md                      教练 skill 本体
├── launchd/
│   ├── com.steve.whoop-coach-morning.plist
│   └── com.steve.whoop-coach-evening.plist
└── cloudflare-tunnel/
    └── config.yml                        Tunnel 配置样板
```
