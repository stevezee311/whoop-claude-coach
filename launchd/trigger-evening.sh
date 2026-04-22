#!/bin/bash
# Whoop Coach · Evening Trigger
# 每日晚间：刷新 daily note + 触发 Claude evening report（周日额外跑 weekly review）
set -e

LOG=~/Library/Logs/whoop-coach.log

# 1. 刷新 daily note
curl -s http://localhost:3001/api/daily/today > /dev/null || {
  echo "[$(date)] ERROR: webhook server unreachable" >> "$LOG"
  exit 1
}

# 2. 触发 evening report
if [ -n "$DISCORD_COACH_WEBHOOK_URL" ]; then
  curl -s -X POST "$DISCORD_COACH_WEBHOOK_URL" \
    -H "Content-Type: application/json" \
    -d '{"content":"@Dino evening report — 今日复盘 + 明日预案"}' > /dev/null

  # 3. 周日额外跑 weekly review
  if [ "$(date +%u)" = "7" ]; then
    sleep 5
    curl -s -X POST "$DISCORD_COACH_WEBHOOK_URL" \
      -H "Content-Type: application/json" \
      -d '{"content":"@Dino weekly review — 本周趋势"}' > /dev/null
  fi
fi

echo "[$(date)] Evening trigger OK" >> "$LOG"
