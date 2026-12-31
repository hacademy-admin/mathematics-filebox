/* 출제 기록 · 점수 화면. 저장은 rec-api.js(원장님 구글 시트)로 한다.
   classes  {name, order}   students {name: 출결번호, cls:[반 id]}   tests 직접 추가한 시험지 {name, subj}
   records  {test, testName, date, time, kind:'class'|'student', cls, clsName, students:[id], names:[출결번호], memo, created, by}
   scores   id = 기록id_학생id  {rec, stu, no, score, by}
   시험지 목록은 사이트의 data/list.json 을 그대로 쓴다. 주소 끝 #M10153 으로 열면 그 시험지의 기록 창이 뜬다. */
{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const FILEBOX = '';
const TABS = ['tests', 'log', 'classes'];
const D = { classes: [], students: [], tests: [], records: [], scores: [] };
let base = [], ready = false, tab = 'tests', draft = null, wanted = '', undo = null, toastT = 0;

const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hm = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const shift = n => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };
const dayLabel = s => { const [y, m, d] = s.split('-').map(Number), t = new Date(y, m - 1, d);
  return `${y !== new Date().getFullYear() ? y + '년 ' : ''}${m}월 ${d}일(${'일월화수목금토'[t.getDay()]})`; };
const timeLabel = s => { if (!s) return ''; const [h, m] = s.split(':').map(Number); return `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${pad(m)}`; };
const allTests = () => [...base, ...D.tests.map(t => ({ ...t, kind: '직접 추가', own: true }))];
const testOf = id => allTests().find(t => t.id === id);
const classOf = id => D.classes.find(c => c.id === id);
const inClass = id => D.students.filter(s => (s.cls || []).includes(id)).sort((a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true }));
const when = r => r.date + ' ' + (r.time || '');
const sorted = () => [...D.records].sort((a, b) => when(b).localeCompare(when(a)) || (b.created || '').localeCompare(a.created || ''));
const target = r => r.kind === 'class' ? r.clsName : (r.names || []).join(', ');
const opts = (arr, first) => (first ? `<option value="">${first}</option>` : '') + arr.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join('');
function fill(sel, html) { const v = sel.value; if (sel.dataset.h === html) return; sel.dataset.h = html; sel.innerHTML = html; if ([...sel.options].some(o => o.value === v)) sel.value = v; }

/* ── 저장 ── */
function toast(text, back) {
  undo = back || null; $('toast').innerHTML = `<span>${esc(text)}</span>${back ? '<button>되돌리기</button>' : '<span></span>'}`;
  $('toast').hidden = false; clearTimeout(toastT); toastT = setTimeout(() => $('toast').hidden = true, back ? 8000 : 3500);
}
$('toast').addEventListener('click', async e => { if (!e.target.closest('button') || !undo) return; const f = undo; undo = null; $('toast').hidden = true; if (await f()) toast('되돌렸습니다.'); });
const WHY = { net: '인터넷 연결을 확인하고 다시 눌러 주세요.', busy: '다른 분이 저장하는 중입니다. 잠시 뒤 다시 눌러 주세요.', pw: '비밀번호가 바뀌었습니다. 다시 들어와 주세요.' };
async function save(items) {
  if (!ready) { toast('기록을 불러온 뒤에 할 수 있습니다.'); return false; }
  for (let i = 0; ; i++) {
    try { await REC.save(items); return true; } catch (e) {
      if ((e.code === 'busy' || e.code === 'net') && !i) { await new Promise(r => setTimeout(r, 1200)); continue; }
      if (e.code === 'pw') askLogin(WHY.pw);
      toast('저장하지 못했습니다. ' + (WHY[e.code] || '다시 눌러 주세요.')); return false;
    }
  }
}
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const put = (col, id, data) => save([{ col, id, data }]);
const drop = (col, id) => save([{ col, id, data: null }]);
const scoreOf = (r, stu) => D.scores.find(s => s.rec === r.id && s.stu === stu);
const scoresOf = r => (r.students || []).map(id => scoreOf(r, id)).filter(Boolean);
const bare = ({ id, ...x }) => JSON.parse(JSON.stringify(x));

