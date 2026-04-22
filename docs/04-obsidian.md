# 04 · Obsidian Vault 结构 + 模板

## 4.1 目录布局

在你现有 vault 里建：

```
<你的 Vault 根>/
└── Health/
    ├── Whoop/
    │   ├── 2026-04-17.md      ← Webhook server 自动生成
    │   ├── 2026-04-16.md
    │   └── ...
    ├── 训练计划.md             ← 你手动填写，当作 Claude 教练的背景常量
    ├── 饮食基线.md             ← 同上
    └── Coach-Reports/          ← Claude 每次生成的报告存这里（可选）
        ├── 2026-04-17-morning.md
        └── 2026-04-17-evening.md
```

## 4.2 首次初始化

```bash
cd <your-vault-path>
mkdir -p Health/Whoop Health/Coach-Reports
```

把仓库里 `obsidian-templates/` 下的两个模板复制进去：

```bash
cp /path/to/whoop-claude-coach/obsidian-templates/训练计划.md Health/
cp /path/to/whoop-claude-coach/obsidian-templates/饮食基线.md Health/
```

然后**手动填充**这两份常量文件——它们是 Claude 做个性化教练的关键输入。

## 4.3 Obsidian 插件建议（可选但推荐）

- **Dataview** — 用来做趋势表。比如在一个 `Health/Whoop-Trends.md` 里写：
  ```dataview
  TABLE recovery_score, hrv_ms, sleep_performance_pct, strain
  FROM "Health/Whoop"
  SORT date DESC
  LIMIT 14
  ```
- **Templater** — 如果你想手动生成某天的空白模板
- **Charts** — 可视化 HRV/Recovery 趋势

## 4.4 让 Claude 读到这些文件

两个方案：

**方案 A（推荐）：Obsidian MCP Server**
你已经有 OpenClaw 经验。装一个 Obsidian MCP Server（比如 `smithery-ai/mcp-obsidian` 或 `MarkusPfundstein/mcp-obsidian`），指向你的 vault 路径。Claude 可以用自然语言读、搜、写你的笔记。

**方案 B：直接文件系统**
Claude Desktop / Claude Code 已经能读 macOS 文件系统。在会话里直接 `@` 文件或让 Claude 读路径即可。最简单但没有搜索能力。

## 4.5 数据存多久？

Webhook server 的 `obsidian-writer.ts` 不会删老文件，所以你会累积一个完整历史档案。一年下来大概 365 个 ~3KB 的文件，总共 1MB 量级，完全无压力。
