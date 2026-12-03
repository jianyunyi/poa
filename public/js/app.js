const PROXY = 'https://images.weserv.nl/?url=';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get k() { return 'poa_' + this.slug; }, slug: '',
  read(slug) { try { return JSON.parse(localStorage.getItem('poa_' + slug) || 'null'); } catch { return null; } },
  write(slug, v) { try { localStorage.setItem('poa_' + slug, JSON.stringify(v)); } catch { } },
  clear(slug) { localStorage.removeItem('poa_' + slug); }
};

let TEMPLATES = [], META = {}, state = { region: 'all', dtype: 'all', q: '', view: 'grid' };
const wb = { tpl: null, pages: [], fields: [], draft: null, editing: null, batchUndo: null, currentPage: 0 };

const toast = msg => { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 3200); };

/* ---------- 目录 ---------- */
function regions() {
  const m = new Map();
  TEMPLATES.forEach(t => m.set(t.region, (m.get(t.region) || 0) + 1));
  return m;
}
function renderRail() {
  const total = TEMPLATES.length;
  $('#regionTabs').innerHTML =
    `<button class="rail-item ${state.region === 'all' ? 'active' : ''}" data-region="all"><span>${esc(T('all'))}</span><span>${total}</span></button>` +
    [...regions()].map(([r, n]) => {
      const name = TEMPLATES.find(t => t.region === r).regionName;
      return `<button class="rail-item ${state.region === r ? 'active' : ''}" data-region="${r}"><span>${esc(name)}</span><span>${n}</span></button>`;
    }).join('');
}
function renderTypes() {
  const types = [['all', T('all')], ['bank', '银行对账单'], ['utility', '公用事业账单'], ['tax', '税务文件'], ['proof', '证明信'], ['statement', '账户对账单']];
  $('#docTypeGroup').innerHTML = types.map(([k, v]) => `<button class="seg-btn ${state.dtype === k ? 'active' : ''}" data-dtype="${k}">${esc(v)}</button>`).join('');
}
const money = n => `${Number(n).toFixed(2)} USD`;
function filtered() {
  const q = state.q.trim().toLowerCase();
  return TEMPLATES.filter(t =>
    (state.region === 'all' || t.region === state.region) &&
    (state.dtype === 'all' || t.dtype === state.dtype) &&
    (!q || `${t.title} ${t.org} ${t.regionName} ${t.currency} ${t.typeName} ${t.desc} ${t.slug}`.toLowerCase().includes(q)));
}
function renderCards() {
  const list = filtered();
  $('#visibleCount').textContent = list.length;
  $('#empty').hidden = list.length > 0;
  $('#cardsGrid').hidden = state.view !== 'grid' || !list.length;
  $('#ledgerWrap').hidden = state.view !== 'ledger' || !list.length;
  $('#cardsGrid').innerHTML = list.map(t => `
    <article class="card" id="t-${t.slug}">
      <button class="stage" data-open="${t.slug}" aria-label="打开 ${esc(t.title)}">
        <img src="${PROXY}${encodeURIComponent('poa.nz/assets/thumbs/' + t.thumb)}" alt="${esc(t.title)}" loading="lazy">
      </button>
      <div class="card-body">
        <h3 class="card-title">${esc(t.title)}</h3>
        <div class="card-meta"><span>${esc(t.regionName)}</span><span>${esc(t.badge)} · PDF</span></div>
        <div class="card-sale"><span>单次 5.00 USD</span><span>买断 25.00 USD</span></div>
        <button class="card-open" data-open="${t.slug}">打开编辑器 →</button>
      </div>
    </article>`).join('');
  $('#ledgerBody').innerHTML = list.map(t => `
    <tr><td><b>${esc(t.regionName)}</b></td>
      <td><div>${esc(t.title)}</div><small style="color:var(--muted)">${esc(t.org)}</small></td>
      <td><code>${esc(t.slug)}</code></td>
      <td>${esc(t.typeName)}</td>
      <td>${esc(t.currency)} · ${esc(t.badge)} · ${esc(t.dpi)}</td>
      <td>${String(t.formats).split(',').map(f => `<span class="fmt-pill">${esc(f)}</span>`).join('')}</td>
      <td><span class="fmt-pill">单次 5.00 USD / 买断 25.00 USD</span></td>
      <td style="text-align:right"><button class="btn-outline" data-open="${t.slug}">载入排版</button></td></tr>`).join('');
}