/* ── 테스트 목록 ── */
function drawTests() {
  const T = allTests(), subj = [...new Set(T.map(t => t.subj).filter(Boolean))], kind = ['하', '중하', '중', '중상', '상', '최상', '고난도'].filter(k => T.some(t => t.lv === k)), odd = [...new Set(T.filter(t => !kind.includes(t.lv)).map(t => t.kind))];
  fill($('tsubj'), opts(subj.map(s => [s, s]), '모든 과목')); fill($('tkind'), opts([...kind, ...odd].map(s => [s, s]), '모든 난이도'));
  $('subjs').innerHTML = subj.map(s => `<option value="${esc(s)}">`).join('');
  const q = $('tq').value.toLowerCase().split(/\s+/).filter(Boolean), s = $('tsubj').value, k = $('tkind').value;
  const by = {}; for (const r of sorted()) (by[r.test] = by[r.test] || []).push(r);
  const L = T.filter(t => (!s || t.subj === s) && (!k || (t.lv === k || !kind.includes(t.lv) && t.kind === k)) && q.every(w => `${t.name} ${t.own ? '' : t.id} ${t.subj} ${t.kind}`.toLowerCase().includes(w)));
  $('tcount').textContent = `테스트 ${L.length}개`;
  $('tlist').innerHTML = L.map(t => { const R = by[t.id] || [], past = R.find(r => when(r) <= `${ymd(new Date())} ${hm(new Date())}`) || R[0];
    return `<div class="row t"><div><b>${esc(t.name)}</b><div class="meta">${[t.own ? '직접 추가' : t.id, t.subj, t.own ? '' : t.kind, t.n ? t.n + '쪽' : '', t.ver].filter(Boolean).map(esc).join(' · ')}</div>
      <div class="meta">${t.q ? `<a href="${esc(encodeURI(FILEBOX + t.q))}" target="_blank" rel="noopener">시험지</a>` : ''}${t.a ? `<a href="${esc(encodeURI(FILEBOX + t.a))}" target="_blank" rel="noopener">정답</a>` : ''}${R.length ? `<button class="lnk" data-hist="${esc(t.id)}">${R.length}번 출제 · ${esc(dayLabel(past.date))} ${esc(target(past))}</button>` : ready ? '아직 낸 적 없음' : ''}${t.own && !R.length ? ` <button class="lnk del" data-deltest="${esc(t.id)}">삭제</button>` : ''}</div></div>
      <button class="btn" data-give="${esc(t.id)}">출제 기록하기</button></div>`; }).join('') || '<div class="state">찾는 테스트가 없습니다. 목록에 없는 테스트는 직접 추가할 수 있습니다.</div>';
}
$('tlist').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.give) openDlg({ test: b.dataset.give });
  if (b.dataset.hist) { histTest = b.dataset.hist; $('lq').value = ''; $('lwho').value = ''; $('lper').value = ''; go('log'); }
  if (b.dataset.deltest) { const t = D.tests.find(x => x.id === b.dataset.deltest); if (t && await drop('tests', t.id)) toast('테스트를 지웠습니다.', () => put('tests', t.id, bare(t))); }
});
$('tadd').onclick = () => { $('nname').value = ''; $('nsubj').value = $('tsubj').value; $('nerr').textContent = ''; $('tdlg').showModal(); };
$('ncancel').onclick = () => $('tdlg').close();
$('tform').onsubmit = async e => { e.preventDefault(); const name = $('nname').value.trim(); if (!name) { $('nerr').textContent = '테스트 이름을 적어 주세요.'; return; }
  if (await put('tests', 't' + newId(), { name, subj: $('nsubj').value.trim() })) { $('tdlg').close(); $('tsubj').value = ''; $('tkind').value = ''; $('tq').value = name; drawTests(); toast('테스트를 추가했습니다.'); } };

