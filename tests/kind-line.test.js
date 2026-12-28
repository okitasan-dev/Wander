// 3.88.2: each place card names its kind (with its pin's colour) and its themes, in the words Filter and the theme chips use;
// the kinds' colours are easy to tell apart. Synthetic places, no network.
const {OUT} = require('./paths');
const {chromium} = require('playwright');
let fails = 0; const ok = (t, c, x = '') => { console.log((c ? 'ok   ' : 'FAIL ') + t, c ? '' : JSON.stringify(x)); if(!c) fails++; };
(async () => {
  // over http: from file://, Chromium now and then loses everything a page saved when it reloads (nothing in the app clears it)
  const srv = await require('./serve')(0), base = 'http://localhost:' + srv.address().port;
  const b = await chromium.launch(), errs = [];
  for(const [style, dark] of [['ios', true], ['material', false]]){
    const pg = await b.newPage({viewport: {width: 390, height: 1500}, deviceScaleFactor: 2, serviceWorkers: 'block', colorScheme: dark ? 'dark' : 'light'}); pg.on('pageerror', e => errs.push(e.message));
    await pg.addInitScript(s => localStorage['wander.style'] = JSON.stringify(s), style);
    await pg.route(u => !u.href.startsWith(base), r => r.abort()); await pg.goto(base + '/index.html');
    const r = await pg.evaluate(async () => {
      Object.assign(state, {pos: {lat: 34, lon: -118}, manual: true, city: 'Example City', cc: 'us', mode: 'history', langs: ['en'], loading: false, lastLoadTime: Date.now()});
      const P = (name, k, type, themes, o = {}) => ({name, lat: 34 + k * .002, lon: -118.001, summary: 'A local place.', type, themes, ...o});
      await importGuide(JSON.stringify({wander: 1, by: 'Claude', area: {name: 'Example', lat: 34, lon: -118}, places: [
        P('Grand Hotel', 1, 'building', ['ghosts'], {folklore: true}), P('Old Theater', 2, 'lost', ['lost', 'film']), P('Mural Alley', 3, 'art', []),
        P('Shell Mound', 4, 'ancient', ['indigenous']), P('Studio Row', 5, 'building', ['film', 'architecture', 'people', 'war', 'ghosts']), P('Something', 6, 'other', ['war'])]}));
      render();
      window.line = n => { const a = [...document.querySelectorAll('#listWrap article')].find(x => x.querySelector('h3').textContent.includes(n)), k = a.querySelector('.kind'); return k ? k.textContent : ''; };
      const col = c => { const i = document.createElement('i'); i.className = 'lg c-' + c; document.body.append(i); const v = getComputedStyle(i).backgroundColor; i.remove(); return v.match(/\d+/g).map(Number); };
      const all = CATS.history.order.map(c => [c, col(c)]); let near = [999];
      all.forEach(([a, x], i) => all.slice(i + 1).forEach(([b, y]) => { const d = Math.hypot(...x.map((v, j) => v - y[j])); if(d < near[0]) near = [Math.round(d), a, b]; }));
      const a = document.querySelector('#listWrap article');
      return {under: a.querySelector('.kind').getBoundingClientRect().top >= a.querySelector('.meta').getBoundingClientRect().bottom - 1, hotel: line('Grand'), lost: line('Old Theater'), art: line('Mural'), anc: line('Shell'), many: line('Studio'), other: line('Something'), tag: /(^|[^&] )Folklore/.test(a.querySelector('.meta').textContent),
        dot: getComputedStyle(a.querySelector('.kind .lg')).backgroundColor === getComputedStyle(a.querySelector('.num')).backgroundColor, near};
    });
    const t = style + ': ';
    ok(t + 'under the distance, on its own line', r.under, r); ok(t + 'kind, then theme', r.hotel === 'Buildings & streets · Ghosts & folklore', r);
    ok(t + 'the separate Folklore tag is gone; the dot matches the number', !r.tag && r.dot, r);
    ok(t + 'Lost places not said twice', r.lost === 'Ruins & lost places · Film & TV', r.lost);
    ok(t + 'no theme: the kind alone; no kind: the theme alone', r.art === 'Public art & oddities' && r.other === 'War & conflict', r);
    ok(t + 'closed, three themes and how many more', r.many === 'Buildings & streets · Film & TV · Ghosts & folklore · Notable people · +2', r.many);
    ok(t + 'kind colours well apart', r.near[0] > 50, r.near);
    const m = await pg.evaluate(() => { state.lens = new Set(['war']); render(); const c = line('Studio'); state.lens = new Set(); state.nearby.forEach(x => state.expanded.add(x.it.key)); render(); const o = line('Studio'); state.expanded.clear(); render(); return [c, o]; });
    ok(t + 'a picked chip comes first; opened, all of them', /streets · War & conflict/.test(m[0]) && m[1].split(' · ').length === 6, m);
    const count = () => pg.evaluate(() => [document.querySelectorAll('#listWrap .kind').length, $('#optKind').checked].join());
    const seq = [await count()]; await pg.evaluate(() => { $('#settings').open = true; $('#setMain').open = true; });
    await pg.locator('label:has(#optKind)').click(); seq.push(await count());
    if(!dark) { await pg.waitForTimeout(400); await pg.screenshot({path: OUT + '/kind-line-setting.png'}); }
    await pg.reload(); seq.push(await pg.evaluate(() => $('#optKind').checked + ',' + kindLine({key: 'x', facts: ['Church'], versions: {}}, false).length));
    await pg.evaluate(() => { Object.assign(state, {pos: {lat: 34, lon: -118}, manual: true, mode: 'history', langs: ['en'], loading: false, lastLoadTime: Date.now()}); $('#settings').open = true; $('#setMain').open = true; render(); });
    await pg.locator('label:has(#optKind)').click(); seq.push(await count()); await pg.evaluate(() => $('#settings').open = false);
    ok(t + 'Settings hides the line at once, remembers it, and brings it back', seq.join('|') === '6,true|0,false|false,0|6,true', seq);
    await pg.evaluate(() => scrollTo(0, document.querySelector('#listWrap article').getBoundingClientRect().top + scrollY - 80)); await pg.waitForTimeout(700);
    await pg.screenshot({path: OUT + `/kind-line-${style}.png`}); await pg.close();
  }
  await b.close(); console.log((fails ? 'FAIL' : 'PASS') + ' errors', errs); process.exit(fails || errs.length ? 1 : 0);
})();
