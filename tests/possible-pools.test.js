// Possible pools (3.63.0, swimming holes step 2), simulated Overpass: waterfalls on a creek become the app's guesses, scored by
// all-year water, a river, a trail and public land; a dry creek, one by no stream and one by a known swimming hole are left out;
// shown after the known spots under "Possible pools", tagged Possible with a dashed pin; the Swimming holes prompt lists them to check,
// not among what it knows; a guide that checked one and found no swimming hides it.
const {chromium} = require('playwright');
const {OUT} = require('./paths');
const J = (r, body) => r.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)});
const HERE = [34.3300, -117.2300];
const SWIM = [{type: 'node', id: 1, lat: 34.3402, lon: -117.2101, tags: {leisure: 'swimming_area', name: "Devil's Hole"}},
  {type: 'way', id: 11, center: {lat: 34.34, lon: -117.21}, tags: {waterway: 'river', name: 'Deep Creek'}}];
const st = (name, x = {}) => ({type: 'way', id: Math.floor(Math.random() * 1e6), tags: {waterway: 'stream', name, ...x}});
const trail = {type: 'way', id: 900, tags: {highway: 'path'}}, forest = {type: 'area', id: 3600001, tags: {boundary: 'protected_area', name: 'San Bernardino National Forest'}};
const FALLS = [
  {type: 'node', id: 101, lat: 34.3500, lon: -117.2500, tags: {waterway: 'waterfall', name: 'Hidden Falls', height: '12'}}, st('Cold Creek'), trail, forest,
  {type: 'node', id: 102, lat: 34.3100, lon: -117.2600, tags: {waterway: 'waterfall'}}, st('Dry Creek', {intermittent: 'yes'}),
  {type: 'node', id: 103, lat: 34.3200, lon: -117.2700, tags: {waterway: 'waterfall', name: 'Cliff Drip'}},
  {type: 'node', id: 104, lat: 34.3000, lon: -117.2000, tags: {waterway: 'waterfall'}}, {type: 'way', id: 77, tags: {waterway: 'river', name: 'Mojave River'}},
  {type: 'node', id: 105, lat: 34.3405, lon: -117.2104, tags: {waterway: 'waterfall'}}, st('Deep Creek'), trail,
  {type: 'node', id: 106, lat: 34.3600, lon: -117.2200, tags: {waterway: 'waterfall'}}, st('Fern Creek'), trail];