/* ── 출제 기록 ── */
let histTest = '';
function drawLog() {
  const extra = D.records.filter(r => r.kind === 'class' && !classOf(r.cls));
  fill($('lwho'), '<option value="">모든 반과 학생</option><optgroup label="반">' + opts([...D.classes.map(c => ['c:' + c.id, c.name]), ...new Map(extra.map(r => ['c:' + r.cls, r.clsName + ' (지운 반)']))]) + '</optgroup><optgroup label="학생">' + opts([...D.students].sort((a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true })).map(s => ['s:' + s.id, s.name])) + '</optgroup>');
  const q = $('lq').value.toLowerCase().split(/\s+/).filter(Boolean), w = $('lwho').value, id = w.slice(2), p = $('lper').value, now = new Date(), today = ymd(now), nowS = `${today} ${hm(now)}`;
  const L = sorted().filter(r => (!histTest || r.test === histTest) && (!w || (w[0] === 'c' ? r.cls === id : (r.students || []).includes(id)))
    && (!p || (p === 'next' ? when(r) > nowS : r.date >= shift(-p) && when(r) <= nowS))
    && q.every(x => `${r.testName} ${r.test} ${r.clsName || ''} ${(r.names || []).join(' ')} ${r.memo || ''}`.toLowerCase().includes(x)));
  const ht = histTest && (testOf(histTest) || D.records.find(r => r.test === histTest));
  $('lcount').innerHTML = `기록 ${L.length}건` + (ht ? ` · ${esc(ht.testName || ht.name)} <button class="lnk" id="hclear">전체 보기</button>` : '');
  let day = '', h = '';
  for (const r of L) {
    if (r.date !== day) { h += (day ? '</div>' : '') + `<h2>${esc(dayLabel(r.date))}${r.date === today ? ' <small>오늘</small>' : ''}</h2><div class="list">`; day = r.date; }
    const n = (r.names || []).length, S = scoresOf(r), one = w[0] === 's' && scoreOf(r, id);
    const pts = S.length ? `${one ? `<b>${one.score}점</b> · ` : ''}점수 ${S.length}/${n}명 · 평균 ${+(S.reduce((a, s) => a + s.score, 0) / S.length).toFixed(1)}점` : '점수 아직 없음';
    const who = (r.students || []).map((x, i) => { const s = scoreOf(r, x); return esc(r.names[i]) + (s ? ` <b>${s.score}점</b>` : ''); }).join(', ');
    h += `<div class="row"><div><span class="time">${esc(timeLabel(r.time))}</span><b>${esc(r.testName)}</b>${when(r) > nowS ? '<span class="tag">예정</span>' : ''}
      ${r.kind === 'class' ? `<div>${esc(r.clsName)}</div>` : ''}<div class="meta">${n ? `받은 학생 ${n}명: ${who}` : '학생 명단 없이 반으로만 기록'}</div><div class="meta">${pts}${r.by ? ` · 적은 사람 ${esc(r.by)}` : ''}</div>${r.memo ? `<div class="meta">메모: ${esc(r.memo)}</div>` : ''}</div>
      <div class="act"><button class="btn" data-score="${esc(r.id)}">점수 입력</button><button class="lnk" data-edit="${esc(r.id)}">수정</button> &nbsp;<button class="lnk del" data-del="${esc(r.id)}">삭제</button></div></div>`;
  }
  $('llist').innerHTML = h ? h + '</div>' : `<div class="list"><div class="state">${!ready ? '기록을 아직 불러오지 못했습니다.' : D.records.length ? '조건에 맞는 기록이 없습니다.' : '아직 기록이 없습니다. 테스트를 낸 뒤 [출제 기록하기]를 누르세요.'}</div></div>`;
}
$('log').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'hclear') { histTest = ''; drawLog(); }
  if (b.id === 'ladd') openDlg({ test: histTest });
  const r = D.records.find(x => x.id === (b.dataset.edit || b.dataset.del || b.dataset.score)); if (!r) return;
  if (b.dataset.score) return openScore(r);
  if (b.dataset.edit) openDlg({ ...bare(r), id: r.id });
  else { const back = [{ col: 'records', id: r.id, data: bare(r) }, ...D.scores.filter(s => s.rec === r.id).map(s => ({ col: 'scores', id: s.id, data: bare(s) }))];
    if (await drop('records', r.id)) toast(back.length > 1 ? '기록과 점수를 지웠습니다.' : '기록을 지웠습니다.', () => save(back)); }
});