/* ---------- 工作台 ---------- */
async function meta(slug) {
  if (slug in META) return META[slug];
  try {
    const r = await fetch(`/data/pages/${slug}.json`, { cache: 'force-cache' });
    META[slug] = r.ok ? await r.json() : null;
  } catch { META[slug] = null; }
  return META[slug];
}

async function openWb(slug) {
  const tpl = TEMPLATES.find(t => t.slug === slug);
  if (!tpl) return;
  Object.assign(wb, { tpl, pages: [], fields: [], draft: null, editing: null, batchUndo: null, currentPage: 0 });
  $('#wbSwitcher').value = slug;
  $('#wbModal').classList.add('open');
  document.body.style.overflow = 'hidden';
  $('#wbFields').textContent = '正在载入…';
  $('#wbFrame').replaceChildren();
  $('#wbStatus').textContent = '正在生成预览…';

  const m = await meta(slug);
  if (m?.pages?.length) {
    wb.pages = m.pages;
    wb.fields = (m.fields || []).map(f => ({ ...f }));
  } else {
    wb.pages = Array.from({ length: tpl.pages }, () => `/assets/thumb?t=${encodeURIComponent(tpl.thumb)}`);
    wb.fields = []; wb.canAdd = PAGE_ADD.has(slug); wb.canSort = PAGE_SORT.has(slug);
    $('#wbHint').textContent = '该模板尚未抓取字段：双击预览可新增文本框，拖动移动、右下角缩放。';
    $('#wbAddText').hidden = false;
  }
  const saved = store.read(slug);
  if (saved) {
    if (saved.pages?.length) wb.pages = saved.pages;
    wb.fields.forEach(f => { if (saved.values?.[f.idx] != null) f.value = saved.values[f.idx]; });
    (saved.added || []).forEach(f => wb.fields.push(f));
  }
  renderFields();
  renderPages();
  $('#wbStatus').textContent = '预览已更新';
  $('#wbBalance').style.display = 'inline-flex';
  $('#wbBalance').textContent = `余额 ${balance()} 次`;
}

function renderPages() {
  const frame = $('#wbFrame');
  frame.replaceChildren();
  wb.pages.forEach((src, pi) => {
    const wrap = document.createElement('div');
    wrap.className = 'page';
    wrap.dataset.page = pi;
    const img = document.createElement('img');
    img.src = src.startsWith('/assets/thumb') ? PROXY + encodeURIComponent('poa.nz/assets/thumbs/' + wb.tpl.thumb) : src;
    img.alt = `第 ${pi + 1} 页预览`;
    img.crossOrigin = 'anonymous';
    img.addEventListener('load', () => { wrap.querySelector('.hits').hidden = false; });
    const hits = document.createElement('div');
    hits.className = 'hits';
    hits.hidden = true;
    if (wb.canAdd || wb.canSort) {
      const bar = document.createElement('div');
      bar.className = 'page-tools';
      if (wb.canSort) {
        bar.innerHTML = `<button type="button" data-act="up" title="上移">↑</button>
          <button type="button" data-act="down" title="下移">↓</button>`;
      }
      if (wb.canAdd) bar.insertAdjacentHTML('beforeend', `<button type="button" data-act="copy" title="复制本页">⧉</button>`);
      if (wb.canSort) bar.insertAdjacentHTML('beforeend', `<button type="button" data-act="del" title="删除本页">✕</button>`);
      bar.onclick = ev => {
        ev.stopPropagation();
        const act = ev.target.closest('[data-act]')?.dataset.act;
        if (act === 'up') movePage(pi, -1);
        else if (act === 'down') movePage(pi, 1);
        else if (act === 'del') removePage(pi);
        else if (act === 'copy') addPage(pi, true);
      };
      wrap.append(bar);
    }
    wrap.append(img, hits);
    frame.append(wrap);
  });
  paintHits();
  $('#wbFrame').addEventListener('click', e => {
    const p = e.target.closest('.page'); if (p) wb.currentPage = Number(p.dataset.page);
  }, { once: false });
}

