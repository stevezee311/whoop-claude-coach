# 05 · whoop-coach Skill 安装

## 5.1 装到 OpenClaw / Claude Code

你已经熟的路径。把整个 `whoop-coach/` 目录复制到你 skills 根：

```bash
# OpenClaw
cp -r /path/to/whoop-claude-coach/claude-skill/whoop-coach \
      ~/.openclaw/skills/

# Claude Code（用户级 skill）
cp -r /path/to/whoop-claude-coach/claude-skill/whoop-coach \
      ~/.claude/skills/
```

## 5.2 装到 Claude.ai（Web/Desktop）

Claude.ai 目前可以通过"技能"（Skills）功能上传 skill 文件夹：

1. Claude.ai 侧边栏 → Skills（或 Settings → Skills）
2. Create custom skill → Upload folder
3. 选择 `whoop-coach/` 文件夹上传

上传后在任何对话里启用该 skill。

## 5.3 验证触发

开一个新对话，说：

> "今日训练"

或

> "morning report"

Claude 应该自动：
1. 识别到 whoop-coach skill 被触发
2. 去读 `Health/Whoop/<today>.md`、`Health/训练计划.md`、`Health/饮食基线.md`
3. 按 SKILL.md 里的 Morning Report 模板输出

如果没触发：
- 检查 SKILL.md 的 frontmatter `name` 和 `description` 是否完整
- 确认 skill 在当前 workspace / project 是 enabled 状态
- 加更具体的触发词，比如"给我一份 whoop 晨间报告"

## 5.4 让 Claude 能真的读到文件

前面 `04-obsidian.md` 里提到两种方式：

**Obsidian MCP Server（推荐）**

在 Claude Desktop config 里加：

```json
{
  "mcpServers": {
    "obsidian": {
      "command": "npx",
      "args": [
        "-y",
        "@smithery/cli@latest",
        "run",
        "@MarkusPfundstein/mcp-obsidian"
      ],
      "env": {
        "OBSIDIAN_VAULT_PATH": "/Users/steve/Obsidian/MainVault"
      }
    }
  }
}
```

或用你已经跑起来的 OpenClaw 里的 Obsidian 集成。

**直接 filesystem MCP**

更通用：

```json
{
  "mcpServers": {
    "filesystem": {
      "command": "npx",
      "args": [
        "-y",
        "@modelcontextprotocol/server-filesystem",
        "/Users/steve/Obsidian/MainVault/Health"
      ]
    }
  }
}
```

只暴露 `Health/` 子目录，更安全。

## 5.5 调优建议

跑两周后，回头改 SKILL.md。常见要调的：

- **档位阈值**：你的个人基线和 Whoop 默认可能有差异（比如你 HRV 天生低/高）。调整档位。
- **红旗规则**：根据你的训练风格，某些"红旗"可能并不报警。删掉或换成你真正关心的。
- **建议模板**：如果某些建议你从来不用（比如"睡前镁"），删了它，让 Claude 少废话。

把 SKILL.md 放 git 管起来，每次改留 commit，便于回滚。