/* ── 기록 창 ── draft 하나로 관리 */
function openDlg(d, keep) {
  const now = new Date();
  draft = keep ? d : { test: '', testName: '', date: ymd(now), time: hm(now), kind: 'class', cls: '', students: [], names: [], memo: '', auto: true, ...d };
  $('dt').textContent = draft.id ? '출제 기록 고치기' : '출제 기록하기'; $('derr').textContent = ''; $('dsq').value = ''; $('dnew').value = '';
  $('ddate').value = draft.date; $('dtime').value = draft.time; $('dmemo').value = draft.memo || '';
  const T = allTests(); let h = '<option value="">테스트를 고르세요</option>';
  for (const s of [...new Set(T.map(t => t.subj || '기타'))]) h += `<optgroup label="${esc(s)}">${opts(T.filter(t => (t.subj || '기타') === s).map(t => [t.id, t.name + (t.own ? '' : ` (${t.id})`)]))}</optgroup>`;
  const unknown = draft.test && !testOf(draft.test); if (unknown) h += `<option value="${esc(draft.test)}">${esc(draft.testName || draft.test)}</option>`;
  $('dtest').innerHTML = h; $('dtest').value = draft.test; $('dnamebox').hidden = !(unknown && !draft.testName); $('dname').value = '';
  if (!$('dlg').open) $('dlg').showModal(); drawTarget(true);
}
function drawTarget(first) {
  if (!draft) return; const cls = draft.kind === 'class';
  document.querySelectorAll('[data-kind]').forEach(b => b.setAttribute('aria-pressed', b.dataset.kind === draft.kind));
  $('dcls').hidden = !cls; $('dsq').hidden = $('dnewbox').hidden = cls;
  const gone = cls && draft.cls && !classOf(draft.cls);
  $('dcls').innerHTML = opts([...D.classes.map(c => [c.id, c.name]), ...(gone ? [[draft.cls, draft.clsName + ' (지운 반)']] : [])], '반을 고르세요'); $('dcls').value = draft.cls;
  /* 지워진 학생도 기록 고칠 때는 이름이 남아 있게 */
  const old = draft.students.map((id, i) => ({ id, name: draft.names[i] })).filter(s => s.name && !D.students.some(x => x.id === s.id));
  let pool = cls ? (draft.cls ? inClass(draft.cls) : []) : [...D.students].sort((a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true }));
  if (cls) pool = pool.concat(D.students.filter(s => draft.students.includes(s.id) && !pool.includes(s)));
  pool = pool.concat(old);
  const q = cls ? '' : $('dsq').value.trim(); const on = new Set(draft.students);
  const shown = pool.filter(s => !q || s.name.includes(q) || on.has(s.id));
  $('dhint').textContent = cls ? (!draft.cls ? '' : pool.length ? '결석한 학생은 눌러서 빼세요.' : '이 반은 학생 명단이 비어 있어 반 이름으로만 기록됩니다.') : on.size ? `${on.size}명 선택` : '받은 학생을 모두 고르세요.';
  $('dstu').innerHTML = shown.map(s => `<label><input type="checkbox" value="${esc(s.id)}" ${on.has(s.id) ? 'checked' : ''}>${esc(s.name)}</label>`).join(''); $('dstu').hidden = !shown.length;
  if (first === true) $('dstu').scrollTop = 0; drawDup();
}
function drawDup() {
  const R = draft.test ? sorted().filter(r => r.test === draft.test && r.id !== draft.id) : [], out = [];
  for (const id of draft.students) { const r = R.find(x => (x.students || []).includes(id)); if (r) out.push(`${nameOf(id)} ${dayLabel(r.date)}`); }
  const whole = draft.kind === 'class' && draft.cls && R.find(r => r.cls === draft.cls && !(r.students || []).length);
  if (whole) out.unshift(`이 반 ${dayLabel(whole.date)}`);
  $('ddup').hidden = !out.length; $('ddup').textContent = out.length ? `이미 받은 테스트입니다: ${out.join(', ')}` : '';
}
const nameOf = id => (D.students.find(s => s.id === id) || {}).name || draft.names[draft.students.indexOf(id)] || '';
const setStudents = ids => { const names = ids.map(nameOf); draft.students = ids; draft.names = names; };
$('dtest').onchange = () => { draft.test = $('dtest').value; draft.testName = ''; $('dnamebox').hidden = true; drawDup(); };
$('ddate').oninput = () => draft.date = $('ddate').value;
$('dtime').oninput = () => { draft.time = $('dtime').value; };
$('dmemo').oninput = () => draft.memo = $('dmemo').value;
document.querySelector('.seg').onclick = e => { const k = e.target.dataset.kind; if (!k || k === draft.kind) return; draft.kind = k; setStudents(k === 'class' && draft.cls ? inClass(draft.cls).map(s => s.id) : []); drawTarget(true); };
$('dcls').onchange = () => { draft.cls = $('dcls').value; setStudents(inClass(draft.cls).map(s => s.id)); drawTarget(true); };
$('dsq').oninput = () => drawTarget();
$('dstu').onchange = e => { const id = e.target.value; setStudents(e.target.checked ? [...draft.students, id] : draft.students.filter(x => x !== id));
  if (draft.kind === 'student') $('dhint').textContent = `${draft.students.length}명 선택`; drawDup(); };