function paintHits() {
  document.querySelectorAll('.page').forEach(wrap => {
    const pi = Number(wrap.dataset.page);
    const layer = wrap.querySelector('.hits');
    layer.replaceChildren();
    wb.fields.filter(f => f.page === pi).forEach(f => {
      (f.rects || []).forEach(rect => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'hit' + (f.added ? ' added' : '');
        b.dataset.idx = f.idx;
        b.style.cssText = `left:${rect.x * 100}%;top:${rect.y * 100}%;width:${rect.width * 100}%;height:${rect.height * 100}%`;
        b.title = f.label;
        b.setAttribute('aria-label', '编辑：' + f.label);
        b.addEventListener('dblclick', ev => { ev.preventDefault(); inlineEdit(f.idx); });
        b.addEventListener('click', ev => { if (ev.detail === 0) inlineEdit(f.idx); });
        if (f.added) enableDrag(b, f, rect);
        layer.append(b);
      });
    });
  });
}

function enableDrag(btn, field, rect) {
  btn.addEventListener('pointerdown', ev => {
    if (ev.detail === 2) return;
    ev.preventDefault();
    const page = btn.closest('.page');
    const box = page.getBoundingClientRect();
    const start = { x: ev.clientX, y: ev.clientY, r: { ...rect } };
    btn.setPointerCapture(ev.pointerId);
    const move = e => {
      const dx = (e.clientX - start.x) / box.width;
      const dy = (e.clientY - start.y) / box.height;
      rect.x = Math.max(0, Math.min(1 - rect.width, start.r.x + dx));
      rect.y = Math.max(0, Math.min(1 - rect.height, start.r.y + dy));
      btn.style.left = rect.x * 100 + '%';
      btn.style.top = rect.y * 100 + '%';
    };
    const up = () => {
      btn.removeEventListener('pointermove', move);
      btn.removeEventListener('pointerup', up);
      saveDraft();
    };
    btn.addEventListener('pointermove', move);
    btn.addEventListener('pointerup', up);
  });
  const grip = document.createElement('span');
  grip.style.cssText = 'position:absolute;right:-4px;bottom:-4px;width:9px;height:9px;background:#2aa895;border-radius:2px;cursor:nwse-resize';
  btn.append(grip);
  grip.addEventListener('pointerdown', ev => {
    ev.stopPropagation(); ev.preventDefault();
    const page = btn.closest('.page'); const box = page.getBoundingClientRect();
    const s = { x: ev.clientX, y: ev.clientY, w: rect.width, h: rect.height };
    grip.setPointerCapture(ev.pointerId);
    const move = e => {
      rect.width = Math.max(0.02, Math.min(1 - rect.x, s.w + (e.clientX - s.x) / box.width));
      rect.height = Math.max(0.01, Math.min(1 - rect.y, s.h + (e.clientY - s.y) / box.height));
      btn.style.width = rect.width * 100 + '%'; btn.style.height = rect.height * 100 + '%';
    };
    const up = () => { grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); saveDraft(); };
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', up);
  });
}

function renderFields() {
  const q = ($('#wbFilter').value || '').trim().toLowerCase();
  const list = wb.fields.filter(f => `${f.label} ${f.value}`.toLowerCase().includes(q));
  const box = $('#wbFields');
  box.replaceChildren();
  if (!list.length) { box.textContent = wb.fields.length ? '没有匹配的可编辑字段' : '暂无字段'; return; }
  list.forEach(f => {
    const item = document.createElement('div');
    item.className = 'f-item';
    const ctl = document.createElement('div');
    ctl.className = 'f-ctl';
    const cb = document.createElement('input');
    cb.type = 'checkbox'; cb.dataset.idx = f.idx;
    const label = document.createElement('label');
    label.textContent = f.label;
    const loc = document.createElement('button');
    loc.className = 'locate'; loc.type = 'button'; loc.textContent = `定位 · 第 ${f.page + 1} 页`;
    loc.onclick = () => focusField(f.idx);
    ctl.append(cb, label, loc);
    const input = document.createElement(f.multiline ? 'textarea' : 'input');
    if (!f.multiline) input.type = 'text';
    input.value = f.value;
    input.oninput = () => { f.value = input.value; saveDraft(); };
    input.onfocus = () => focusField(f.idx);
    item.append(ctl, input);
    box.append(item);
  });
  updateBatch();
}

