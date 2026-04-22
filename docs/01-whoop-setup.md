# 01 · Whoop Developer App 创建 + 首次 OAuth

## 1.1 创建 App

1. 访问 https://developer.whoop.com/ 用你的 Whoop 账号登录
2. Dashboard → Create App
3. 填写：
   - **App Name**: `Whoop Claude Coach`
   - **Contacts**: 你自己的邮箱
   - **Privacy Policy URL** / **Terms URL**: 随便填你的 GitHub repo URL（个人使用）
   - **Redirect URIs**: 先填 `http://localhost:3001/callback`（首次授权用），后面再改成 tunnel 地址
   - **Scopes**：全勾
     - `read:recovery`
     - `read:cycles`
     - `read:sleep`
     - `read:workout`
     - `read:profile`
     - `read:body_measurement`
     - `offline` ← 一定要勾，不然拿不到 refresh token
4. 创建后你会拿到：
   - `Client ID`
   - `Client Secret`（只显示一次，立刻存到密码管理器）

## 1.2 首次 OAuth（手动跑一次拿 refresh token）

Whoop 用 OAuth 2.0 Authorization Code 流。你需要在浏览器里手动走一次授权，拿到 refresh token 后续服务器自动续期。

### 步骤 A：生成授权 URL

替换下面的 `YOUR_CLIENT_ID`，浏览器打开：

```
https://api.prod.whoop.com/oauth/oauth2/auth?response_type=code&client_id=YOUR_CLIENT_ID&redirect_uri=http://localhost:3001/callback&scope=read:recovery%20read:cycles%20read:sleep%20read:workout%20read:profile%20read:body_measurement%20offline&state=random_string_123
```

授权后浏览器会跳转到 `http://localhost:3001/callback?code=XXXXX&state=random_string_123`。

### 步骤 B：服务器接 callback 拿 token

Webhook server 启动后（见 `02-webhook-deploy.md`），访问上面的 URL 授权。server 会自动：

1. 用 `code` 换 access token + refresh token
2. 把 refresh token 加密存到 `./data/tokens.json`
3. 后续所有 API 调用自动用 refresh token 续期

### 步骤 C：验证

授权成功后，curl 一下：

```bash
curl http://localhost:3001/api/recovery/latest
```

应该返回最近一次的 recovery 数据（含 HRV、RHR、Recovery Score）。

## 1.3 重要 API v2 注意事项

- Whoop v1 API 已在 2025-10-01 退役，**只能用 v2**
- Base URL: `https://api.prod.whoop.com/developer/v2/`
- Rate limit: 100 req/min（个人用绰绰有余）
- Webhook 事件类型：`workout.updated`, `sleep.updated`, `recovery.updated`, `body_measurement.updated`

## 1.4 常见坑

| 症状 | 原因 | 解法 |
|---|---|---|
| OAuth 后拿不到 refresh token | 没请求 `offline` scope | 重新授权并勾 offline |
| 401 Unauthorized | access token 过期（1 小时） | 让服务器自动刷新，别手动存 access token |
| Redirect URI mismatch | Dashboard 里的 URI 和请求里的不一致 | 逗号后面不要有空格，协议 http/https 要匹配 |
