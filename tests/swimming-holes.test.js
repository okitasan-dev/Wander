// Swimming holes (3.57.0), simulated OpenStreetMap (Overpass), USGS gauges and an AI guide, near Deep Creek above Hesperia:
// OpenStreetMap's swimming spots on a creek become cards and pins (named for their creek when unnamed, a waterfall noted), one in a
// lake and one by no stream are left out; today's flow from the gauge on the same creek, against the usual for today, with the
// water temperature and a High water tag; a gauge on another fork isn't used; the Types menu entry hides and shows them; the
// AI guide's Swimming holes prompt asks for running water only, the fields and the trail notes; its guide adds a pool with its
// stretch, flows and pool; the card's Ask prompt is about swimming.
const {chromium} = require('playwright');
const {OUT} = require('./paths');
const J = (r, body) => r.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)});
const HERE = [34.3300, -117.2300];
const SWIM_OSM = [
  {type: 'node', id: 1, lat: 34.3402, lon: -117.2101, tags: {leisure: 'swimming_area', name: "Devil's Hole"}},
  {type: 'way', id: 11, center: {lat: 34.3400, lon: -117.2100}, tags: {waterway: 'river', name: 'Deep Creek'}},
  {type: 'node', id: 12, lat: 34.3405, lon: -117.2104, tags: {waterway: 'waterfall'}},
  {type: 'way', id: 2, center: {lat: 34.2500, lon: -117.2900}, tags: {leisure: 'bathing_place', name: 'Lake Gregory Swim Beach', natural: 'water', water: 'lake'}},
  {type: 'way', id: 21, center: {lat: 34.2501, lon: -117.2901}, tags: {waterway: 'stream', name: 'Houston Creek'}},
  {type: 'node', id: 3, lat: 34.3000, lon: -117.3000, tags: {leisure: 'swimming_area', name: 'Somebody\'s Pool'}},
  {type: 'node', id: 4, lat: 34.3600, lon: -117.1500, tags: {leisure: 'swimming_area'}},
  {type: 'way', id: 41, center: {lat: 34.3601, lon: -117.1501}, tags: {waterway: 'stream', name: 'Holcomb Creek'}}];
const now = new Date(), iso = new Date(Date.now() - 20 * 60000).toISOString();
const ts = (site, name, lat, lon, code, v) => ({sourceInfo: {siteName: name, siteCode: [{value: site}], geoLocation: {geogLocation: {latitude: lat, longitude: lon}}}, variable: {variableCode: [{value: code}]}, values: [{value: [{value: String(v), dateTime: iso}]}]});
const IV = {value: {timeSeries: [ts('10260500', 'DEEP C NR HESPERIA CA', 34.343, -117.226, '00060', 46.7), ts('10260500', 'DEEP C NR HESPERIA CA', 34.343, -117.226, '00010', 5.0),
  ts('10260950', 'WF MOJAVE R AB MOJAVE R FORKS RES NR HESPERIA CA', 34.339, -117.258, '00060', 128), ts('10261000', 'HOLCOMB C NR BIG BEAR CA', 34.40, -117.10, '00060', 3.2)]}};
const STAT = `# test\nagency_cd\tsite_no\tparameter_cd\tts_id\tloc_web_ds\tmonth_nu\tday_nu\tbegin_yr\tend_yr\tcount_nu\tp50_va\n5s\t15s\t5s\t10n\t15s\t3n\t3n\t6n\t6n\t8n\t12s\n`
  + `USGS\t10260500\t00060\t7271\t\t${now.getMonth() + 1}\t${now.getDate()}\t1905\t2026\t115\t9.1\nUSGS\t10260500\t00060\t7271\t\t1\t1\t1905\t2026\t115\t12\n`;
