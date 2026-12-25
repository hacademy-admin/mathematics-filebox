// 수학선생님 전용 교재 파일함: data/list.json(본교재·정답해설 세트)과 data/problems.json(문제 찾기)을 읽는다.
(() => {
'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const N = s => String(s).toLowerCase().replace(/[\s_\-·~.,()#$]/g, '');
const url = f => 'f/' + f[0] + '.pdf';
let sets = [], series = [], probs = null, probLoad = null, sub = '', kind = '', more = 60;

// ── 목록 ──
function chips(box, vals, cur, attr) {
  box.innerHTML = ['', ...vals].map(v => `<button class="chip" ${attr}="${esc(v)}" aria-pressed="${v === cur}">${esc(v || '전체')}</button>`).join('');
}
function hl(t, ws) {
  if (!ws.length) return esc(t);
  const re = new RegExp(ws.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'gi');
  let out = '', last = 0;
  for (const m of t.matchAll(re)) { if (!m[0]) continue; out += esc(t.slice(last, m.index)) + '<mark>' + esc(m[0]) + '</mark>'; last = m.index + m[0].length; }
  return out + esc(t.slice(last));
}
function pair(i, page) {
  const s = sets[i], p = page ? ` data-p="${page}"` : '', n = esc(full(s));
  return s.a ? `<div class="pair"><button data-o="${i}" data-w="q"${p} aria-label="${n} 본교재">본교재</button><button data-o="${i}" data-w="a" aria-label="${n} 정답해설">정답해설</button></div>`
             : `<div class="pair one"><button data-o="${i}" data-w="q" aria-label="${n} 보기">보기</button></div>`;
}
const cover = s => `<button class="cv" data-v="${s.i}" tabindex="-1" aria-hidden="true">${im(s.q[0])}</button>`;
const isTest = s => s.k.endsWith('테스트');
const full = s => isTest(s) ? `${s.t.startsWith(s.s) || s.t.startsWith('전과정') && s.s.endsWith('전과정') ? '' : s.s + ' '}${s.t.startsWith('전과정') ? s.s + s.t.slice(3) : s.t} ${s.k}` : s.t;
const row = (s, ws, long) => `<div class="row${isTest(s) ? '' : ' bk'}">${cover(s)}<div class="nm"><button class="tt" data-v="${s.i}" aria-label="${esc(full(s))} 미리보기">${hl(long ? full(s) : s.t, ws)}</button><small>${s.no ? hl(s.no, ws) + ' · ' : ''}${s.q[1]}쪽${s.a ? ' · 해설 ' + s.a[1] + '쪽' : ''}</small></div>${pair(s.i)}</div>`;

// ── 시리즈: data/series.json. 이름·별칭으로 찾으면 모든 권을 순서대로 보여 준다 ──
const im = (f, k) => `<img src="t/${f}${k ? '-' + k : ''}.webp" alt="" loading="lazy" decoding="async">`;
const named = (r, nw) => { const j = nw.join(''); return r.n.some(a => j.includes(a) || nw.some(w => w.length > 1 && a.startsWith(w))); };
function seriesCard(r, vols) {
  let h = `<section class="ser"><h2>${esc(r.name)} 시리즈 <small>${vols.length === r.vols.length ? '모두 ' + vols.length : r.vols.length + '권 중 ' + vols.length}권</small></h2><div class="list">`;
  for (const g of new Set(vols.map(v => v.g))) h += `<h3>${esc(g)}</h3><div class="vols">` + vols.filter(v => v.g === g).map(v =>
    `<div class="vol"><button class="vc" data-v="${v.i}" aria-label="${esc(full(sets[v.i]))} 미리보기">${im(sets[v.i].q[0])}<b>${esc(v.label)}</b></button>${pair(v.i)}</div>`).join('') + '</div>';
  return h + '</div></section>';
}
const shelf = () => `<section><h2>시리즈로 찾기</h2><div class="shelf">${series.map(r => `<button data-r="${esc(r.name)}"><span class="fan">${r.vols.slice(0, 3).map(v => im(sets[v.i].q[0])).join('')}</span><b>${esc(r.name)}</b><small>${r.vols.length}권</small></button>`).join('')}</div></section>`;

function render() {
  const ws = $('q').value.trim().split(/\s+/).filter(Boolean), nw = ws.map(N).filter(Boolean);
  let l = sets.filter(s => (!sub || s.s === sub) && (!kind || s.k === kind) && nw.every(w => s.h.includes(w)));
  chips($('subs'), [...new Set(sets.map(s => s.s))], sub, 'data-s');
  chips($('kinds'), [...new Set(sets.filter(s => !sub || s.s === sub).map(s => s.k))], kind, 'data-k');
  let h = '';
  if (nw.length) {
    const on = new Set(l.map(s => s.i)); let card = false;
    for (const r of series) {
      const v = named(r, nw) ? r.vols.filter(v => on.has(v.i)) : [];
      if (v.length > 1) { card = true; h += seriesCard(r, v); const x = new Set(v.map(v => v.i)); l = l.filter(s => !x.has(s.i)); }
    }
    if (l.length) h += `<section><h2>교재 · 시험지 <small>${l.length}세트</small></h2><div class="list">${l.map(s => row(s, ws, true)).join('')}</div></section>`;
    if (nw.join('').length >= 2 && !card) h += problems(nw, ws);
  } else {
    if (!sub && !kind && series.length) h += shelf();
    for (const g of new Set(l.map(s => s.s))) {
      const m = l.filter(s => s.s === g), books = m.filter(s => !isTest(s)), tests = m.filter(isTest);
      h += `<section><h2>${esc(g)} <small>${m.length}세트</small></h2><div class="list">${books.map(s => row(s, ws)).join('')}`;
      for (const k of new Set(tests.map(s => s.k))) {
        const t = tests.filter(s => s.k === k);
        h += `<details${sub || kind || t.length < 3 ? ' open' : ''}><summary>${esc(k)} <small>${t.length}세트</small></summary>${t.map(s => row(s, ws)).join('')}</details>`;
      }
      h += '</div></section>';
    }
  }
  $('main').innerHTML = h || '<p class="state">찾는 교재가 없어요. 검색어를 줄이거나 위에서 ‘전체’를 눌러 보세요.</p>';
}
function problems(nw, ws) {
  if (!probs) {
    probLoad = probLoad || fetch('data/problems.json').then(r => { if (!r.ok) throw 0; return r.json(); })
      .then(j => { probs = j.map(p => ({ p, h: N(p.slice(2, 7).join(' ')) })); render(); }).catch(() => { probLoad = null; });
    return '<p class="state">문제도 찾는 중…</p>';
  }
  // 낱말마다 문제나 책 이름에 있으면 되고, 적어도 하나는 문제에 있어야 한다('HABIT 이차함수', '중2 연립방정식')
  const all = probs.filter(x => { const s = sets[x.p[0]]; return (!sub || s.s === sub) && nw.every(w => x.h.includes(w) || s.h.includes(w)) && (nw.every(w => x.h.includes(w)) || nw.some(w => x.h.includes(w) && !s.h.includes(w))); });
  const by = new Map(); for (const x of all) { const k = sets[x.p[0]].k; by.set(k, (by.get(k) || 0) + 1); }
  const hit = kind ? all.filter(x => sets[x.p[0]].k === kind) : all;
  if (!all.length) return '';
  const pick = by.size > 1 || kind ? `<div class="chips where" role="group" aria-label="어느 교재의 문제인지">${[['', all.length], ...by].map(([k, n]) => `<button class="chip" data-k="${esc(k)}" aria-pressed="${k === kind}">${esc(k || '모든 교재')} ${n.toLocaleString()}</button>`).join('')}</div>` : '';
  return `<section><h2>문제 <small>${hit.length.toLocaleString()}개</small></h2>${pick}<div class="list">` + hit.slice(0, more).map(({ p }) => {
    const s = sets[p[0]], no = /#(\d+)$/.exec(p[2]);
    return `<div class="row"><div class="nm">${hl(p[5].replace(/&nbsp;/g, ' ').replace(/\$/g, ''), ws)}<small>${hl(p[4], ws)} · ${hl(p[3], ws)}<br>${esc(full(s))}${p[6] ? ` · ${esc(p[6])} · ${p[7]}쪽` : p[1] ? '' : no ? ' ' + +no[1] + '번' : ''}</small></div>${pair(p[0], p[1])}</div>`;
  }).join('') + `</div>${hit.length > more ? `<button class="btn more" data-m="1">60개 더 보기 (남은 ${(hit.length - more).toLocaleString()}개)</button>` : ''}</section>`;
}

// ── 미리보기: 표지와 안쪽 몇 쪽. 그림을 누르면 그 쪽부터 본다 ──
let pv = null;
function preview(i) {
  if (!pv) history.pushState({ v: 'p' }, '');
  const s = pv = sets[i], n = full(s), sr = series.find(r => r.vols.some(v => v.i === i));
  $('ptitle').textContent = n;
  $('pinfo').textContent = (s.no ? s.no + ' · ' : '') + `본교재 ${s.q[1]}쪽` + (s.a ? ` · 정답해설 ${s.a[1]}쪽` : '');
  $('pgrid').innerHTML = s.v.map(([w, k]) => { const c = w === 'a' ? '정답해설 ' + k + '쪽' : k === 1 && !isTest(s) && s.q[1] > 20 ? '표지' : k + '쪽';
    return `<button data-o="${i}" data-w="${w}" data-p="${k}" aria-label="${c}부터 보기">${im(s[w][0], k)}<span>${c}</span></button>`; }).join('');
  $('pser').innerHTML = sr ? `<b>같은 시리즈</b>${sr.vols.map(v => `<button class="chip" data-v="${v.i}" aria-pressed="${v.i === i}">${esc(v.label)}</button>`).join('')}` : '';
  $('pser').hidden = !sr;
  $('pbtn').innerHTML = pair(i);
  $('preview').hidden = false; $('pgrid').scrollTop = 0; document.body.style.overflow = 'hidden'; $('pclose').focus();
  const on = $('pser').querySelector('[aria-pressed=true]'); if (on) $('pser').scrollLeft = on.offsetLeft - ($('pser').clientWidth - on.offsetWidth) / 2;
}
function closeP() { pv = null; $('preview').hidden = true; $('pgrid').replaceChildren(); document.body.style.overflow = ''; }
$('pclose').onclick = () => history.back();
$('preview').addEventListener('click', e => { if (e.target === $('preview')) history.back(); });

// ── 보기 ──
const lib = window.pdfjsLib;
if (lib) lib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js';
let cur = null, which = 'q', doc = null, io = null, zoom = 1, ratio = 1.414, seq = 0, pos = {};
const msg = t => { const p = document.createElement('p'); p.className = 'state'; p.textContent = t; return p; };

function open(i, w, page) {
  if (!cur) history.pushState({ v: 'v' }, '');
  cur = sets[i]; zoom = 1; pos = {};
  $('viewer').hidden = false; document.body.style.overflow = 'hidden';
  $('vtitle').textContent = full(cur); $('tabs').hidden = !cur.a;
  show(w, page);
}
async function show(w, page) {
  const my = ++seq, box = $('pages'), f = cur[w];
  if (doc) { pos[which] = box.scrollTop / (box.scrollHeight || 1); doc.destroy(); doc = null; }
  io && io.disconnect(); which = w; $('range').hidden = true;
  for (const b of $('tabs').children) b.setAttribute('aria-pressed', b.dataset.w === w);
  $('vinfo').textContent = f[1] + '쪽'; box.replaceChildren(msg('불러오는 중…'));
  try {
    const d = await lib.getDocument({ url: url(f), cMapUrl: 'lib/cmaps/', cMapPacked: true, standardFontDataUrl: 'lib/standard_fonts/', isEvalSupported: false }).promise;
    if (my !== seq) { d.destroy(); return; }
    const v = (await d.getPage(1)).getViewport({ scale: 1 }); if (my !== seq) { d.destroy(); return; }
    doc = d; ratio = v.height / v.width; layout();
    if (page) box.children[page - 1]?.scrollIntoView(); else box.scrollTop = (pos[w] || 0) * box.scrollHeight;
    box.focus({ preventScroll: true });
  } catch (e) { if (my === seq) box.replaceChildren(msg('열지 못했어요. 인터넷 연결을 보고 다시 눌러 주세요.')); }
}
function layout() {
  const box = $('pages'), keep = box.scrollTop / (box.scrollHeight || 1), d = doc;
  io && io.disconnect(); box.replaceChildren();
  const W = Math.round(Math.min(box.clientWidth - 16, 920) * zoom);
  io = new IntersectionObserver(es => { for (const e of es) { const el = e.target; if (e.isIntersecting) { if (!el.firstChild) draw(d, el, W); } else el.replaceChildren(); } }, { root: box, rootMargin: '1200px 0px' });
  for (let n = 1; n <= d.numPages; n++) { const el = document.createElement('div'); el.className = 'pg'; el.dataset.n = n; el.style.width = W + 'px'; el.style.height = Math.round(W * ratio) + 'px'; box.append(el); io.observe(el); }
  box.scrollTop = keep * box.scrollHeight;
}
async function paint(d, n, px) {
  const pg = await d.getPage(n), vp = pg.getViewport({ scale: px / pg.getViewport({ scale: 1 }).width });
  const c = document.createElement('canvas'); c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
  await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise; return c;
}
async function draw(d, el, W) {
  const c = document.createElement('canvas'); el.append(c); // 자리 표시(두 번 그리지 않게)
  try { const k = await paint(d, +el.dataset.n, W * Math.min(devicePixelRatio || 1, 2)); if (doc === d && c.isConnected) c.replaceWith(k); } catch (e) {}
}
function setZoom(k) { const z = Math.min(3, Math.max(.5, zoom * k)); if (doc && z !== zoom) { zoom = z; layout(); } }
function close() {
  if (!cur) return;
  seq++; cur = null; io && io.disconnect(); if (doc) { doc.destroy(); doc = null; }
  $('viewer').hidden = true; $('range').hidden = true; $('pages').replaceChildren(); if (!pv) document.body.style.overflow = '';
}

// ── 인쇄: 컴퓨터는 PDF 그대로(가장 또렷함), 폰·태블릿은 고른 쪽을 그림으로 바꿔 인쇄 ──
const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent));
let frame = null, busy = false;
function askRange(t) {
  const n = doc.numPages; $('r1').max = $('r2').max = n; $('r1').value = 1; $('r2').value = Math.min(n, 40);
  $('rmsg').textContent = t || (n > 40 ? `모두 ${n}쪽이에요. 한 번에 40쪽까지 인쇄돼요.` : ''); $('range').hidden = false;
}
$('vprint').onclick = async () => {
  if (!doc || busy) return;
  if (mobile || navigator.pdfViewerEnabled === false) { askRange(); return; }
  const b = $('vprint'), f = cur[which]; busy = true; b.textContent = '준비 중…';
  try {
    const blob = await (await fetch(url(f))).blob();
    if (frame) { URL.revokeObjectURL(frame.src); frame.remove(); }
    frame = document.createElement('iframe'); frame.title = '인쇄'; frame.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0';
    frame.src = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
    await new Promise((ok, no) => { frame.onload = ok; setTimeout(no, 20000); document.body.append(frame); });
    await new Promise(r => setTimeout(r, 300));
    frame.contentWindow.focus(); frame.contentWindow.print();
  } catch (e) { if (doc) askRange('쪽을 골라 인쇄해 주세요. 한 번에 40쪽까지예요.'); }
  finally { busy = false; b.textContent = '인쇄'; }
};
$('rno').onclick = () => { $('range').hidden = true; };
$('range').onsubmit = async e => {
  e.preventDefault(); if (busy || !doc) return;
  const d = doc, a = +$('r1').value, z = +$('r2').value, m = $('rmsg');
  if (!(a >= 1 && z >= a && z <= d.numPages)) { m.textContent = `1부터 ${d.numPages}까지에서 골라 주세요.`; return; }
  if (z - a >= 40) { m.textContent = '한 번에 40쪽까지 인쇄돼요. 나눠서 인쇄해 주세요.'; return; }
  busy = true; const pa = $('printArea'); pa.replaceChildren();
  try {
    for (let n = a; n <= z; n++) {
      m.textContent = `준비 ${n - a + 1}/${z - a + 1}`;
      const c = await paint(d, n, 1654), img = new Image(); if (doc !== d) return;
      img.src = c.toDataURL('image/jpeg', .9); img.alt = ''; c.width = 0; await img.decode(); pa.append(img);
    }
    m.textContent = ''; window.print();
  } catch (e) { m.textContent = '인쇄를 준비하지 못했어요. 쪽 수를 줄여 다시 해 보세요.'; }
  finally { busy = false; }
};
addEventListener('afterprint', () => setTimeout(() => $('printArea').replaceChildren(), 500));

