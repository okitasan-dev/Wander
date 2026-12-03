// An AI guide place's pin follows it when its address is looked up after the pin was drawn: a History guide place (numbered
// pin) and a hot-springs guide place (Excursions pin). The card's distance and the pin agree. Simulated Nominatim.
const {chromium} = require('playwright');
const J = (r, body) => r.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)});
const HERE = [34.1425, -118.2551]; let AT_ADDRESS = {lat: '34.1470', lon: '-118.2551'};   // where the address lookup puts the next place
(async () => {
  const srv = await require('./serve.js')(8777);
  const b = await chromium.launch(); const pg = await (await b.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block'})).newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/^https?:\/\//, r => { const u = new URL(r.request().url()), h = u.hostname;
    if(h === 'localhost' || /cdnjs|tile\.openstreetmap/.test(h)) return r.continue();
    if(h === 'nominatim.openstreetmap.org') return u.pathname.includes('search') ? J(r, [AT_ADDRESS]) : J(r, {name: 'Glendale', addresstype: 'city', address: {city: 'Glendale', country_code: 'us'}, extratags: {}});
    if(h === 'query.wikidata.org') return J(r, {results: {bindings: []}});
    return r.abort(); });
  await pg.goto('http://localhost:8777/index.html'); await pg.evaluate(() => localStorage.clear()); await pg.reload(); await pg.waitForTimeout(300);
  let fails = 0; const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; };
  const importGuide = g => pg.evaluate(g => { openGuide(); document.querySelector('#gImport').value = JSON.stringify(g); document.querySelector('#gImportBtn').click(); }, g);

  // History: the guide's pin starts 50 m north; its address is 550 m north
  await pg.evaluate(([la, lo]) => setManual(la, lo), HERE); await pg.waitForTimeout(2500);
  await importGuide({wander: 1, area: {name: 'Glendale', lat: HERE[0], lon: HERE[1], summary: 'A test area.'},
    places: [{id: null, name: 'Test Marker', lat: 34.1430, lon: HERE[1], address: '100 N Brand Blvd, Glendale', summary: 'A test place.', confidence: 'medium', located: 'approximate'}]});
  await pg.waitForFunction(() => (loadGuides()[0] || {places: [{}]}).places[0].geocoded, null, {timeout: 15000}).catch(() => {});
  await pg.waitForTimeout(800);
  const h = await pg.evaluate(() => { const it = [...state.items.values()].find(i => i.src === 'AI guide'), p = it && M.pins.get(it.key);
    return {item: it && it.lat, pin: p && p.getLatLng().lat, card: document.querySelector(`article[data-key="${CSS.escape(it.key)}"] .meta`).textContent}; });
  console.log('history:', JSON.stringify(h));
  ok('the place moved to its address', h.item === 34.147);
  ok('its numbered pin moved with it', h.pin === 34.147);
  ok('the card shows the distance to the address (about 0.3 mi)', /^0\.3 mi/.test(h.card));

  // Nature: a hot-springs guide place, 2 km off, whose address is 4 km off
  await pg.evaluate(() => { document.querySelector('#guide').open = false; setMode('nature'); }); await pg.waitForTimeout(2500);
  AT_ADDRESS = {lat: '34.1785', lon: String(HERE[1])};
  await importGuide({wander: 1, mode: 'nature', topic: 'springs', area: {name: 'Hills', lat: HERE[0], lon: HERE[1], summary: 'Springs.'},
    places: [{id: null, name: 'Test Hot Spring', lat: 34.1605, lon: HERE[1], address: 'Canyon Road trailhead', developed: false, confidence: 'low', located: 'a blog map'}]});
  await pg.waitForFunction(() => loadGuides().some(g => g.topic === 'springs' && g.places[0].geocoded), null, {timeout: 15000}).catch(() => {});
  await pg.waitForTimeout(800);
  const f = await pg.evaluate(() => { const it = [...state.far.values()].find(x => x.src === 'AI guide'), p = it && M.far && M.far.get(it.key);
    return {item: it && it.lat, pin: p && p.getLatLng().lat}; });
  console.log('springs:', JSON.stringify(f));
  ok('the hot-springs place moved to its address', f.item === 34.1785);
  ok('its Excursions pin moved with it', f.pin === 34.1785);
  console.log(fails ? 'FAIL' : 'PASS', 'errors', errs);
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