function focusField(idx) {
  document.querySelectorAll('.hit').forEach(h => h.classList.toggle('located', Number(h.dataset.idx) === idx));
  const f = wb.fields.find(x => x.idx === idx);
  const hit = document.querySelector(`.hit[data-idx="${idx}"]`) || document.querySelector(`.page[data-page="${f?.page ?? 0}"]`);
  const vp = $('#wbViewport');
  if (hit) {
    const a = hit.getBoundingClientRect(), b = vp.getBoundingClientRect();
    vp.scrollTo({ top: vp.scrollTop + a.top - b.top - (b.height - a.height) / 2, left: vp.scrollLeft + a.left - b.left - (b.width - a.width) / 2, behavior: 'smooth' });
  }
}

function inlineEdit(idx) {
  if (wb.editing) wb.editing.el.remove();
  const f = wb.fields.find(x => x.idx === idx);
  if (!f) return;
  const form = document.createElement('form');
  form.className = 'inline';
  form.innerHTML = `<label>${esc(f.label)}</label>
    <textarea maxlength="4000"></textarea>
    <p class="hint">Enter 保存 · Shift+Enter 换行 · Esc 取消</p>
    <p class="err"></p>
    <div class="acts"><button type="button" class="cancel">取消</button><button type="submit" class="save">保存修改</button></div>`;
  const ta = form.querySelector('textarea');
  ta.value = f.value;
  const close = () => { form.remove(); wb.editing = null; };
  form.querySelector('.cancel').onclick = close;
  form.onsubmit = e => {
    e.preventDefault();
    f.value = ta.value;
    const input = document.querySelector(`#wbFields input[data-idx="${idx}"], #wbFields textarea[data-idx="${idx}"]`);
    if (input) input.value = f.value;
    saveDraft(); close(); toast('已保存');
  };
  ta.onkeydown = e => {
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); }
  };
  document.body.append(form);
  const hit = document.querySelector(`.hit[data-idx="${idx}"]`).getBoundingClientRect();
  form.style.left = Math.max(12, Math.min(hit.left, innerWidth - 396)) + 'px';
  form.style.top = Math.min(hit.bottom + 8, innerHeight - 220) + 'px';
  wb.editing = { el: form };
  ta.focus(); ta.select();
}
function reindexFields(from, delta) {
  wb.fields.forEach(f => { if (f.page >= from) f.page += delta; });
}
function addPage(afterIndex, copy) {
  const src = copy ? wb.pages[afterIndex] : BLANK_PAGE;
  wb.pages.splice(afterIndex + 1, 0, src);
  reindexFields(afterIndex + 1, 1);
  wb.currentPage = afterIndex + 1;
  renderPages(); renderFields(); saveDraft();
  toast(copy ? '已复制本页' : '已插入空白页');
}
function removePage(index) {
  if (wb.pages.length <= 1) return toast('至少保留一页');
  wb.pages.splice(index, 1);
  wb.fields = wb.fields.filter(f => f.page !== index);
  wb.fields.forEach(f => { if (f.page > index) f.page -= 1; });
  wb.currentPage = Math.max(0, index - 1);
  renderPages(); renderFields(); saveDraft();
  toast('已删除该页');
}
function movePage(index, dir) {
  const to = index + dir;
  if (to < 0 || to >= wb.pages.length) return;
  [wb.pages[index], wb.pages[to]] = [wb.pages[to], wb.pages[index]];
  wb.fields.forEach(f => { if (f.page === index) f.page = to; else if (f.page === to) f.page = index; });
  renderPages(); renderFields(); saveDraft();
}
function addText() {
  const idx = 'n' + Date.now().toString(36);
  const f = { idx, label: '自定义文字', page: wb.currentPage, multiline: true, value: '新文字', rects: [{ x: 0.12, y: 0.12, width: 0.3, height: 0.04 }], added: true };
  wb.fields.push(f);
  paintHits(); renderFields(); saveDraft();
  setTimeout(() => inlineEdit(idx), 60);
}