(async () => {
  const srv = await require('./serve.js')(8784);
  const b = await chromium.launch(); const pg = await (await b.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block'})).newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/^https?:\/\//, r => { const u = new URL(r.request().url()), h = u.hostname;
    if(h === 'localhost' || /cdnjs|tile\.openstreetmap/.test(h)) return r.continue();
    if(h === 'nominatim.openstreetmap.org') return J(r, {name: 'Deep Creek', addresstype: 'hamlet', address: {hamlet: 'Deep Creek', county: 'San Bernardino County', state: 'California', country_code: 'us', 'ISO3166-2-lvl4': 'US-CA'}, extratags: {}});
    if(/overpass/.test(h)){ const q = decodeURIComponent(u.search); return J(r, {elements: /swimming_area/.test(q) ? SWIM : /waterway=waterfall\]\["access/.test(q) ? FALLS : []}); }
    if(h === 'query.wikidata.org') return J(r, {results: {bindings: []}});
    return r.abort(); });
  await pg.goto('http://localhost:8784/index.html'); await pg.evaluate(() => { localStorage.clear(); localStorage.setItem('wander.mode', JSON.stringify('nature')); localStorage.setItem('wander.userLang', JSON.stringify('en')); }); await pg.reload(); await pg.waitForTimeout(300);
  let fails = 0; const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; };
  await pg.evaluate(([la, lo]) => setManual(la, lo), HERE);
  await pg.waitForFunction(() => [...state.far.values()].some(x => x.possible), null, {timeout: 25000}).catch(() => {});
  await pg.waitForTimeout(1200);
  const all = await pg.evaluate(() => [...state.far.values()].filter(x => x.possible).map(x => ({key: x.key, name: x.name, score: x.score, facts: x.facts})));
  console.log(JSON.stringify(all));
  const by = n => all.find(x => x.name === n);
  ok('a named waterfall on an all-year creek with a trail, in the forest: the best guess', by('Pool below Hidden Falls') && by('Pool below Hidden Falls').score === 5 && all[0].name === 'Pool below Hidden Falls');
  ok('its facts: the fall, the creek, all-year water, trail, the land', by('Pool below Hidden Falls').facts.join() === 'Waterfall 12 m,Cold Creek,Water all year (by the map),Trail nearby,San Bernardino National Forest');
  ok('an unnamed one on a river: named for it', !!by('Possible pool on Mojave River'));
  ok('a dry creek and one by no stream are left out', !all.some(x => /Dry Creek|Cliff/.test(x.name + x.facts)));
  const shown = await pg.evaluate(() => { const w = document.querySelector('#listWrap'), arts = [...w.querySelectorAll('article.maybe')];
    return {names: arts.map(a => a.querySelector('h3, .nm, b') ? a.textContent : ''), n: arts.length, head: /Possible pools/.test(w.textContent), tag: arts.every(a => a.querySelector('.tag.maybe')),
      order: (() => { const t = w.textContent; return t.indexOf("Devil's Hole") < t.indexOf('Possible pools'); })(), pins: [...document.querySelectorAll('.fpin.maybe')].length}; });
  console.log(JSON.stringify({n: shown.n, pins: shown.pins}));
  ok('one by a known swimming hole steps aside', !shown.names.some(t => /Deep Creek/.test(t) && /Possible pool on Deep Creek/.test(t)) && shown.n === 3);
  ok('shown after the known spots under Possible pools, each tagged Possible', shown.head && shown.order && shown.tag);
  ok('dashed pins for them', shown.pins === 3);
  await pg.evaluate(() => { const e = document.querySelector('article.maybe'); e.scrollIntoView(); scrollBy(0, -120); }); await pg.waitForTimeout(300);
  await pg.screenshot({path: OUT + '/possible-pools.png'});
  await pg.evaluate(() => { openGuide(); const r = document.querySelector('input[name="gTopic"][value="swimming"]'); r.checked = true; r.dispatchEvent(new Event('change')); });
  await pg.waitForTimeout(300);
  const pr = await pg.$eval('#gPrompt', e => e.value);
  const known = pr.split('WHAT I ALREADY HAVE')[1].split('POSSIBLE POOLS')[0];
  ok('the Swimming holes prompt lists the guesses to check', /POSSIBLE POOLS/.test(pr) && /Pool below Hidden Falls \| 34\.35000, -117\.25000 \| Waterfall 12 m/.test(pr) && /"checked":\[/.test(pr));
  ok('not among what the app already knows', /Devil's Hole/.test(known) && !/Hidden Falls|Possible pool/.test(known));
  await pg.evaluate(g => { document.querySelector('#gImport').value = JSON.stringify(g); document.querySelector('#gImportBtn').click(); }, {wander: 1, mode: 'nature', topic: 'swimming', by: 'Claude',
    area: {name: 'Deep Creek', lat: HERE[0], lon: HERE[1], summary: 'Pools.', checked: [{name: 'Possible pool on Fern Creek', lat: 34.3601, lon: -117.2201, swim: false, why: 'A trickle over a road cut, no pool'}, {lat: 'x', lon: 1, swim: false}]},
    places: [{name: 'Hidden Falls pool', lat: 34.3502, lon: -117.2501, water: 'Cold Creek', summary: 'A cold plunge pool below Hidden Falls.', pool: 'Waist deep', sources: [{title: 'A blog', url: 'https://example.com/h'}]}]});
  await pg.waitForTimeout(1200);
  const after = await pg.evaluate(() => ({checked: (loadGuides().find(g => g.topic === 'swimming').area.checked || []), shown: [...document.querySelectorAll('#listWrap article.maybe')].map(a => a.textContent)}));
  ok('the guide\'s checks are kept (a bad one dropped)', after.checked.length === 1 && after.checked[0].swim === false && /trickle/.test(after.checked[0].why));
  ok('one it found no swimming at is hidden', !after.shown.some(t => /Fern Creek/.test(t)));
  ok('one it confirmed becomes a swimming hole with the guide\'s words, no longer a guess', !after.shown.some(t => /Hidden Falls/.test(t)) && await pg.evaluate(() => { const x = state.far.get('far:maybe:node/101'); const a = document.querySelector('article[data-key="far:maybe:node/101"]'); return x && !x.possible && x.ai && /Waist deep/.test(a ? a.textContent + JSON.stringify(x.ai) : '') && a && !a.classList.contains('maybe'); }));
  console.log(fails ? 'FAIL' : 'PASS', 'errors', JSON.stringify(errs));
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
