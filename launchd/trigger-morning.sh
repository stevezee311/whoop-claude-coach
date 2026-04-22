#!/bin/bash
# Whoop Coach · Morning Trigger
# 每日晨间：刷新 daily note + 触发 Claude morning report
set -e

LOG=~/Library/Logs/whoop-coach.log

# 1. 强制刷新 daily note（兜底，防止 webhook 漏报）
curl -s http://localhost:3001/api/daily/today > /dev/null || {
  echo "[$(date)] ERROR: webhook server unreachable" >> "$LOG"
  exit 1
}

# 2. 给 Dino Discord bot 发触发消息
if [ -n "$DISCORD_COACH_WEBHOOK_URL" ]; then
  curl -s -X POST "$DISCORD_COACH_WEBHOOK_URL" \
    -H "Content-Type: application/json" \
    -d '{"content":"@Dino morning report — 今日训练判读"}' > /dev/null
fi

# 3. (可选) 本地 Claude Code CLI 直接生成报告并存档
# 取消下面注释即可启用
# REPORT_DIR=~/Obsidian/MainVault/Health/Coach-Reports
# mkdir -p "$REPORT_DIR"
# claude-code --skill whoop-coach \
#   --prompt "morning report" \
#   > "$REPORT_DIR/$(date +%Y-%m-%d)-morning.md"

echo "[$(date)] Morning trigger OK" >> "$LOG"