function saveDraft() {
  if (!wb.tpl) return;
  const values = {}, added = [];
  wb.fields.forEach(f => {
    if (f.added) added.push(f); else values[f.idx] = f.value;
  });
  store.write(wb.tpl.slug, { values, added,pages: wb.pages });
}

/* ---------- 批量 ---------- */
function batchTargets() {
  const scope = $('#batchScope').value;
  if (scope === 'selected') return wb.fields.filter(f => document.querySelector(`.f-ctl input[data-idx="${f.idx}"]`)?.checked);
  if (scope === 'all') return wb.fields;
  const q = ($('#wbFilter').value || '').trim().toLowerCase();
  return wb.fields.filter(f => `${f.label} ${f.value}`.toLowerCase().includes(q));
}
function batchPlan() {
  const mode = $('#batchMode').value, find = $('#batchFind').value, rep = $('#batchValue').value;
  if (mode === 'replace' && !find) return [];
  return batchTargets().map(f => {
    const after = mode === 'replace' ? f.value.split(find).join(rep) : rep;
    return { f, before: f.value, after };
  }).filter(x => x.before !== x.after);
}
function updateBatch() {
  $('#batchFindRow').hidden = $('#batchMode').value !== 'replace';
  const plan = batchPlan();
  const sel = document.querySelectorAll('.f-ctl input:checked').length;
  $('#batchCount').textContent = `已选 ${sel} 项 · 将修改 ${plan.length} 个字段`;
  const ul = $('#batchPreview');
  ul.replaceChildren();
  plan.slice(0, 3).forEach(p => {
    const li = document.createElement('li');
    const cut = s => (s.length > 56 ? s.slice(0, 56) + '…' : s || '（空白）');
    li.textContent = `${cut(p.before)} → ${cut(p.after)}`;
    ul.append(li);
  });
  $('#batchApply').disabled = !plan.length;
  $('#batchUndo').disabled = !wb.batchUndo;
}
function applyBatch(undo = false) {
  const plan = undo ? wb.batchUndo : batchPlan();
  if (!plan?.length) return;
  plan.forEach(p => { p.f.value = p.after; });
  wb.batchUndo = undo ? null : plan.map(p => ({ f: p.f, before: p.before, after: p.after }));
  if (undo) wb.batchUndo = null;
  renderFields(); saveDraft();
  toast(undo ? `已撤销 ${plan.length} 个字段` : `已修改 ${plan.length} 个字段`);
}

/* ---------- 导出 ---------- */
async function shoot(pageEl) {
  const img = pageEl.querySelector('img');
  await img.decode().catch(() => { });
  const w = img.naturalWidth || 1000, h = img.naturalHeight || 1414;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);
  const hits = pageEl.querySelector('.hits');
  const wasHidden = hits.hidden;
  hits.hidden = true;
  const ratio = w / pageEl.getBoundingClientRect().width;
  wb.fields.filter(f => f.page === Number(pageEl.dataset.page)).forEach(f => {
    (f.rects || []).forEach(r => {
      const size = Math.max(9, Math.round((f.added ? 12 : 11) * ratio * 0.9));
      ctx.font = `${size}px -apple-system,"Segoe UI",Roboto,"Noto Sans SC",sans-serif`;
      ctx.fillStyle = '#111';
      const lines = String(f.value).split('\n');
      lines.forEach((line, i) => ctx.fillText(line, r.x * w + 2, r.y * h + size * (i + 1)));
    });
  });
  hits.hidden = wasHidden;
  return canvas;
}