async function newStudent() { const name = $('dnew').value.trim(); if (!name) return; const same = D.students.find(s => s.name === name), id = same ? same.id : 's' + newId();
  $('dnewb').disabled = true; const ok = same || await put('students', id, { name, cls: [] }); $('dnewb').disabled = false;
  if (ok) { if (!D.students.some(s => s.id === id)) D.students = [...D.students, { id, name, cls: [] }]; if (!draft.students.includes(id)) setStudents([...draft.students, id]); $('dnew').value = ''; drawTarget(); } }
$('dnewb').onclick = newStudent;
$('dnew').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); newStudent(); } };
$('form').addEventListener('input', () => $('derr').textContent = '');
$('dcancel').onclick = () => $('dlg').close();
$('dlg').addEventListener('close', () => { draft = null; if (!TABS.includes(location.hash.slice(1))) try { history.replaceState(null, '', '#' + tab); } catch (e) {} });
$('form').onsubmit = async e => {
  e.preventDefault(); const t = testOf(draft.test), name = t ? t.name : draft.testName || $('dname').value.trim();
  const bad = !draft.test ? '테스트를 골라 주세요.' : !name ? '테스트 이름을 적어 주세요.' : !draft.date ? '날짜를 골라 주세요.' : !draft.time ? '시각을 골라 주세요.'
    : draft.kind === 'class' && !draft.cls ? '반을 골라 주세요.' : draft.kind === 'student' && !draft.students.length ? '학생을 한 명 이상 골라 주세요.'
    : draft.kind === 'class' && inClass(draft.cls).length && !draft.students.length ? '받은 학생이 한 명도 없습니다. 한 명 이상 골라 주세요.' : '';
  $('derr').textContent = bad; if (bad) return;
  const c = draft.kind === 'class' ? classOf(draft.cls) : null, id = draft.id || 'r' + newId();
  const rec = { test: draft.test, testName: name, date: draft.date, time: draft.time, kind: draft.kind, cls: draft.kind === 'class' ? draft.cls : '', clsName: c ? c.name : draft.kind === 'class' ? draft.clsName || '' : '',
    students: draft.students, names: draft.students.map(nameOf), memo: (draft.memo || '').trim(), by: draft.by || REC.who, created: draft.created || new Date().toISOString() };
  $('dsave').disabled = true; const ok = await put('records', id, rec); $('dsave').disabled = false;
  if (ok) { $('dlg').close(); toast(`${dayLabel(rec.date)} ${timeLabel(rec.time)} 출제로 저장했습니다.`); } else $('derr').textContent = '저장하지 못했습니다. 적은 내용은 그대로 있으니 다시 저장을 눌러 주세요.';
};

