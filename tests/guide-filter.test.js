// 3.88.0, 3.90.0: Filter's "From my AI guides": each guide on or off, Only, Show all / Hide all; rows named as in the Focus menu, Latest import, and Show only these after an import.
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
    window.rows = () => [...document.querySelectorAll('#fltAi [data-ask]')].map(x => [...x.children].map(c => c.textContent).join(' '));
    window.ticks = () => [...document.querySelectorAll('#fltAi [data-ask][aria-pressed="true"]')].map(x => x.dataset.ask).join();
    render();
  });
  ok('no guides: no section', await pg.evaluate(() => { render(); return $('#fltAi').hidden && $('#fltAiH').hidden; }));
  await pg.evaluate(() => paste(G('castles', ['Harbor Fort', 'Mission Ridge', 'Stone Keep'])));
  await pg.evaluate(() => paste(G('plaques', ['Harbor Fort', 'Founders Tablet'], {off: .0001})));
  await pg.evaluate(() => paste(G('film', ['Bronson Steps'], {kind: 'tours', off: -.003})));
  let r = await pg.evaluate(() => rows());
  ok('a row per search, in the Focus menu\'s words, with counts', JSON.stringify(r) === JSON.stringify(['Film & TV locations 1', 'Plaques & markers 2', 'Castles, missions & forts 3', 'Walking tours 1']), r);
  ok('every row starts ticked; Latest import is under Show only', await pg.evaluate(() => ticks() === 'film,plaques,castles,tours' && !!document.querySelector('#fltOnly [data-only="last"]')), await pg.evaluate(() => ticks()));
  const now = () => pg.evaluate(() => cards().join()), ask = k => pg.click(`#fltAi [data-ask="${k}"]`), only = k => pg.click(`#fltAi [data-askonly="${k}"]`);
  await pg.click('.lg-filtbtn'); await ask('castles');
  ok('switching a guide off takes its places away, except one another guide found', await now() === 'Bronson Steps,Founders Tablet,Harbor Fort,Old Film Studio', await now());
  ok('the note and the dot say so', /2 places hidden: AI guides: Castles, missions & forts\b(?! only)/.test(await pg.innerText('.hidden-note')) && await pg.evaluate(() => !document.querySelector('.lg-filtbtn .lg-dot').hidden), await pg.innerText('.hidden-note'));
  ok('remembered', await pg.evaluate(() => localStorage['wander.hiddenAsk'] === '["history:castles"]'));
  await ask('plaques'); ok('both off: the shared place goes too', await now() === 'Bronson Steps,Old Film Studio', await now());
  await pg.locator('#fltAi').scrollIntoViewIfNeeded(); await pg.waitForTimeout(400); await pg.screenshot({path: OUT + '/guide-filter.png'});
  await ask('tours'); ok('a walking tours search about film goes with either of its rows', await now() === 'Old Film Studio', await now());
  await ask('tours'); await ask('plaques'); await ask('castles'); ok('ticked again: all back', (await pg.evaluate(() => cards())).length === 6);
  await ask('plaques'); await only('castles');
  ok('Only: just that guide, nothing from other sources', await now() === 'Harbor Fort,Mission Ridge,Stone Keep' && await pg.evaluate(() => ticks()) === 'castles', await now());
  ok('the note names it', /AI guides: Castles, missions & forts only/.test(await pg.innerText('.hidden-note')));
  await pg.locator('#fltAi').scrollIntoViewIfNeeded(); await pg.waitForTimeout(300); await pg.screenshot({path: OUT + '/guide-filter-only.png'});
  await ask('plaques'); ok('ticking another row adds it', await now() === 'Founders Tablet,Harbor Fort,Mission Ridge,Stone Keep', await now());
  await only('film'); await only('film'); ok('Only again: back to the ticks as they were', await pg.evaluate(() => ticks()) === 'film,castles,tours' && await now() === 'Bronson Steps,Harbor Fort,Mission Ridge,Old Film Studio,Stone Keep', await now());
  await pg.click('[data-all="ask"]:not([data-show])'); ok('Hide all leaves the other sources', await now() === 'Old Film Studio', await now());
  await pg.click('[data-all="ask"][data-show]'); ok('Show all', (await pg.evaluate(() => cards())).length === 6);
  // a place another source has too stays when its guide is off
  await pg.evaluate(() => { state.items.set('Q2', {key: 'Q2', qid: 'Q2', lat: 34.0021, lon: -118.002, src: '', facts: [], versions: {en: {title: 'Harbor Fort', extract: 'A fort.', url: ''}}, factsLoaded: true, chainChecked: CHAIN_V}); render(); });
  await pg.click('[data-all="ask"]:not([data-show])'); ok('a place Wikipedia has too stays', await now() === 'Harbor Fort,Old Film Studio', await now());
  await pg.click('#fltReset'); await pg.evaluate(() => { state.items.delete('Q2'); render(); }); ok('Show everything', (await pg.evaluate(() => cards())).length === 6);
  // a guide's walking tours follow, and a new import shows even if its row was off
  const t = await pg.evaluate(async () => { const g = JSON.parse(G('ghosts', ['Weeping Arch'], {kind: 'tours', off: .001}));
    g.tours = [{name: 'Old Town Ghost Walk', stops: [{name: 'Weeping Arch', lat: 34.003, lon: -118.002}, {name: 'Gate', lat: 34.004, lon: -118.002}]}];
    const T = () => document.querySelector('#listWrap').innerText.includes('Old Town Ghost Walk'); setAsk(new Set(['history:ghosts'])); await paste(JSON.stringify(g)); const a = T(), h = state.hiddenAsk.size;
    askTap('ghosts'); const b = T(); askTap('ghosts'); const id = loadGuides()[0]; await saveGuides([guideWithout(id, stampGuide(id).imports.at(-1).id)]); render(); return [a, h, b, cards().length]; });
  ok('a new import shows even if its row was off; switched off, its walking tour goes too', t.join() === 'true,0,false,6', t);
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
  // older guides (saved before imports had ids): labelled only where certain
  const old = await pg.evaluate(() => { const P = n => ({name: n, lat: 34, lon: -118 + n.length / 100}), R = (f, added, updated = 0) => ({kind: 'land', focus: f, added, updated});
    const t = g => guideTags(g).map(x => (x.last ? '*' : '') + x.asked.join('+'));
    return [t({count: 2, imports: [R('film', 1), R('war', 1)], places: [P('a'), P('bbb')], latest: {places: [P('bbb')]}}),
      t({count: 2, imports: [R('film', 2), R('war', 0, 1)], places: [P('a'), P('bbb')], latest: {places: [P('a')]}}),
      t({count: 1, places: [P('a')]}), t({count: 1, topic: 'springs', places: [P('a')]}),
      t({count: 2, imports: [R('film', 1)], places: [P('a'), P('bbb')], latest: {places: [P('bbb')]}}),   // one import from before they were listed
      t({count: 1, imports: [R('film', 0, 2)], places: [P('a'), P('bbb')], latest: {places: [P('a'), P('bbb')]}})]; });   // Start fresh
  ok('older guides: labelled only where certain', JSON.stringify(old) === JSON.stringify([['film', '*war'], ['*film+war', 'film'], ['*'], ['*springs'], ['', '*film'], ['*film', '*film']]), old);

  // Nature has its own topics
  await pg.evaluate(async () => { state.only = new Set(['ask:castles', 'ask:springs']); state.hiddenAsk = new Set(['history:film']); setMode('nature', {search: false}); render(); });
  ok('Nature: History\'s topics don\'t hide its places', (await pg.evaluate(() => [...onlyKeys(), askHid('film')])).join() === 'ask:springs,false');
  await b.close(); console.log((fails ? 'FAIL' : 'PASS') + ' errors', errs); process.exit(fails || errs.length ? 1 : 0);
})();