async function exportAs(kind) {
  if (!wb.tpl) return;
  const pages = [...document.querySelectorAll('.page')];
  if (!pages.length) return toast('没有可导出的页面');
  $('#wbPay').disabled = true;
  try {
    const canvases = [];
    for (const p of pages) canvases.push(await shoot(p));
    const base = wb.tpl.slug;
    if (kind === 'png') {
      for (const [i, c] of canvases.entries()) download(await blobOf(c), `${base}-${i + 1}.png`);
    } else if (kind === 'zip') {
      const zip = new JSZip();
      for (const [i, c] of canvases.entries()) zip.file(`${base}-${i + 1}.png`, await blobOf(c));
      download(await zip.generateAsync({ type: 'blob' }), `${base}.zip`);
    } else {
      const { jsPDF } = window.jspdf;
      const first = canvases[0];
      const pdf = new jsPDF({ unit: 'pt', format: [first.width * 0.75, first.height * 0.75], orientation: first.width > first.height ? 'l' : 'p' });
      for (const [i, c] of canvases.entries()) {
        if (i) pdf.addPage([c.width * 0.75, c.height * 0.75], c.width > c.height ? 'l' : 'p');
        pdf.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, c.width * 0.75, c.height * 0.75);
      }
      pdf.save(`${base}.pdf`);
    }
    spend(20);
    toast('已导出');
  } catch (e) {
    console.error(e);
    toast('导出失败：图片跨域。跑一次 npm run crawl 本地化后重试');
  } finally { $('#wbPay').disabled = false; }
}
const blobOf = c => new Promise(r => c.toBlob(r, 'image/png'));
function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 20000);
}

/* ---------- 账本 / 商务 ---------- */
const balance = () => Number(localStorage.getItem('poa_tokens') || 9);
const spend = n => localStorage.setItem('poa_tokens', Math.max(0, balance() - n));
const PKGS = [
  { id: 'starter', name: '轻量尝鲜包', desc: '急需单份时最快上手', usd: 4.99, tokens: 20 },
  { id: 'pro', name: '高频畅享包', desc: '个人首选：一份单据多次重下都够用', usd: 12.99, tokens: 140, popular: true },
  { id: 'studio', name: '工作室尊享包', desc: '团队与高频业务专享', usd: 29.99, tokens: 400 },
];
const CHANNELS = [
  ['USDT', 'BASE'], ['USDT', 'BEP20 (BSC)'], ['USDC', 'Arbitrum'], ['USDT', 'Arbitrum'], ['USDC', 'BEP20 (BSC)'], ['USDC', 'BASE'],
];
const ADDR = '0xA093392E7Fb27e690421efD020Adc799a8c6c629';
const PAGE_ADD = new Set(['de-wise-eur', 'uk-ulster', 'tw-hsbc', 'sg-pacificlight', 'sg-spservices', 'my-lhdn']);
const PAGE_SORT = new Set(['de-wise-eur', 'uk-ulster']);
const BLANK_PAGE = '/assets/blank-a4.svg';

function openPkgs() {
  $('#pkgList').innerHTML = PKGS.map(p => `
    <div class="pkg ${p.popular ? 'popular' : ''}">
      <div><b>${esc(p.name)}</b><small>${esc(p.desc)} · ${p.tokens} 次</small></div>
      <div class="price">$${p.usd.toFixed(2)}</div>
      <button data-buy="${p.tokens}">购买</button>
    </div>`).join('');
  $('#pkgModal').classList.add('open');
}
function openPay() {
  $('#payChannels').innerHTML = CHANNELS.map(([c, n], i) =>
    `<div class="ch ${i === 0 ? 'active' : ''}" data-ch="${i}"><b>${c}</b><span>${esc(n)}</span></div>`).join('');
  $('#payAddr').textContent = ADDR;
  $('#payModal').classList.add('open');
}

