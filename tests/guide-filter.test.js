// 3.88.0: Filter's "From my AI guides": rows named as in the Focus menu, Latest import, and Show only these after an import.
// Older guides are labelled only where it is certain which search found a place. Synthetic guides, no network.
const {ROOT, OUT} = require('./paths');
const {chromium} = require('playwright');
let fails = 0; const ok = (t, c, x = '') => { console.log((c ? 'ok   ' : 'FAIL ') + t, c ? '' : JSON.stringify(x)); if(!c) fails++; };
(async () => {
  const b = await chromium.launch(), errs = [];
  const pg = await b.newPage({viewport: {width: 390, height: 844}, deviceScaleFactor: 2, serviceWorkers: 'block'}); pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/^https?:/, r => r.abort());
  await pg.goto('file://' + ROOT + '/index.html');
  await pg.evaluate(() => {
    Object.assign(state, {pos: {lat: 34, lon: -118}, manual: true, city: 'Example City', cc: 'us', mode: 'history', langs: ['en'], loading: false, lastLoadTime: Date.now()});
    state.items.set('Q1', {key: 'Q1', qid: 'Q1', lat: 34.001, lon: -118, src: 'Wikipedia', facts: [], versions: {en: {title: 'Old Film Studio', extract: 'A film studio, a filming location.', url: ''}}, factsLoaded: true, chainChecked: CHAIN_V});
    window.G = (focus, names, o = {}) => JSON.stringify({wander: 1, by: 'Claude', ...o.top, area: {name: 'Example', lat: o.lat || 34, lon: -118},
      ...(focus ? {research: {kind: o.kind || 'land', focus, depth: 'quick', radius: 800, lat: 34, lon: -118}} : {}),
      places: names.map((n, i) => ({name: n, lat: (o.lat || 34) + .002 + i * .0015 + (o.off || 0), lon: -118.002, summary: 'A local place.', type: 'building'}))});
    window.paste = async t => { const was = importStart(); importDone(await importGuide(t), was); };
    window.cards = () => state.nearby.map(r => (r.it.ai || {}).name || bestVersion(r.it).v.title).sort();
    window.rows = () => [...document.querySelectorAll('#fltAi button')].map(x => [...x.children].map(c => c.textContent).join(' '));
    render();
  });
  ok('no guides: no section', await pg.evaluate(() => { render(); return $('#fltAi').hidden && $('#fltAiH').hidden; }));
  await pg.evaluate(() => paste(G('castles', ['Harbor Fort', 'Mission Ridge', 'Stone Keep'])));
  await pg.evaluate(() => paste(G('plaques', ['Harbor Fort', 'Founders Tablet'], {off: .0001})));
  await pg.evaluate(() => paste(G('film', ['Bronson Steps'], {kind: 'tours', off: -.003})));
  let r = await pg.evaluate(() => rows());
  ok('a row per search, in the Focus menu\'s words, with counts', JSON.stringify(r) === JSON.stringify(['All my AI guides 5', 'Latest import 1', 'Film & TV locations 1', 'Plaques & markers 2', 'Castles, missions & forts 3', 'Walking tours 1']), r);
  await pg.click('.lg-filtbtn'); await pg.click('#fltAi [data-only="ask:castles"]');
  ok('a Focus shows just what that search found', (await pg.evaluate(() => cards())).join() === 'Harbor Fort,Mission Ridge,Stone Keep', await pg.evaluate(() => cards()));
  ok('the note names it', /AI guides: Castles, missions & forts only/.test(await pg.innerText('.hidden-note')));
  await pg.click('#fltAi [data-only="ask:plaques"]');
  ok('two: places from either; one found by both searches counts for both', (await pg.evaluate(() => cards())).join() === 'Founders Tablet,Harbor Fort,Mission Ridge,Stone Keep');
  await pg.locator('#fltAi').scrollIntoViewIfNeeded(); await pg.waitForTimeout(400); await pg.screenshot({path: OUT + '/guide-filter.png'});
  await pg.click('#fltAi [data-only="ai"]');
  ok('All my AI guides replaces them; the studio stays out', await pg.evaluate(() => [...state.only].join() === 'ai' && cards().length === 5 && !cards().includes('Old Film Studio')));
  await pg.click('#fltReset'); ok('Show everything', (await pg.evaluate(() => cards())).length === 6);
  await pg.click('#fltDone');
  // Show only these
  await pg.evaluate(async () => { openGuide(); state.lens = new Set(['war']); setHiddenCat(new Set(['bldg'])); await paste(G('ghosts', ['Weeping Well', 'Stone Keep'], {off: .0045})); });
  await pg.waitForTimeout(300); await pg.screenshot({path: OUT + '/guide-filter-msg.png'});
  await pg.click('#gMsg [data-latest]');
  let s = await pg.evaluate(() => ({c: cards().join(), open: $('#guide').open, scan: !!mapScan, only: localStorage['wander.only']}));
  ok('Show only these: the import alone, other filters cleared, sheet closed, no new search', s.c === 'Stone Keep,Weeping Well' && !s.open && !s.scan && s.only === '["last"]', s);
  await pg.evaluate(() => { const a = JSON.parse(G('film', ['Reel One'], {off: .006})), c = JSON.parse(G('film', ['Reel Two'], {off: .009})); return paste([a, c].map((x, i) => JSON.stringify({...x, part: i + 1, parts: 2})).join('\n')); });
  ok('a reply in parts: every part is the latest import', (await pg.evaluate(() => cards())).join() === 'Reel One,Reel Two', await pg.evaluate(() => cards()));
  await pg.waitForTimeout(1100);
  await pg.evaluate(() => paste(G('war', ['Far Bunker'], {lat: 34.2})));
  await pg.click('#showAllSrc').catch(() => {}); await pg.evaluate(() => { openGuide(); return paste(G('war', ['Far Trench'], {lat: 34.2, off: .003})); });
  await pg.click('#gMsg [data-latest]'); await pg.waitForTimeout(500);
  s = await pg.evaluate(() => ({c: cards().join(), scan: !!mapScan, lat: M.map.getCenter().lat}));
  ok('out of range: the map goes there', s.scan && s.c === 'Far Trench' && Math.abs(s.lat - 34.205) < .03, s);
  // older guides
  const old = await pg.evaluate(() => { const P = n => ({name: n, lat: 34, lon: -118 + n.length / 100}), R = f => ({kind: 'land', focus: f});
    const t = g => guideTags(g).map(x => (x.last ? '*' : '') + x.asked.join('+'));
    return [t({count: 2, imports: [R('film'), R('film')], places: [P('a'), P('bbb')], latest: {places: [P('a')], research: R('film')}}),
      t({count: 2, imports: [R('film'), R('war')], places: [P('a'), P('bbb')], latest: {places: [P('bbb')], research: R('war')}}),
      t({count: 1, places: [P('a')]}), t({count: 1, topic: 'springs', places: [P('a')]}),
      t({count: 2, imports: [R('film')], places: [P('a'), P('bbb')], latest: {places: [P('a')], research: R('film')}})]; });
  ok('older guides: labelled only where certain', JSON.stringify(old) === JSON.stringify([['*film', 'film'], ['', '*war'], ['*'], ['*springs'], ['*film', '']]), old);
  const kept = await pg.evaluate(async () => { const P = {name: 'Alpha Hall', lat: 35, lon: -118, sources: [], themes: []}, g = {id: 'g-x', mode: 'history', count: 1, savedAt: 1, area: {name: 'Z', lat: 35, lon: -118}, places: [P], imports: [{kind: 'land', focus: 'film'}], latest: {places: [P]}};
    const l = [g]; addGuideTo(l, normalizeGuide(JSON.parse(G('war', ['Beta Fort'], {lat: 35, off: .01})))); return l[0].places.map(p => p.asked.join()); });
  ok('an older guide keeps its label when another search joins it', kept.join('|') === 'film|war', kept);
  // Nature has its own topics
  await pg.evaluate(async () => { state.only = new Set(['ask:castles', 'ask:springs']); setMode('nature', {search: false}); render(); });
  ok('Nature: History\'s topics don\'t hide its places', (await pg.evaluate(() => onlyKeys())).join() === 'ask:springs');
  await b.close(); console.log((fails ? 'FAIL' : 'PASS') + ' errors', errs); process.exit(fails || errs.length ? 1 : 0);
})();
