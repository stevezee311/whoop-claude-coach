# 03 · Cloudflare Tunnel（把 Mac mini 暴露到公网）

Whoop Webhook 需要一个公网 HTTPS 地址。家里 Mac mini 没公网 IP，用 Cloudflare Tunnel 免费打穿。

## 3.1 前置条件

- 你有一个 Cloudflare 账号，并且有一个域名托管在上面（没有的话，.xyz 之类 $1/年 买一个最便宜，或用 Cloudflare 自带的 `*.trycloudflare.com` 临时地址测试）

## 3.2 安装 cloudflared

```bash
brew install cloudflared
```

## 3.3 登录 + 创建 Tunnel

```bash
# 浏览器登录 Cloudflare
cloudflared tunnel login

# 创建一个 tunnel
cloudflared tunnel create whoop-coach
# 输出会有一个 UUID，记住它，后面配置要用
```

## 3.4 写配置

创建 `~/.cloudflared/config.yml`：

```yaml
tunnel: <TUNNEL_UUID_HERE>
credentials-file: /Users/steve/.cloudflared/<TUNNEL_UUID_HERE>.json

ingress:
  # 你的自定义子域名 → Mac mini 上的 :3001
  - hostname: whoop.yourdomain.com
    service: http://localhost:3001
  # 兜底
  - service: http_status:404
```

## 3.5 绑定 DNS

```bash
cloudflared tunnel route dns whoop-coach whoop.yourdomain.com
```

Cloudflare 会自动加一条 CNAME 记录。

## 3.6 启动 Tunnel

先手动跑一次验证：

```bash
cloudflared tunnel run whoop-coach
```

另开终端测试：

```bash
curl https://whoop.yourdomain.com/
# 应该返回 webhook server 的 JSON 健康检查响应
```

## 3.7 后台常驻（launchd）

```bash
sudo cloudflared service install
```

这会自动创建 launchd 服务并启动。开机自启，挂了自动重启。

或者自己写一个 plist，参考 `02-webhook-deploy.md` 里那个改下命令即可。

## 3.8 回到 Whoop Developer Dashboard 改 Redirect URI

登录 https://developer.whoop.com/ → 你的 App → 编辑 → **Redirect URIs** 改为：

```
https://whoop.yourdomain.com/callback
```

同步更新 `.env`：

```env
WHOOP_REDIRECT_URI=https://whoop.yourdomain.com/callback
```

重启 webhook server。

重新跑一次 OAuth（访问 `https://whoop.yourdomain.com/auth/start`），因为回调地址变了，旧 token 还能用但未来更稳。

## 3.9 零域名快速测试（可选）

如果暂时不想配域名，先用临时 URL 跑起来：

```bash
cloudflared tunnel --url http://localhost:3001
# 会输出一个 https://xxx-xxx-xxx.trycloudflare.com 的临时地址
```

重启会换地址，只适合联调。