/* ── 반·학생 ── */
const openC = new Set();
function drawClasses() {
  if ($('clist').contains(document.activeElement) && document.activeElement.tagName === 'INPUT' && document.activeElement.value) return;
  const loose = D.students.filter(s => !(s.cls || []).some(classOf));
  const box = (id, name, L) => `<details class="cls" data-c="${esc(id)}" ${openC.has(id) ? 'open' : ''}><summary>${esc(name)}<small>${L.length ? L.length + '명' : '명단 비어 있음'}</small></summary><div class="in">
    <div class="stu">${L.map(s => `<span>${esc(s.name)}<button data-out="${esc(s.id)}" aria-label="${esc(s.name)} 빼기">빼기</button></span>`).join('')}</div>
    <form class="add"><input id="in-${esc(id)}" placeholder="출결번호 (여러 명은 쉼표로)" aria-label="${esc(name)}에 추가할 학생" maxlength="300"><button class="btn">추가</button></form>
    ${id ? `<button class="lnk" data-ren="${esc(id)}">반 이름 바꾸기</button> &nbsp;<button class="lnk del" data-delc="${esc(id)}">반 지우기</button>` : ''}</div></details>`;
  const foc = document.activeElement && document.activeElement.id;
  $('clist').innerHTML = !ready ? '<div class="state">명단을 아직 불러오지 못했습니다.</div>' : D.classes.map(c => box(c.id, c.name, inClass(c.id))).join('') + (loose.length ? box('', '반 없는 학생', loose) : '') || '<div class="state">반을 먼저 추가하세요.</div>';
  if (foc && foc.startsWith('in-') && $(foc)) $(foc).focus();
}
$('clist').addEventListener('toggle', e => { const c = e.target.dataset.c; if (c === undefined) return; e.target.open ? openC.add(c) : openC.delete(c); }, true);
$('clist').addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target, cid = f.closest('details').dataset.c;
  if (f.dataset.ren) { const c = classOf(f.dataset.ren), v = f.querySelector('input').value.trim(); if (!v) return; f.querySelector('input').blur(); if (await put('classes', c.id, { ...bare(c), name: v })) toast('반 이름을 바꿨습니다.'); drawClasses(); return; }
  const inp = f.querySelector('input'), names = [...new Set(inp.value.split(/[,\n]/).map(x => x.trim()).filter(Boolean))], have = inClass(cid).map(s => s.name); let n = 0; const left = [];
  if (!ready) return toast('저장 공간에 연결된 뒤에 할 수 있습니다.');
  inp.disabled = true;
  const items = [];
  for (const name of names) { if (have.includes(name)) { left.push(name); continue; }
    const s = D.students.find(x => x.name === name); // 다른 반에 있는 번호면 그 학생을 이 반에도 넣는다
    items.push(s ? { col: 'students', id: s.id, data: { ...bare(s), cls: [...(s.cls || []), cid].filter(Boolean) } } : { col: 'students', id: 's' + newId(), data: { name, cls: cid ? [cid] : [] } }); }
  if (items.length) { if (await save(items)) n = items.length; else { inp.disabled = false; return; } }
  inp.disabled = false; inp.value = ''; drawClasses(); toast(n ? `${n}명을 추가했습니다.${left.length ? ` 추가 안 됨: ${left.join(', ')}` : ''}` : `추가하지 않았습니다. 이미 있는 번호인지 확인해 주세요: ${left.join(', ')}`);
});
$('clist').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return; const cid = b.closest('details').dataset.c;
  if (b.dataset.out) { const s = D.students.find(x => x.id === b.dataset.out), cls = (s.cls || []).filter(x => x !== cid);
    const ok = cls.length ? await put('students', s.id, { ...bare(s), cls }) : await drop('students', s.id);
    if (ok) toast(`${s.name} 학생을 뺐습니다.`, () => put('students', s.id, bare(s))); }
  if (b.dataset.ren) { const c = classOf(cid), f = document.createElement('form'); f.className = 'add'; f.dataset.ren = cid; f.innerHTML = '<input maxlength="60" aria-label="새 반 이름"><button class="btn">저장</button>'; f.firstChild.value = c.name; b.replaceWith(f); f.firstChild.focus(); }
  if (b.dataset.delc) { const c = classOf(cid); if (inClass(cid).length) return toast('학생을 먼저 빼야 반을 지울 수 있습니다.'); if (await drop('classes', cid)) toast('반을 지웠습니다.', () => put('classes', cid, bare(c))); }
});
$('cform').onsubmit = async e => { e.preventDefault(); const name = $('cname').value.trim(); if (!name) return; const id = 'c' + newId();
  if (await put('classes', id, { name, order: Math.max(0, ...D.classes.map(c => c.order || 0)) + 1 })) { $('cname').value = ''; openC.add(id); drawClasses(); toast('반을 추가했습니다.'); } };

