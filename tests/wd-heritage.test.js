// History mode's Wikidata heritage listings: museum pieces are left out in the query (a thing in a collection stays only at its
// own temple, shrine or owner, never when the owner is a museum; museum buildings and their gates stay), its row
// limit sits well above the places wanted, and in a dense centre the nearest 120 listings become cards; archaeological and
// Indigenous sites are never capped. Simulated Wikidata (the live check is in the notes: Gion, Ueno, Nara).
const {chromium} = require('playwright');
const J = (r, body) => r.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)});
const LAT = 35.0037, LON = 135.7788;
const row = (q, label, dLat, type, her) => ({item: {value: 'http://www.wikidata.org/entity/' + q}, itemLabel: {value: label, 'xml:lang': 'en'}, coord: {value: `Point(${LON} ${LAT + dLat})`},
  ...(type ? {typeLabel: {value: type}} : {}), ...(her ? {herLabel: {value: her}} : {})});
(async () => {
  const srv = await require('./serve.js')(8965);
  const b = await chromium.launch(); const pg = await (await b.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block'})).newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); const queries = [];
  await pg.route(/^https?:\/\//, r => { const u = new URL(r.request().url()), h = u.hostname;
    if(h === 'localhost' || /cdnjs/.test(h)) return r.continue();
    if(h === 'nominatim.openstreetmap.org') return J(r, {name: 'Gion', addresstype: 'quarter', address: {quarter: 'Gion', city: 'Kyoto', country_code: 'jp'}, extratags: {}});
    if(h === 'query.wikidata.org'){ const q = u.searchParams.get('query') || ''; queries.push(q);
      if(/wdt:P1435 \[\]\./.test(q) && /SELECT DISTINCT \?item \?dist/.test(q)) return J(r, {results: {bindings: [...Array(200).keys()].map(i => 'Q' + (9000 + i)).map((id, i) => ({item: {value: 'http://www.wikidata.org/entity/' + id}, dist: {value: String(i / 10)}}))}});   // step 1: the nearest listed items
      if(/wdt:P1435 \?her\./.test(q)){   // 200 listed places, each in two rows (two designations), spread out from 10 m to 2 km
        const rows = []; for(let i = 0; i < 200; i++){ if(!q.includes('wd:Q' + (9000 + i) + ' ')) continue; const d = (10 + i * 10) / 111320; rows.push(row('Q' + (9000 + i), 'Listed temple ' + i, d, 'Buddhist temple', 'Important Cultural Property'), row('Q' + (9000 + i), 'Listed temple ' + i, d, 'Buddhist temple', 'National Treasure')); }
        return J(r, {results: {bindings: rows}}); }
      if(/Q839954/.test(q)) return J(r, {results: {bindings: [row('Q8001', 'Far shell mound', 2900 / 111320, 'Archaeological site')]}});
      return J(r, {results: {bindings: []}}); }
    return r.abort(); });
  await pg.goto('http://localhost:8965/index.html');
  await pg.evaluate(() => { localStorage.clear(); localStorage.setItem('wander.radius', '4828'); localStorage.setItem('wander.useOsm', 'false'); }); await pg.reload(); await pg.waitForTimeout(300);
  await pg.evaluate(([la, lo]) => setManual(la, lo), [LAT, LON]);
  await pg.waitForFunction(() => !state.loading && state.loads > 0, null, {timeout: 60000}); await pg.waitForTimeout(1500);
  const r = await pg.evaluate(() => { const L = [...state.items.values()].filter(i => /^Q9\d{3}$/.test(i.key)).map(i => +i.key.slice(1) - 9000).sort((a, b) => a - b);
    return {listed: L.length, max: Math.max(...L), arch: state.items.has('Q8001'), facts: (state.items.get('Q9000') || {}).facts}; });
  let fails = 0; const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; };
  const her = queries.find(q => /wdt:P1435 \?her\./.test(q)) || '';
  console.log(JSON.stringify(r));
  ok('the heritage query keeps a collection item only at its owner, within 500 m', /wdt:P195 \?col\. OPTIONAL \{ \?col wdt:P625 \?colAt\. \}/.test(her) && /geof:distance\(\?coord, \?colAt\) < 0\.5/.test(her));
  ok('…and never when the owner is a museum', /\?item wdt:P195\/wdt:P31\/wdt:P279\* wd:Q33506/.test(her));
  ok('being located in a museum (P276) is no reason to leave a listing out (its gate, its garden)', !/P276/.test(her));
  const first = queries.find(q => /SELECT DISTINCT \?item \?dist/.test(q)) || '';
  ok('two steps: the nearest 300 by distance alone, then their details by ID, 100 at a time, with no location search', /ORDER BY \?dist LIMIT 300\s*$/.test(first.trim()) && !/P195|SERVICE wikibase:label/.test(first)
    && /VALUES \?item \{ wd:Q/.test(her) && !/wikibase:around/.test(her) && queries.filter(q => /wdt:P1435 \?her\./.test(q) && /P649/.test(q)).length === 2);
  ok('the nearest 120 listings become cards, the rest are left out', r.listed === 120 && r.max === 119);
  ok('an archaeological site is added whatever the cap', r.arch);
  ok('both designations of one place are kept as facts', r.facts && r.facts.includes('Important Cultural Property') && r.facts.includes('National Treasure'));
  console.log(fails ? 'FAIL' : 'PASS', 'errors', errs);
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
