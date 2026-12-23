// History mode: heritage listings and register entries show as soon as they answer, without waiting for a slow OpenStreetMap
// (here 12 s); OpenStreetMap's plaque joins when it answers, and a plaque that is the same place as a listing (same Wikidata ID)
// merges into it rather than doubling. Simulated Wikidata, Nominatim and Overpass.
const {chromium} = require('playwright');
const J = (r, body) => r.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)});
const LAT = 34.1425, LON = -118.2551;
const wdRow = (q, label, dLat) => ({item: {value: 'http://www.wikidata.org/entity/' + q}, itemLabel: {value: label, 'xml:lang': 'en'}, coord: {value: `Point(${LON} ${LAT + dLat})`}, typeLabel: {value: 'Building'}, herLabel: {value: 'National Register of Historic Places listed place'}});
(async () => {
  const srv = await require('./serve.js')(8956);
  const b = await chromium.launch(); const pg = await (await b.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block'})).newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); let osmAnswered = 0, earlyFacts = false;
  await pg.route(/^https?:\/\//, async r => { const u = new URL(r.request().url()), h = u.hostname;
    if(h === 'localhost' || /cdnjs/.test(h)) return r.continue();
    if(h === 'nominatim.openstreetmap.org') return J(r, {name: 'Glendale', addresstype: 'city', address: {city: 'Glendale', country_code: 'us'}, extratags: {}});
    if(h === 'query.wikidata.org'){ const q = u.searchParams.get('query') || '';
      if(!osmAnswered && q.includes('wd:Q5001') && q.includes('?archLabel')) earlyFacts = true;
      if(/wdt:P1435 \[\]\./.test(q) && /SELECT DISTINCT \?item \?dist/.test(q)) return J(r, {results: {bindings: ['Q5001', 'Q5002'].map((id, i) => ({item: {value: 'http://www.wikidata.org/entity/' + id}, dist: {value: String(i / 10)}}))}});   // step 1: the nearest listed items
      if(/wdt:P1435 \?her\./.test(q)) return J(r, {results: {bindings: [wdRow('Q5001', 'Alex Theatre', .002), wdRow('Q5002', 'Glendale Main Post Office', .004)]}});
      return J(r, {results: {bindings: []}}); }
    if(/overpass/.test(h)){ await new Promise(res => setTimeout(res, 12000)); osmAnswered = Date.now();
      return J(r, {elements: [{type: 'node', id: 1, lat: LAT + .001, lon: LON, tags: {historic: 'memorial', memorial: 'plaque', name: 'Brand Boulevard plaque'}},
        {type: 'node', id: 2, lat: LAT + .002, lon: LON, tags: {historic: 'building', name: 'Alex Theatre', wikidata: 'Q5001', start_date: '1925'}}]}); }
    if(/wikipedia|wikivoyage|commons/.test(h)) return J(r, {query: {pages: [], geosearch: []}});
    return r.abort(); });
  await pg.goto('http://localhost:8956/index.html'); await pg.evaluate(() => localStorage.clear()); await pg.reload(); await pg.waitForTimeout(300);
  const t0 = Date.now();
  await pg.evaluate(([la, lo]) => setManual(la, lo), [LAT, LON]);
  await pg.waitForFunction(() => document.querySelector('#listWrap article[data-key="Q5001"]'), null, {timeout: 30000}).catch(() => {});
  const listedAt = Date.now() - t0;
  const early = await pg.evaluate(() => ({cards: [...document.querySelectorAll('#listWrap article[data-key] h3')].map(h => h.textContent.trim()), loading: state.loading}));
  await pg.waitForFunction(() => !state.loading, null, {timeout: 60000}).catch(() => {});
  const late = await pg.evaluate(() => ({cards: [...document.querySelectorAll('#listWrap article[data-key] h3')].map(h => h.textContent.trim()), alex: (state.items.get('Q5001') || {}).facts}));
  let fails = 0; const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; };
  console.log('listed after', listedAt, 'ms', JSON.stringify(early), JSON.stringify(late));
  ok('heritage cards show before OpenStreetMap answers (under 8 s, Overpass takes 12 s)', listedAt < 8000 && early.cards.some(c => /Alex Theatre/.test(c)) && early.loading);
  ok('facts start before the slow Overpass response', earlyFacts);
  ok('the plaque joins once OpenStreetMap answers', late.cards.some(c => /Brand Boulevard plaque/.test(c)));
  ok('the Alex Theatre from OpenStreetMap merges into the listing (one card)', late.cards.filter(c => /Alex Theatre/.test(c)).length === 1);
  console.log(fails ? 'FAIL' : 'PASS', 'errors', errs);
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