/* ── 화면 전환 ── */
function draw() { if (tab === 'tests') drawTests(); if (tab === 'log') drawLog(); if (tab === 'classes') drawClasses(); }
function show(t) { tab = t; TABS.forEach(x => $(x).hidden = x !== t); document.querySelectorAll('nav button').forEach(b => b.dataset.tab === t ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')); draw(); }
function go(t) { if (location.hash === '#' + t) show(t); else location.hash = t; }
function route() { const h = decodeURIComponent(location.hash.slice(1)); if (TABS.includes(h)) return show(h); show(tab); if (/^M\d{5}$/.test(h)) { wanted = h; openWanted(); } }
function openWanted() { if (!wanted || !base.length || !ready) return; const t = wanted; wanted = ''; openDlg({ test: t }); }
document.querySelector('nav').onclick = e => { if (e.target.dataset.tab) { histTest = ''; go(e.target.dataset.tab); } };
addEventListener('hashchange', route);
['tq', 'tsubj', 'tkind'].forEach(i => $(i).addEventListener('input', drawTests)); ['lq', 'lwho', 'lper'].forEach(i => $(i).addEventListener('input', drawLog));

/* ── 점수 창 ── 바뀐 칸만 저장해서, 두 사람이 나눠 적어도 서로 지우지 않는다 */
let sc = null, warned = false;
function openScore(r) {
  sc = { id: r.id, was: {} }; warned = false; $('serr').textContent = ''; $('snew').value = '';
  $('sinfo').textContent = `${r.testName} · ${dayLabel(r.date)} ${r.kind === 'class' ? r.clsName : ''}`;
  $('slist').innerHTML = ''; (r.students || []).forEach((id, i) => scoreRow(id, r.names[i], scoreOf(r, id)));
  sumUp(); $('sdlg').showModal(); ($('slist').querySelector('input') || $('snew')).focus();
}
function scoreRow(id, no, s) {
  const el = document.createElement('label'); sc.was[id] = s ? String(s.score) : '';
  el.innerHTML = `<b>${esc(no)}</b><input inputmode="decimal" autocomplete="off" maxlength="5" data-s="${esc(id)}" data-no="${esc(no)}" value="${esc(sc.was[id])}"><span>점</span>`;
  $('slist').append(el);
}
const cells = () => [...$('slist').querySelectorAll('input')];
const changed = () => cells().filter(i => i.value.trim() !== sc.was[i.dataset.s]);
const okScore = v => v === '' || /^\d{1,3}(\.\d)?$/.test(v) && +v <= 100;
function sumUp() { const V = cells().map(i => i.value.trim()).filter(v => v && okScore(v)).map(Number);
  $('ssum').textContent = `${V.length}/${cells().length}명 입력` + (V.length ? ` · 평균 ${+(V.reduce((a, b) => a + b, 0) / V.length).toFixed(1)}점` : ''); }
$('slist').addEventListener('input', () => { $('serr').textContent = ''; warned = false; sumUp(); });
$('slist').addEventListener('focusin', e => e.target.select && e.target.select());
$('slist').addEventListener('keydown', e => { if (e.isComposing) return; const L = cells(), n = L.indexOf(e.target), d = e.key === 'Enter' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
  if (!d || n < 0) return; e.preventDefault(); (L[n + d] || (d > 0 ? $('ssave') : e.target)).focus(); });
async function addScoreStudent() {
  const name = $('snew').value.trim(), r = D.records.find(x => x.id === sc.id); if (!name) return; if (!r) { $('serr').textContent = '이 기록은 지워졌습니다.'; return; }
  const same = D.students.find(s => s.name === name), id = same ? same.id : 's' + newId();
  if (r.students.includes(id)) { $('serr').textContent = '이미 있는 번호입니다.'; return; }
  const items = [{ col: 'records', id: r.id, data: { ...bare(r), students: [...r.students, id], names: [...r.names, name] } }];
  if (!same) items.unshift({ col: 'students', id, data: { name, cls: r.cls ? [r.cls] : [] } });
  $('snewb').disabled = true; const ok = await save(items); $('snewb').disabled = false;
  if (ok && sc) { scoreRow(id, name); $('snew').value = ''; sumUp(); $('snew').focus(); }
}
$('snewb').onclick = addScoreStudent;
$('snew').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addScoreStudent(); } };
function leave() { if (changed().length && !warned) { warned = true; $('serr').textContent = '저장하지 않은 점수가 있습니다. 그만두려면 한 번 더 누르세요.'; return false; } $('sdlg').close(); return true; }
$('scancel').onclick = leave;
$('sdlg').addEventListener('cancel', e => { e.preventDefault(); leave(); });
$('sform').onsubmit = async e => {
  e.preventDefault(); const C = changed(), bad = C.find(i => !okScore(i.value.trim()));
  if (bad) { $('serr').textContent = `${bad.dataset.no}번 점수는 0부터 100까지 숫자로 적어 주세요.`; bad.focus(); return; }
  if (!C.length) { $('sdlg').close(); return; }
  const items = C.map(i => { const v = i.value.trim(), stu = i.dataset.s; return { col: 'scores', id: `${sc.id}_${stu}`, data: v === '' ? null : { rec: sc.id, stu, no: i.dataset.no, score: +v, by: REC.who } }; });
  $('ssave').disabled = true; const ok = await save(items); $('ssave').disabled = false;
  if (!ok) { $('serr').textContent = '저장하지 못했습니다. 적은 점수는 그대로 있으니 다시 저장을 눌러 주세요.'; return; }
  if (!D.records.some(r => r.id === sc.id)) { $('serr').textContent = '그사이 이 기록이 지워져 점수를 저장하지 못했습니다.'; return; }
  $('sdlg').close(); toast(`점수 ${items.length}명을 저장했습니다.`);
};

