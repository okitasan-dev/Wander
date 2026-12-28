// 3.88.1: one import can be removed from a merged guide (My guides), also from a guide saved before imports had ids. Places
// another import found stay, Undo puts everything back, and one import alone is just Remove. Synthetic guides, no network.
const {ROOT, OUT} = require('./paths');
const {chromium} = require('playwright');
let fails = 0; const ok = (t, c, x = '') => { console.log((c ? 'ok   ' : 'FAIL ') + t, c ? '' : JSON.stringify(x)); if(!c) fails++; };
(async () => {
  const b = await chromium.launch(), errs = [];
  for(const older of [false, true]){
    const tag = older ? 'older guide: ' : '';
    const pg = await b.newPage({viewport: {width: 390, height: 844}, deviceScaleFactor: 2, serviceWorkers: 'block', colorScheme: 'dark'}); pg.on('pageerror', e => errs.push(e.message));
    await pg.route(/^https?:/, r => r.abort());
    await pg.goto('file://' + ROOT + '/index.html');
    await pg.evaluate(async older => {
      Object.assign(state, {pos: {lat: 34, lon: -118}, manual: true, city: 'Example City', cc: 'us', mode: 'history', langs: ['en'], loading: false, lastLoadTime: Date.now()});
      const P = (n, k) => ({name: n, lat: 34 + k * .002, lon: -118.002, summary: 'About ' + n});
      const G = (by, focus, places, o = {}) => JSON.stringify({wander: 1, by, area: {name: 'Example', lat: 34, lon: -118, summary: by + ' on the area'}, research: {kind: o.kind || 'land', focus, depth: 'deep', radius: 800, lat: 34, lon: -118, locality: 'Example City', country: 'us'}, places, ...(o.tours ? {tours: o.tours} : {})});
      await importGuide(G('ChatGPT', 'everything', [P('Harbor Fort', 1), P('Mission Ridge', 2), P('Stone Keep', 3)]));
      await importGuide(G('ChatGPT', 'vanished', [P('Opera Palace', 4), P('Trolley Barn', 5)]));
      await importGuide(G('Claude', 'everything', [P('Granite Bank', 6), P('Harbor Fort', 1)]));
      const S = (n, k) => ({name: n, lat: 34 + k * .002, lon: -118.002});
      await importGuide(G('Claude', 'everything', [], {kind: 'tours', tours: [{name: 'Old Town Walk', stops: [S('Mission Ridge', 2), S('Weather Tower', 7)]}]}));
      await importGuide(G('Claude', 'ghosts', [P('Weeping Well', 8)]));
      if(older) await saveGuides(loadGuides().map(g => { const strip = x => x && x.map(({found, ...r}) => r), L = {...g.latest, places: strip(g.latest.places)};
        return {...g, imports: g.imports.map(({id, ...r}) => r), places: strip(g.places), tours: strip(g.tours), latest: L}; }));
      window.names = () => loadGuides()[0].places.map(p => p.name).sort().join();
      window.g0 = () => loadGuides()[0];
      openGuide(); guidePanel(true); document.querySelectorAll('#gList details').forEach(d => d.open = true);
    }, older);
    const all = await pg.evaluate(() => names()), saved = await pg.evaluate(() => localStorage['wander.guides']);
    ok(tag + 'five imports, each with its own Delete', await pg.locator('#gList .gcut').count() === 5 && all.split(',').length === 8, all);
    ok(tag + 'the whole guide\'s button says Remove all', await pg.innerText('#gList [data-rm]') === 'Remove all');
    await pg.locator('#gList .gentry').scrollIntoViewIfNeeded(); await pg.waitForTimeout(400);
    // swipe the row left, then tap Delete
    const cut = async (label, last) => { const all = pg.locator(`#gList .gcut[aria-label="Delete this import: ${label}"]`), del = last ? all.last() : all.first(), li = del.locator('..'); await li.scrollIntoViewIfNeeded(); const r = await li.boundingBox();
      await pg.mouse.move(r.x + 250, r.y + 20); await pg.mouse.down(); await pg.mouse.move(r.x + 200, r.y + 22, {steps: 4}); await pg.mouse.move(r.x + 170, r.y + 22, {steps: 4}); await pg.mouse.up(); await pg.waitForTimeout(300); if(cut.shot){ cut.shot = 0; await pg.screenshot({path: OUT + '/guide-imports.png'}); } await del.click(); await pg.waitForTimeout(200); };
    const st = () => pg.evaluate(() => [...document.querySelectorAll('#gList li')].map(l => +l.classList.contains('cut')).join(''));
    const sw = async (i, dx, dy = 0) => { const r = await pg.locator('#gList li').nth(i).boundingBox(); await pg.mouse.move(r.x + 200, r.y + 20); await pg.mouse.down(); await pg.mouse.move(r.x + 200 + dx, r.y + 20 + dy, {steps: 6}); await pg.mouse.up(); await pg.waitForTimeout(250); };
    const hidden = () => pg.evaluate(() => [...document.querySelectorAll('.gcut')].every(b => b.getBoundingClientRect().left >= b.parentNode.getBoundingClientRect().right - 1));
    const seq = [await hidden()]; await sw(1, -20); seq.push(await st()); await sw(1, -90); seq.push(await st()); await sw(2, -90); seq.push(await st()); await sw(2, 90); seq.push(await st());
    await pg.locator('#gList li').nth(0).click({position: {x: 60, y: 20}}); seq.push(await st()); await pg.locator('#gList li').nth(0).click({position: {x: 60, y: 20}}); seq.push(await st());
    ok(tag + 'swipe left shows Delete (a nudge doesn\'t), one at a time, right hides it, a tap too', seq.join() === 'true,00000,01000,00100,00000,10000,00000', seq);
    await pg.evaluate(() => document.querySelector('.gcut').focus()); await pg.keyboard.press('Shift+Tab'); await pg.keyboard.press('Tab'); await pg.waitForTimeout(300);
    ok(tag + 'reached by keyboard, it shows', !await hidden()); await pg.evaluate(() => document.activeElement.blur()); cut.shot = !older;
    await cut('Vanished places');
    ok(tag + 'Vanished places out: just its two places go', await pg.evaluate(() => names()) === 'Granite Bank,Harbor Fort,Mission Ridge,Stone Keep,Weather Tower,Weeping Well', await pg.evaluate(() => names()));
    const msg = await pg.innerText('#gMsg'); ok(tag + 'it says so, with Undo on screen', /^Import removed: 2 places gone\. Undo/.test(msg) && await pg.evaluate(() => { const r = $('#gUndo').getBoundingClientRect(); return document.elementFromPoint(r.left + 5, r.top + r.height / 2) === $('#gUndo'); }), msg);
    if(!older) await pg.screenshot({path: OUT + '/guide-imports-after.png'});
    await pg.click('#gUndo'); ok(tag + 'Undo puts it back', await pg.evaluate(() => localStorage['wander.guides']) === saved);
    // ChatGPT's Everything (the lower of two): Harbor Fort is Claude's too, Mission Ridge is a tour stop
    await cut('Everything', true);
    let s = await pg.evaluate(() => ({n: names(), m: $('#gMsg').textContent, c: g0().count}));
    ok(tag + 'places another import found too stay', s.n === 'Granite Bank,Harbor Fort,Mission Ridge,Opera Palace,Trolley Barn,Weather Tower,Weeping Well' && /1 place gone, 2 kept as other imports found them too/.test(s.m) && s.c === 4, s);
    await cut('Vanished places'); await pg.waitForTimeout(200);
    s = await pg.evaluate(() => ({v: g0().places.map(p => Object.keys(p.voices || {}).join()).join('|'), a: Object.keys(g0().area.voices).join(), sum: g0().area.summary}));
    ok(tag + 'nothing left by ChatGPT: its words go (but not a tour stop\'s only text)', s.v.split('|').filter(x => /chatgpt/.test(x)).length === 1 && s.a === 'claude' && s.sum === 'Claude on the area', s);
    await cut('Walking tours · Everything'); await pg.waitForTimeout(200);
    s = await pg.evaluate(() => ({n: names(), t: (g0().tours || []).length}));
    ok(tag + 'the walking tours out, with their stops', s.t === 0 && s.n === 'Granite Bank,Harbor Fort,Weeping Well', s);
    await cut('Ghosts & folklore'); await pg.waitForTimeout(200);
    s = await pg.evaluate(() => ({n: names(), cuts: document.querySelectorAll('.gcut').length, rm: document.querySelector('#gList [data-rm]').textContent, latest: !!g0().latest, last: guideTags(g0()).every(x => x.last)}));
    ok(tag + 'one import left: just Remove', s.n === 'Granite Bank,Harbor Fort' && !s.cuts && s.rm === 'Remove' && !s.latest && s.last, s);
    await pg.close();
  }
  // earlier imports, from before searches were listed; and a real touch swipe
  const ctx = await b.newContext({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true, serviceWorkers: 'block'}), pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/^https?:/, r => r.abort()); await pg.goto('file://' + ROOT + '/index.html');
  await pg.evaluate(async () => { const P = (n, k) => ({name: n, lat: 34 + k * .002, lon: -118, sources: [], themes: []});
    await saveGuides([{id: 'g-old', mode: 'history', count: 3, savedAt: 5, area: {name: 'Example', lat: 34, lon: -118}, places: [P('Old Mill', 1), P('Old Kiln', 2), P('New Fort', 3)], imports: [{kind: 'land', focus: 'war', added: 1, at: 5}], latest: {places: [P('New Fort', 3)], area: {name: 'Example'}}}]);
    openGuide(); guidePanel(true); document.querySelectorAll('#gList details').forEach(d => d.open = true); });
  const li = pg.locator('#gList li', {hasText: 'Earlier imports'}); await li.scrollIntoViewIfNeeded(); await pg.waitForTimeout(300);
  const r = await li.boundingBox(), cdp = await ctx.newCDPSession(pg), t = (type, x) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints: x == null ? [] : [{x, y: r.y + 20}]});
  await t('touchStart', 260); for(let x = 250; x >= 170; x -= 10) await t('touchMove', x); await t('touchEnd'); await pg.waitForTimeout(300);
  ok('a finger\'s swipe shows Delete', await li.evaluate(l => l.classList.contains('cut')));
  await li.locator('.gcut').tap(); await pg.waitForTimeout(300);
  const e = await pg.evaluate(() => [loadGuides()[0].places.map(p => p.name).join(), loadGuides()[0].count].join());
  ok('earlier imports out: only the listed search\'s place stays', e === 'New Fort,1', e);
  await b.close(); console.log((fails ? 'FAIL' : 'PASS') + ' errors', errs); process.exit(fails || errs.length ? 1 : 0);
})();
