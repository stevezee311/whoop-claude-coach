# 02 · Webhook Server 部署

## 2.1 前置条件

Mac mini 上已经装好：

- Bun (`curl -fsSL https://bun.sh/install | bash`)
- （可选但推荐）Node.js 作为兜底

## 2.2 安装

```bash
# 假设你把项目 clone 到 ~/Projects/
cd ~/Projects/whoop-claude-coach/webhook-server

bun install

cp .env.example .env
# 编辑 .env，填上：
#   WHOOP_CLIENT_ID
#   WHOOP_CLIENT_SECRET
#   OBSIDIAN_VAULT_PATH（你 vault 根目录的绝对路径）
#   TOKEN_ENCRYPTION_KEY（随便生一个 32+ 字符的字符串）
```

生成加密密钥的一个办法：

```bash
openssl rand -hex 32
```

## 2.3 首次启动 + OAuth

```bash
bun run src/index.ts
# [server] listening on :3001
# [server] authenticated: false
# [server] 👉 visit http://localhost:3001/auth/start to authorize
```

浏览器打开 http://localhost:3001/auth/start → 跳到 Whoop → 授权 → 回调 → 看到「✅ Whoop 授权成功！」。

然后 curl 一下验证：

```bash
curl http://localhost:3001/api/recovery/latest | jq
# 应该返回最近一次的 recovery 对象
```

再试试强制生成今天的 daily note：

```bash
curl http://localhost:3001/api/daily/today | jq
# { "ok": true, "date": "2026-04-17", "path": "/Users/steve/.../2026-04-17.md" }
```

打开 Obsidian，去 `Health/Whoop/2026-04-17.md`，你应该看到今天的完整报告。

## 2.4 跑成后台服务（launchd）

创建 `~/Library/LaunchAgents/com.steve.whoop-webhook.plist`：

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>com.steve.whoop-webhook</string>
  <key>ProgramArguments</key>
  <array>
    <string>/Users/steve/.bun/bin/bun</string>
    <string>run</string>
    <string>/Users/steve/Projects/whoop-claude-coach/webhook-server/src/index.ts</string>
  </array>
  <key>WorkingDirectory</key>
  <string>/Users/steve/Projects/whoop-claude-coach/webhook-server</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key>
    <string>/Users/steve/.bun/bin:/usr/local/bin:/usr/bin:/bin</string>
  </dict>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
  <key>StandardOutPath</key>
  <string>/Users/steve/Library/Logs/whoop-webhook.log</string>
  <key>StandardErrorPath</key>
  <string>/Users/steve/Library/Logs/whoop-webhook.err.log</string>
</dict>
</plist>
```

加载：

```bash
launchctl load ~/Library/LaunchAgents/com.steve.whoop-webhook.plist
launchctl list | grep whoop
tail -f ~/Library/Logs/whoop-webhook.log
```

## 2.5 目录结构

```
webhook-server/
├── .env              ← 你的敏感配置，不要提交
├── data/
│   └── tokens.json   ← 加密存储的 refresh token，不要提交
├── src/
└── node_modules/
```

确保 `.gitignore` 包含：

```
.env
data/
node_modules/
```
