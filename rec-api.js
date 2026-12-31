// 출제 기록 저장소 연결. 기록은 이 사이트가 아니라 원장님 구글 시트에 있고, 비밀번호가 맞아야 읽고 쓴다.
// 비밀번호는 여기 적지 않는다(각자 화면에서 한 번 적으면 그 기기에만 남는다).
const REC = (() => {
  'use strict';
  const URL_ = '';
  const KEY = 'filebox-rec', COLS = ['classes', 'students', 'tests', 'records', 'scores'];
  let me = null, rev = '', data = null, chain = Promise.resolve();
  try { me = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  const subs = [];
  const fail = code => Object.assign(new Error(code), { code });
  async function call(body, as) {
    if (!URL_) throw fail('setup');
    const c = new AbortController(), t = setTimeout(() => c.abort(), 40000);
    let j;
    // text/plain 이라야 구글 웹 앱이 사전 확인 없이 받는다
    try { j = await (await fetch(URL_, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...as, ...body }), signal: c.signal })).json(); }
    catch (e) { throw fail('net'); } finally { clearTimeout(t); }
    if (!j.ok) throw fail(j.err || 'fail');
    return j;
  }
  function take(j) { rev = j.rev; if (j.same) return; data = Object.fromEntries(COLS.map(c => [c, j.data[c] || []])); subs.forEach(f => f(data)); }
  const line = f => { const p = chain.then(f); chain = p.catch(() => {}); return p; }; // 한 번에 하나씩, 순서대로
  return {
    get on() { return !!me; }, get who() { return me ? me.who : ''; }, get data() { return data; },
    sub(f) { subs.push(f); if (data) f(data); },
    login: (pw, who) => line(async () => { const as = { pw, who }, j = await call({ op: 'list' }, as); me = as; try { localStorage.setItem(KEY, JSON.stringify(as)); } catch (e) {} take(j); }),
    logout() { me = null; data = null; rev = ''; try { localStorage.removeItem(KEY); } catch (e) {} },
    refresh: () => line(async () => { if (me) take(await call({ op: 'list', rev: data ? rev : '' }, me)); }),
    save: items => line(async () => { if (!me) throw fail('pw'); take(await call({ op: 'save', items }, me)); }),
  };
})();