/* ---------- 绑定 ---------- */
function bind() {
  $('#regionTabs').onclick = e => { const b = e.target.closest('[data-region]'); if (!b) return; state.region = b.dataset.region; renderRail(); renderCards(); };
  $('#docTypeGroup').onclick = e => { const b = e.target.closest('[data-dtype]'); if (!b) return; state.dtype = b.dataset.dtype; renderTypes(); renderCards(); };
  $('#searchInput').oninput = e => { state.q = e.target.value; renderCards(); };
  $('#btnGrid').onclick = () => { state.view = 'grid'; $('#btnGrid').classList.add('active'); $('#btnLedger').classList.remove('active'); renderCards(); };
  $('#btnLedger').onclick = () => { state.view = 'ledger'; $('#btnLedger').classList.add('active'); $('#btnGrid').classList.remove('active'); renderCards(); };
  $('#clearFilters').onclick = () => { state = { region: 'all', dtype: 'all', q: '', view: state.view }; $('#searchInput').value = ''; renderRail(); renderTypes(); renderCards(); };
  $('#cardsGrid').onclick = e => { const b = e.target.closest('[data-open]'); if (b) openWb(b.dataset.open); };
  $('#ledgerBody').onclick = e => { const b = e.target.closest('[data-open]'); if (b) openWb(b.dataset.open); };
  $('#buyTokens').onclick = openPay;

  $('#wbSwitcher').onchange = e => openWb(e.target.value);
  $('#wbBack').onclick = closeWb;
  $('#wbReset').onclick = () => {
    if (!confirm('确定恢复初始样张内容并清除本模板草稿？')) return;
    store.clear(wb.tpl.slug);
    wb.fields = []; meta(wb.tpl.slug).then(m => { wb.fields = (m?.fields || []).map(f => ({ ...f })); renderFields(); paintHits(); });
    toast('已恢复初始内容');
  };
  $('#wbFilter').oninput = renderFields;
  $('#wbAddText').onclick = addText;
  $('#wbPay').onclick = () => exportAs('pdf');
  $('#wbMobilePay').onclick = () => exportAs('pdf');
  $('#wbMobileReset').onclick = () => $('#wbReset').click();
  $('#wbPkg').onclick = openPkgs;
  $('#wbQuality').onchange = e => { $('#wbFrame').style.setProperty('--zoom', e.target.value === 'high' ? '1.12' : '1'); };
  $('#batchMode').onchange = updateBatch;
  $('#batchScope').onchange = updateBatch;
  $('#batchFind').oninput = updateBatch;
  $('#batchValue').oninput = updateBatch;
  $('#batchApply').onclick = () => applyBatch(false);
  $('#batchUndo').onclick = () => applyBatch(true);
  $('#batchSelectAll').onclick = () => { batchTargets().forEach(f => { const c = document.querySelector(`.f-ctl input[data-idx="${f.idx}"]`); if (c) c.checked = true; }); updateBatch(); };
  $('#batchClear').onclick = () => { document.querySelectorAll('.f-ctl input:checked').forEach(c => (c.checked = false)); updateBatch(); };
  $('#wbFields').addEventListener('change', e => { if (e.target.type === 'checkbox') updateBatch(); });

  $('#pkgList').onclick = e => {
    const b = e.target.closest('[data-buy]'); if (!b) return;
    localStorage.setItem('poa_tokens', balance() + Number(b.dataset.buy));
    $('#pkgModal').classList.remove('open');
    $('#wbBalance').textContent = `余额 ${balance()} 次`;
    toast('已入账 ' + b.dataset.buy + ' 次');
  };
  $('#payChannels').onclick = e => { const c = e.target.closest('[data-ch]'); if (!c) return; document.querySelectorAll('.ch').forEach(x => x.classList.remove('active')); c.classList.add('active'); };
  $('#payCopy').onclick = () => navigator.clipboard?.writeText(ADDR).then(() => toast('地址已复制'));
  $('#payDone').onclick = () => { localStorage.setItem('poa_tokens', balance() + 140); $('#payModal').classList.remove('open'); toast('演示入账 140 次'); };
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('.modal').classList.remove('open'));
  $('#banner .banner-x').onclick = () => { $('#banner').hidden = true; localStorage.setItem('poa_banner', '1'); };
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (wb.editing) return; closeWb(); } });
}
function closeWb() {
  if (!$('#wbModal').classList.contains('open')) return;
  $('#wbModal').classList.remove('open');
  document.body.style.overflow = '';
  wb.tpl = null;
}

/* ---------- 启动 ---------- */
(async function boot() {
  if (localStorage.getItem('poa_banner')) $('#banner').hidden = true;
  const res = await fetch('/data/templates.json');
  TEMPLATES = await res.json();
  $('#wbSwitcher').innerHTML = TEMPLATES.map(t => `<option value="${t.slug}">${esc(t.title)} (${esc(t.badge)})</option>`).join('');
  renderRail(); renderTypes(); renderCards(); bind();
  $('#rate').textContent = '汇率获取时间: ' + new Date().toLocaleString('zh-CN') + ' · Coinbase';
  const deep = new URLSearchParams(location.search).get('tpl');
  if (deep) openWb(deep);
})();