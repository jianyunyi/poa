# POA.NZ 复刻版

静态站，Cloudflare Pages 直接托管，无构建步骤。

## 本地

    npm run dev          # http://localhost:3000

## 抓取母版与字段（可选，但强烈建议）

官方模板源码不下发浏览器，只有按会话渲染的栅格页。跑一次爬虫把整页源图和字段坐标落到本地：

    npm run crawl                # 全部 41 个
    npm run crawl -- uk-monzo    # 单个

产物：`public/pages/<slug>/*.webp`、`public/data/pages/<slug>.json`。
跑完后站内图片全部本地化，导出不再跨域。

## 部署

    git remote add origin git@github.com:jianyunyi/poa.git
    git add -A && git commit -m "feat: poa clone" && git push -u origin main

Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git → 选 `poa`
→ Build command 留空 → Build output directory 填 `public` → Save and Deploy。

自定义域在 Pages → Custom domains 里加。

## 说明

- 计数/次数包/链上收款为前端模拟，账本存 localStorage；接真支付时替换 `commerce.js` 里 `pay()`。
- 版式与素材版权归各银行/公用事业机构，复刻版仅作排版研究。

curl -c c.txt -b c.txt -X POST https://poa.nz/api/workbench/sessions `
  -H 'Content-Type: application/json' -H 'X-CSRF-Token: <页面里的 token>' `
  -d '{"slug":"uk-monzo"}'  