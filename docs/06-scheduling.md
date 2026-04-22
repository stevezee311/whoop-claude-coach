# 06 · launchd 定时调度

Webhook 保证数据实时落盘，但"教练报告"需要主动触发。方案：launchd 定时跑 shell 脚本，做两件事：

1. curl webhook server 强制生成今日 note（兜底，万一 webhook 漏了）
2. 触发 Claude 生成报告（通过 Dino Discord bot 或 Claude Code Remote）

## 6.1 两个触发脚本

创建 `~/Projects/whoop-claude-coach/launchd/trigger-morning.sh`:

```bash
#!/bin/bash
# 晨间：生成 daily note + 给 Discord 推一条 "跑 morning report" 的消息
set -e

# 1. 强制刷新 daily note（兜底）
curl -s http://localhost:3001/api/daily/today > /dev/null

# 2. 给 Dino Discord bot 发触发消息
#    把 WEBHOOK_URL 换成你的 Discord webhook URL
#    或换成 OpenClaw 的 CLI 调用
DISCORD_WEBHOOK="${DISCORD_COACH_WEBHOOK_URL}"
if [ -n "$DISCORD_WEBHOOK" ]; then
  curl -s -X POST "$DISCORD_WEBHOOK" \
    -H "Content-Type: application/json" \
    -d '{"content":"@Dino morning report"}' > /dev/null
fi

# 3. (可选) 直接调 Claude Code CLI 生成报告并写到 Obsidian
# claude-code --skill whoop-coach --prompt "morning report" \
#   --output ~/Obsidian/MainVault/Health/Coach-Reports/$(date +%Y-%m-%d)-morning.md

echo "[$(date)] Morning trigger done" >> ~/Library/Logs/whoop-coach.log
```

创建 `~/Projects/whoop-claude-coach/launchd/trigger-evening.sh`:

```bash
#!/bin/bash
set -e

curl -s http://localhost:3001/api/daily/today > /dev/null

DISCORD_WEBHOOK="${DISCORD_COACH_WEBHOOK_URL}"
if [ -n "$DISCORD_WEBHOOK" ]; then
  curl -s -X POST "$DISCORD_WEBHOOK" \
    -H "Content-Type: application/json" \
    -d '{"content":"@Dino evening report"}' > /dev/null
fi

# 周日晚额外触发一次 weekly review
if [ "$(date +%u)" = "7" ]; then
  curl -s -X POST "$DISCORD_WEBHOOK" \
    -H "Content-Type: application/json" \
    -d '{"content":"@Dino weekly review"}' > /dev/null
fi

echo "[$(date)] Evening trigger done" >> ~/Library/Logs/whoop-coach.log
```

给执行权限：

```bash
chmod +x ~/Projects/whoop-claude-coach/launchd/*.sh
```

## 6.2 launchd plist

晨间 07:00、晚间 22:00 触发。plist 在 `launchd/` 下，复制到 `~/Library/LaunchAgents/`：

```bash
cp ~/Projects/whoop-claude-coach/launchd/com.steve.whoop-coach-morning.plist \
   ~/Library/LaunchAgents/
cp ~/Projects/whoop-claude-coach/launchd/com.steve.whoop-coach-evening.plist \
   ~/Library/LaunchAgents/
```

编辑两个 plist，把路径和 `DISCORD_COACH_WEBHOOK_URL` 换成你自己的。

加载：

```bash
launchctl load ~/Library/LaunchAgents/com.steve.whoop-coach-morning.plist
launchctl load ~/Library/LaunchAgents/com.steve.whoop-coach-evening.plist

launchctl list | grep whoop-coach
```

测试立即触发：

```bash
launchctl start com.steve.whoop-coach-morning
tail -f ~/Library/Logs/whoop-coach.log
```

## 6.3 替代触发方式（按你的使用习惯挑一个）

| 方式 | 适合场景 | 备注 |
|---|---|---|
| Discord / Dino | 你已经在用 | 手机推送，一键读 |
| Claude Code Remote（iPad） | 早上起床在床上看 | 你已经配过了 |
| Telegram Bot | 不想用 Discord | 写个 5 行 Python 脚本即可 |
| macOS 通知中心 | 本地就能看完 | `osascript -e 'display notification ...'` |
| Apple Shortcuts | 想在 iOS 直接触发 | 创建一个 Shortcut 调用 `http://whoop.yourdomain.com/api/daily/today` |

## 6.4 失败报警

launchd 自身不会告诉你脚本失败了。加一个健康检查：

```bash
# ~/Projects/whoop-claude-coach/launchd/healthcheck.sh
#!/bin/bash
# 每小时跑一次，如果最近 24h 没有新 daily note，推送警报
LATEST=$(ls -t ~/Obsidian/MainVault/Health/Whoop/*.md 2>/dev/null | head -1)
if [ -z "$LATEST" ]; then
  echo "No daily notes found" | mail -s "Whoop Coach DOWN" you@example.com
  exit 1
fi

AGE=$(( ($(date +%s) - $(stat -f %m "$LATEST")) / 3600 ))
if [ "$AGE" -gt 24 ]; then
  curl -s -X POST "$DISCORD_COACH_WEBHOOK_URL" \
    -H "Content-Type: application/json" \
    -d "{\"content\":\"⚠️ Whoop daily note stale: ${AGE}h old\"}"
fi
```

再配一个每小时跑的 launchd 任务指向它。

## 6.5 时间表建议

根据你的作息调：

| 时间 | 动作 | 目的 |
|---|---|---|
| 07:00 | Morning report | 决定今天练不练、练什么 |
| 14:00 | （可选）Mid-day HRV check | 午后查一下数据，看能不能额外加一个训练 |
| 22:00 | Evening report | 今日复盘 + 明日预案 |
| 周日 22:00 | Weekly review | 周期化调整 |

如果你早睡/早训，把 Morning 调到 05:30；如果晚睡，Evening 调到 23:30。
