# 部署

多人對戰需要 Cloudflare Workers + Durable Objects。GitHub Pages 只能提供對電腦模式，因為它沒有 WebSocket 房間伺服器。

## Cloudflare Workers

第一次部署前先登入：

```sh
npx wrangler login
```

部署：

```sh
npm run deploy:cloudflare
```

這個指令會先把 `index.html`、`src/`、`assets/` 複製到 `dist/`，再用 `wrangler.jsonc` 部署 Worker、Static Assets 與 `GameRoom` Durable Object。

本機測試多人對戰：

```sh
npm run build
npx wrangler dev --local --port 8787
```