// ── 누르기 ──
document.addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.r) { $('q').value = t.dataset.r; more = 60; render(); scrollTo(0, 0); }
  else if (t.dataset.m) { more += 60; render(); }
  else if (t.dataset.v) preview(+t.dataset.v);
  else if (t.dataset.o) open(+t.dataset.o, t.dataset.w, +t.dataset.p || 0);
  else if (t.dataset.s !== undefined) { more = 60; sub = t.dataset.s; if (kind && !sets.some(s => (!sub || s.s === sub) && s.k === kind)) kind = ''; render(); }
  else if (t.dataset.k !== undefined) { more = 60; kind = t.dataset.k; render(); }
  else if (t.parentNode === $('tabs') && t.dataset.w !== which) show(t.dataset.w);
});
$('pages').addEventListener('contextmenu', e => e.preventDefault());
$('vclose').onclick = () => history.back();
addEventListener('popstate', e => { close(); if (pv && e.state?.v !== 'p') closeP(); });
if (history.state) history.replaceState(null, '');
$('zin').onclick = () => setZoom(1.25); $('zout').onclick = () => setZoom(.8);
document.addEventListener('keydown', e => {
  if (!cur) { if (pv && e.key === 'Escape') history.back(); return; }
  if (e.target.tagName === 'INPUT') return;
  if (e.key === 'Escape') history.back();
  else if (e.key === '+' || e.key === '=') setZoom(1.25); else if (e.key === '-') setZoom(.8);
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') { e.preventDefault(); $('vprint').click(); }
});
let rt, rw = innerWidth; addEventListener('resize', () => { if (innerWidth === rw) return; rw = innerWidth; clearTimeout(rt); rt = setTimeout(() => doc && layout(), 250); });
let tm; $('q').addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => { more = 60; render(); }, 150); });

const get = f => fetch(f).then(r => { if (!r.ok) throw 0; return r.json(); });
Promise.all([get('data/list.json'), get('data/series.json').catch(() => [])]).then(([j, sr]) => {
  series = sr.map(r => ({ ...r, n: [r.name, ...r.alias].map(N) }));
  const al = {}; for (const r of series) for (const v of r.vols) al[v.i] = [r.name, ...r.alias, v.label].join(' ');
  sets = j.map((s, i) => ({ ...s, i, h: N([s.g, s.s, s.k, s.t, s.no, ...s.c, al[i] || ''].join(' ')) })); render();
}).catch(() => { $('main').innerHTML = '<p class="state">목록을 불러오지 못했어요. 새로고침해 주세요.</p>'; });
})();