(async () => {
  const srv = await require('./serve.js')(8781);
  const b = await chromium.launch(); const pg = await (await b.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block'})).newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  let ivAsks = 0, statAsks = [];
  await pg.route(/^https?:\/\//, r => { const u = new URL(r.request().url()), h = u.hostname;
    if(h === 'localhost' || /cdnjs|tile\.openstreetmap/.test(h)) return r.continue();
    if(h === 'nominatim.openstreetmap.org') return J(r, {name: 'Deep Creek', addresstype: 'hamlet', address: {hamlet: 'Deep Creek', county: 'San Bernardino County', state: 'California', country_code: 'us', 'ISO3166-2-lvl4': 'US-CA'}, extratags: {}});
    if(/overpass/.test(h)){ const q = decodeURIComponent(u.search); return J(r, {elements: /swimming_area/.test(q) ? SWIM_OSM : []}); }
    if(h === 'waterservices.usgs.gov' && u.pathname.includes('/iv')){ ivAsks++; return J(r, IV); }
    if(h === 'waterservices.usgs.gov' && u.pathname.includes('/stat')){ statAsks.push(u.searchParams.get('sites')); return r.fulfill({status: 200, contentType: 'text/plain', headers: {'access-control-allow-origin': '*'}, body: STAT}); }
    if(h === 'query.wikidata.org') return J(r, {results: {bindings: []}});
    return r.abort(); });
  await pg.goto('http://localhost:8781/index.html'); await pg.evaluate(() => { localStorage.clear(); localStorage.setItem('wander.mode', JSON.stringify('nature')); localStorage.setItem('wander.userLang', JSON.stringify('en')); }); await pg.reload(); await pg.waitForTimeout(300);
  let fails = 0; const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; };
  await pg.evaluate(([la, lo]) => setManual(la, lo), HERE);
  await pg.waitForFunction(() => [...state.far.values()].some(x => x.topic === 'swim'), null, {timeout: 25000}).catch(() => {});
  await pg.waitForTimeout(1500);
  const swim = await pg.evaluate(() => [...state.far.values()].filter(x => x.topic === 'swim').map(x => ({name: x.name, facts: x.facts})));
  console.log('swimming spots:', JSON.stringify(swim));
  ok('OpenStreetMap\'s creek spots become swimming holes', swim.some(x => x.name === "Devil's Hole") && swim.some(x => x.name === 'Swimming spot on Holcomb Creek'));
  ok('the creek and a waterfall nearby are noted', swim.find(x => x.name === "Devil's Hole").facts.join() === 'Deep Creek,Waterfall nearby');
  ok('one in a lake and one by no stream are left out', swim.length === 2);
  const card = await pg.evaluate(() => { const it = [...state.far.values()].find(x => x.name === "Devil's Hole"), a = document.querySelector(`article[data-key="${CSS.escape(it.key)}"]`);
    return a ? {text: a.textContent, flow: (a.querySelector('.swflow') || {}).textContent || '', high: !!a.querySelector('.tag.high'), icon: !!a.querySelector('.fi.swim'), pin: !!(M.far && M.far.get(it.key))} : null; });
  console.log('card flow:', card && card.flow);
  ok('a card with the swimmer icon and a pin', card && card.icon && card.pin);
  ok('today\'s flow from the gauge on the same creek, against the usual, and the water temperature', card && /Flow today 47 cfs · much higher than usual for .* \(usually 9\.1 cfs\): take care · water 41°F · USGS gauge: Deep Creek near Hesperia/.test(card.flow));
  ok('a High water tag', card && card.high);
  ok('the gauges asked once, the medians only for the gauges in use', ivAsks === 1 && statAsks.length >= 1 && statAsks.every(s => !/10260950/.test(s)) && statAsks.some(s => /10260500/.test(s)));
  const holcomb = await pg.evaluate(() => { const it = [...state.far.values()].find(x => /Holcomb/.test(x.name)); return (document.querySelector(`article[data-key="${CSS.escape(it.key)}"] .swflow`) || {}).textContent || ''; });
  ok('a gauge on that creek too, with no usual flow known: just today\'s', /^Flow today 3\.2 cfs · USGS gauge: Holcomb Creek near Big Bear/.test(holcomb));
  ok('a gauge on another fork of the river is never used', await pg.evaluate(() => !gaugeFor({lat: 34.339, lon: -117.258, name: 'Mojave River swimming hole', topic: 'swim'})));
  ok('the section heading and the advice', await pg.evaluate(() => /Swimming holes/.test(document.querySelector('#listWrap').textContent) && /Check the flow before you go/.test(document.querySelector('#listWrap').textContent)));
  await pg.evaluate(() => { const h = [...document.querySelectorAll('.farhead b')].find(b => /Swimming/.test(b.textContent)); h.scrollIntoView(); scrollBy(0, -10); }); await pg.waitForTimeout(300);
  await pg.screenshot({path: OUT + '/swimming-holes.png', fullPage: false});

  // the Types menu
  await pg.evaluate(() => { const b = document.querySelector('#filter [data-src="swim"]'); b.click(); });
  await pg.waitForTimeout(300);
  ok('Types → Swimming holes hides them (list and pins) and says so', await pg.evaluate(() => !document.querySelector('.fi.swim') && ![...(M.far || new Map()).keys()].some(k => /osm:node\/1$/.test(k)) && /Swimming holes/.test((document.querySelector('.hidden-note') || {}).textContent || '')));
  await pg.evaluate(() => document.querySelector('#filter [data-src="swim"]').click()); await pg.waitForTimeout(300);
  ok('and shows them again', await pg.evaluate(() => !!document.querySelector('.fi.swim')));

  // the AI guide
  await pg.evaluate(() => { openGuide(); const r = document.querySelector('input[name="gTopic"][value="swimming"]'); r.checked = true; r.dispatchEvent(new Event('change')); });
  await pg.waitForTimeout(300);
  const pr = await pg.$eval('#gPrompt', e => e.value);
  ok('the AI guide offers Swimming holes, with its own area choices', await pg.evaluate(() => !$('#gFarRow').hidden && $('#gAreaRow').hidden));
  ok('its prompt asks for running water only, not lakes or whole rivers', /Only swimming spots in running water/.test(pr) && /Not lakes, reservoirs, big ponds/.test(pr) && /don't give the whole river/.test(pr));
  ok('it asks for the creek, the pool, the stretch, flows, trail miles and safety', /"topic":"swimming"/.test(pr) && /"water":"…"/.test(pr) && /"to":\{/.test(pr) && /"flow":"…"/.test(pr) && /"pool":"…"/.test(pr) && /PCT mile/.test(pr) && /flash floods/.test(pr) && /swimmingholes\.org/.test(pr));
  ok('it lists what the app knows, with their creeks', /Devil's Hole \| 34\.34020, -117\.21010 \| on Deep Creek/.test(pr));
  await pg.evaluate(g => { document.querySelector('#gImport').value = JSON.stringify(g); document.querySelector('#gImportBtn').click(); }, {wander: 1, mode: 'nature', topic: 'swimming', by: 'Claude',
    area: {name: 'Deep Creek', lat: HERE[0], lon: HERE[1], summary: 'Granite pools along Deep Creek.'},
    places: [{id: null, name: 'Aztec Falls', kind: 'Plunge pool', water: 'Deep Creek', lat: 34.3350, lon: -117.1950, to: {lat: 34.3370, lon: -117.1900, note: 'the bend below the falls'},
      pool: 'Deep green plunge pool, about 15 ft deep, cliff jumps', access: 'PCT mile 302 from the Bowen Ranch trailhead', season: 'May–September', flow: 'Best under 30 cfs at the Deep Creek gauge; dangerous above 100',
      safety: 'Drownings here at high water', summary: 'A plunge pool below a small falls on Deep Creek.', confidence: 'medium', located: 'a trail guide', sources: [{title: 'A guide', url: 'https://example.com/aztec'}]},
      {id: null, name: 'Silverwood Lake swim area', lat: 34.29, lon: -117.32, summary: 'A lake beach.'}]});
  await pg.waitForTimeout(1200);
  await pg.evaluate(() => { document.querySelector('#guide').open = false; });
  const ai = await pg.evaluate(() => { const it = [...state.far.values()].find(x => x.name === 'Aztec Falls'); if(!it) return null; state.expanded.add(it.key); render();
    const a = document.querySelector(`article[data-key="${CSS.escape(it.key)}"]`); return {topic: it.topic, text: a.textContent, flow: (a.querySelector('.swflow') || {}).textContent || '', ask: askPrompt(it, 'gpt'), claude: askPrompt(it, 'claude')}; });
  ok('the guide\'s pool is a swimming hole', ai && ai.topic === 'swim');
  ok('a lake beach the AI slipped in is left out', await pg.evaluate(() => ![...state.far.values()].some(x => /Silverwood/.test(x.name))));
  ok('its card shows the pool, getting there, flows and the stretch', ai && /The pool.*15 ft deep/.test(ai.text) && /PCT mile 302/.test(ai.text) && /Best under 30 cfs/.test(ai.text) && /A stretch.*the bend below the falls/.test(ai.text));
  ok('and the Deep Creek gauge, matched by the creek the guide gives', ai && /USGS gauge: Deep Creek near Hesperia/.test(ai.flow));
  ok('its Ask prompts are about swimming, as a trip-planning page for ChatGPT', ai && /Tell me about swimming here \(on Deep Creek\)/.test(ai.ask) && /trip-planning page/.test(ai.ask) && /swimmers' and hikers'/.test(ai.claude));
  ok('the guide list names it Swimming holes', await pg.evaluate(() => { updateGuideSheet(); return /Swimming holes · 2 places/.test($('#gList').textContent); }));
  ok('Seen works on a swimming hole', await pg.evaluate(() => { const it = [...state.far.values()].find(x => x.name === "Devil's Hole"); document.querySelector(`article[data-key="${CSS.escape(it.key)}"] [data-seen]`).click();
    return (JSON.parse(localStorage.getItem('wander.seen') || '[]')[0] || {}).k === 'swim'; }));
  console.log(fails ? 'FAIL' : 'PASS', 'errors', JSON.stringify(errs));
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
