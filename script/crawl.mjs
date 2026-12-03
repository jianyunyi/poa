// 抓取母版页栅格与可编辑字段坐标。
// 用法: node scripts/crawl.mjs [slug...]
import fs from 'node:fs/promises';
import path from 'node:path';

const ORIGIN = 'https://poa.nz';
const ROOT = new URL('..', import.meta.url).pathname;
const PAGES = path.join(ROOT, 'public/pages');
const META = path.join(ROOT, 'public/data/pages');
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

const jar = new Map();
const cookie = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
function absorb(res) {
  for (const c of res.headers.getSetCookie?.() ?? []) {
    const [pair] = c.split(';');
    const i = pair.indexOf('=');
    if (i > 0) jar.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
  }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function req(url, init = {}) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(url, {
      ...init,
      headers: { 'User-Agent': UA, Referer: ORIGIN + '/', 'Accept-Language': 'zh-CN,zh;q=0.9', ...(init.headers || {}), ...(jar.size ? { Cookie: cookie() } : {}) }
    });
    absorb(res);
    if (res.status === 429 || res.status >= 500) { await sleep(1500 * (attempt + 1)); continue; }
    return res;
  }
  throw new Error('请求重试耗尽: ' + url);
}

async function boot() {
  const html = await (await req(ORIGIN + '/zh/catalog')).text();
  const m = html.match(/window\.ZDXT_BOOT = (\{.*?\});<\/script>/s);
  if (!m) throw new Error('未找到 ZDXT_BOOT');
  const data = JSON.parse(m[1]);
  const csrf = html.match(/"csrfToken":"([^"]+)"/)?.[1] || '';
  return { templates: data.templates || [], csrf };
}

async function one(slug, csrf) {
  const dir = path.join(PAGES, slug);
  await fs.mkdir(dir, { recursive: true });
  await fs.mkdir(META, { recursive: true });

  const res = await req(`${ORIGIN}/api/workbench/sessions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
    body: JSON.stringify({ slug })
  });
  if (!res.ok) throw new Error(`${slug}: 建会话失败 ${res.status}`);
  const session = await res.json();

  const files = [];
  for (let i = 0; i < session.pages.length; i++) {
    const url = new URL(session.pages[i], ORIGIN).href;
    const img = await req(url);
    if (!img.ok) throw new Error(`${slug} 第 ${i + 1} 页 ${img.status}`);
    const ext = (new URL(url).pathname.match(/\.(webp|png|jpe?g)$/i)?.[1] || 'webp').toLowerCase();
    const name = `p${String(i + 1).padStart(2, '0')}.${ext}`;
    await fs.writeFile(path.join(dir, name), Buffer.from(await img.arrayBuffer()));
    files.push(name);
    await sleep(120);
  }

  const out = {
    slug,
    version: session.template_version ?? null,
    pages: files.map(f => `/pages/${slug}/${f}`),
    fields: (session.fields || []).map(f => ({ idx: f.idx, label: f.label, page: f.page, multiline: !!f.multiline, value: f.value ?? '', rects: f.rects || [] }))
  };
  await fs.writeFile(path.join(META, slug + '.json'), JSON.stringify(out, null, 1));

  await req(`${ORIGIN}/api/workbench/sessions/${session.id}`, { method: 'DELETE' }).catch(() => {});
  console.log(`✓ ${slug}  ${files.length} 页 / ${out.fields.length} 字段`);
}

const { templates, csrf } = await boot();
const want = process.argv.slice(2);
const list = want.length ? templates.filter(t => want.includes(t.slug)) : templates;
console.log(`目标 ${list.length} 个模板，csrf=${csrf ? 'ok' : '空'}`);
for (const t of list) {
  try { await one(t.slug, csrf); } catch (e) { console.error('✗', e.message); }
  await sleep(400);
}
console.log('完成。');