/* ── 들어가기 ── */
function askLogin(t) { $('lerr').textContent = t || ''; $('login').hidden = false; $('app').hidden = true; $('lwhoami').value = $('lwhoami').value || REC.who; for (const d of document.querySelectorAll('dialog[open]')) d.close(); }
$('login').onsubmit = async e => {
  e.preventDefault(); const pw = $('lpw').value, who = $('lwhoami').value.trim();
  if (!who || !pw) { $('lerr').textContent = '이름과 비밀번호를 적어 주세요.'; return; }
  $('lgo').disabled = true; $('lerr').textContent = '확인하는 중입니다.';
  try { await REC.login(pw, who); $('lpw').value = ''; enter(); }
  catch (x) { $('lerr').textContent = { pw: '비밀번호가 맞지 않습니다.', setup: '아직 저장소가 연결되지 않았습니다.', net: '연결하지 못했습니다. 인터넷을 확인하고 다시 눌러 주세요.' }[x.code] || '들어가지 못했습니다. 다시 눌러 주세요.'; }
  $('lgo').disabled = false;
};
$('out').onclick = () => { REC.logout(); ready = false; for (const c in D) D[c] = []; $('lwhoami').value = ''; draw(); askLogin(''); };

/* ── 시작 ── */
function conn(t) { $('conn').textContent = t; $('conn').hidden = !t; }
function enter() { $('login').hidden = true; $('app').hidden = false; $('me').textContent = REC.who; route(); }
REC.sub(d => {
  for (const c in D) D[c] = d[c]; D.classes = [...D.classes].sort((a, b) => (a.order || 0) - (b.order || 0) || a.name.localeCompare(b.name, 'ko'));
  ready = true; conn(''); draw(); if (draft && !$('dstu').contains(document.activeElement)) drawTarget(); openWanted();
});
async function refresh() {
  if (!REC.on || document.hidden) return;
  try { await REC.refresh(); if (ready) conn(''); } catch (e) { if (e.code === 'pw') askLogin(WHY.pw); else conn(ready ? '연결이 끊겨 조금 전 기록을 보여 줍니다. 연결되면 저절로 새로 고칩니다.' : '저장된 기록을 불러오지 못했습니다. 연결되면 저절로 나타납니다.'); }
}
setInterval(refresh, 30000); document.addEventListener('visibilitychange', refresh);
const LV = t => t.includes(' · ') ? t.split(' · ').pop().split(' ')[0] : '';
fetch('data/list.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw 0; return r.json(); }).then(L => {
  base = L.filter(s => s.k.endsWith('테스트') && /^M\d{5}$/.test(s.no)).map(s => { const subj = s.m.length === 1 ? s.m[0] : s.s;
    return { id: s.no, subj, kind: s.k, lv: LV(s.t), n: s.q[1], q: `f/${s.q[0]}.pdf`, a: s.a ? `f/${s.a[0]}.pdf` : '',
      name: s.t.startsWith('전과정') ? s.s + s.t.slice(3) : [...s.m, s.s].some(x => s.t.startsWith(x)) ? s.t : `${subj} ${s.t}` }; });
  draw(); openWanted();
}).catch(() => { $('tcount').textContent = '시험지 목록을 불러오지 못했습니다. 새로고침해 주세요.'; });
if (REC.on) { enter(); refresh(); } else { show('tests'); askLogin(''); }
}
