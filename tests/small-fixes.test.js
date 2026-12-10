// Small fixes from the 3.26 audit: the words beside Settings checkboxes toggle them; every source is credited in the footer;
// NOAA spring names spelled out; native-plant lists ask for species only; a "Send to Wander" link for a Nature guide opens Nature
// mode; the place page asks for its facts without waiting for the event check. Simulated services.
const {chromium} = require('playwright');
const J = (r, body) => r.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)});
(async () => {
  const srv = await require('./serve.js')(8783);
  const b = await chromium.launch(); const ctx = await b.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block'}); const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); const inat = [];
  await pg.route(/^https?:\/\//, r => { const u = new URL(r.request().url()), h = u.hostname;
    if(h === 'localhost' || /cdnjs/.test(h)) return r.continue();
    if(h === 'api.inaturalist.org'){ inat.push(u.pathname + u.search); return J(r, {total_results: 0, results: []}); }
    if(h === 'nominatim.openstreetmap.org') return J(r, {name: 'Glendale', addresstype: 'city', address: {city: 'Glendale', country_code: 'us'}, extratags: {}});
    if(h === 'query.wikidata.org') return J(r, {results: {bindings: []}});
    return r.abort(); });
  await pg.goto('http://localhost:8783/index.html'); await pg.evaluate(() => localStorage.clear()); await pg.reload(); await pg.waitForTimeout(300);
  let fails = 0; const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; };

  // 10: tap the words, not the box
  await pg.evaluate(() => { $('#settings').open = true; $('#setMain').open = true; }); await pg.waitForTimeout(300);
  const before = await pg.$eval('#srcOsm', e => e.checked);
  await pg.click('#srcOsmLbl'); await pg.waitForTimeout(200);
  const after = await pg.evaluate(() => ({box: $('#srcOsm').checked, saved: JSON.parse(localStorage.getItem('wander.useOsm'))}));
  ok('tapping "Street plaques and landmarks" toggles its box (and is saved)', after.box === !before && after.saved === after.box);
  await pg.click('text=Remember places I\'ve been', {trial: true}).catch(() => {});
  ok('"Remember places I\'ve been" is a label too', await pg.$eval('#libVisits', e => e.closest('label') !== null));
  await pg.evaluate(() => { $('#settings').open = false; });

  // 12: footer credits
  const foot = await pg.$eval('footer', e => e.textContent);
  for(const w of ['ISRIC SoilGrids', 'climate from Open-Meteo', 'USGS', 'British Geological Survey', 'Geological Survey of Japan', 'Geoscience Australia', 'BRGM', 'Photon', 'MyMemory', 'Nominatim', 'National Register of Historic Places', 'Library of Congress'])
    ok('footer credits ' + w, foot.includes(w));

  // 13: NOAA names
  const names = await pg.evaluate(() => [noaaName('Wrenden Hot Sprs, Elsinore Hot Sprs', 'Elsinore'), noaaName('Warm Mineral Springs (big Salt Spr)', 'X'), noaaName('Spring', 'STRAWBERRY'), noaaName('Warm Springs', 'Warm Springs')]);
  console.log(names);
  ok('abbreviations spelled out', names[0] === 'Wrenden Hot Springs, Elsinore Hot Springs' && names[1] === 'Warm Mineral Springs (Big Salt Spring)');
  ok('a bare "Spring" is named after its map', names[2] === 'Spring near Strawberry');
  ok('…unless the map has the same name', names[3] === 'Warm Springs');

  // 4: native and introduced plants, species only
  await pg.evaluate(() => plantsFor(34.14, -118.25, 800, {id: 8317, display_name: 'Glendale'}).catch(() => {}));
  const plantQs = inat.filter(q => /native=true|introduced=true/.test(q));
  ok('native and introduced plant lists ask for species only', plantQs.length === 2 && plantQs.every(q => /hrank=species/.test(q)));

  // 15: a Nature guide arriving by link opens Nature mode
  const g = {wander: 1, mode: 'nature', area: {name: 'Verdugo Hills', lat: 34.2, lon: -118.24, summary: 'Granite hills.'}, places: [{name: 'Outcrop', lat: 34.201, lon: -118.241, summary: 'Rock.'}]};
  const code = Buffer.from(JSON.stringify(g)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  await pg.goto('about:blank'); await pg.goto('http://localhost:8783/index.html#import=' + code); await pg.waitForTimeout(1500);
  const m = await pg.evaluate(() => ({mode: state.mode, root: document.documentElement.classList.contains('nature'), status: $('#status').textContent, guides: loadGuides().length}));
  console.log(JSON.stringify(m));
  ok('a Nature guide link switches to Nature mode and adds the guide', m.mode === 'nature' && m.root && m.guides === 1);

  // 14: the place page asks for its facts while the event check is still out
  const pp = await ctx.newPage(); const seen = []; let eventAnswered = 0;
  await pp.route(/^https?:\/\//, async r => { const u = new URL(r.request().url()), h = u.hostname;
    if(h === 'localhost' || /cdnjs/.test(h)) return r.continue();
    if(h === 'query.wikidata.org'){ const q = u.searchParams.get('query') || '';
      if(/wdt:P31\/wdt:P279\* \?c/.test(q)){ await new Promise(res => setTimeout(res, 2500)); eventAnswered = Date.now(); return J(r, {results: {bindings: []}}); }
      seen.push({kind: /\?kind \?pid \?val/.test(q) ? 'facts' : 'other', t: Date.now()});
      if(/BIND\("label" AS \?k\)/.test(q)) return J(r, {results: {bindings: [{k: {value: 'label'}, v: {value: 'Alex Theatre', 'xml:lang': 'en'}}]}});
      return J(r, {results: {bindings: []}}); }
    return r.abort(); });
  await pp.goto('http://localhost:8783/place.html?id=Q4720235&lang=en&t=Alex%20Theatre'); await pp.waitForTimeout(4000);
  const facts = seen.find(x => x.kind === 'facts');
  ok('the place page asks for facts before the event check answers', facts && eventAnswered && facts.t < eventAnswered);
  console.log(fails ? 'FAIL' : 'PASS', 'errors', errs);
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
