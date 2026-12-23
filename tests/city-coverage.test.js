// A big city (simulated Wikidata and Wikipedia): the best-known places beyond Wikipedia's nearest 40 are added, a quiet town asks
// nothing extra; an AI guide card keeps the details it loads through redraws; a far better GPS fix after a rough one searches again at once.
const {chromium} = require('playwright');
const J = (r, body) => r.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)});
const LAT = 41.8896, LON = 12.4696, E = id => ({value: 'http://www.wikidata.org/entity/' + id});
(async () => {
  const srv = await require('./serve.js')(8982), root = 'http://localhost:8982/';
  const b = await chromium.launch(), errs = [];
  const queries = []; let dense = true, titlesAsked = [], failNotable = false;
  const page = (id, title, lat) => ({title, extract: title + ' is a place.', fullurl: 'https://en.wikipedia.org/wiki/' + encodeURIComponent(title), coordinates: [{lat, lon: LON}], pageprops: {wikibase_item: id}});
  const open = async opts => {
    const pg = await (await b.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block', ...opts})).newPage();
    pg.on('pageerror', e => errs.push(e.message));
    await pg.route(/^https?:\/\//, r => { const u = new URL(r.request().url()), h = u.hostname, p = u.searchParams;
      if(h === 'localhost' || /cdnjs/.test(h)) return r.continue();
      if(h === 'nominatim.openstreetmap.org') return J(r, {name: 'Trastevere', addresstype: 'suburb', address: {suburb: 'Trastevere', city: 'Rome', country_code: 'us'}, extratags: {}});
      if(h === 'en.wikipedia.org' && p.get('generator') === 'geosearch'){ const n = dense ? +p.get('ggslimit') : 5;
        return J(r, {batchcomplete: true, query: {pages: Array.from({length: n}, (_, i) => page('Q' + (6000 + i), 'Near place ' + i, LAT + (i + 1) * 1e-4))}}); }
      if(h === 'en.wikipedia.org' && p.get('titles')){ titlesAsked = p.get('titles').split('|');
        return J(r, {query: {pages: [page('Q10285', 'Colosseum', LAT + .018), page('Q99', 'Far beyond', LAT + .5)].filter(x => titlesAsked.includes(x.title))}}); }
      if(h === 'query.wikidata.org'){ const q = p.get('query'); queries.push(q);
        if(/ORDER BY DESC\(\?links\) LIMIT 250/.test(q)) return failNotable ? r.abort() : J(r, {results: {bindings: ['Q220', 'Q10285', 'Q6001', 'Q99'].map((id, i) => ({item: E(id), links: {value: String(90 - i)}}))}});
        if(/schema:name \?name/.test(q)) return J(r, {results: {bindings: [['Q99', 'Far beyond'], ['Q6001', 'Near place 1'], ['Q10285', 'Colosseum']].map(([id, n]) => ({item: E(id), wiki: {value: 'https://en.wikipedia.org/'}, name: {value: n}}))}});
        return J(r, {results: {bindings: []}}); }
      return r.abort(); });
    return pg;
  };
  let fails = 0; const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; };
  const pg = await open(); await pg.goto(root + 'index.html'); await pg.waitForTimeout(300);
  await pg.evaluate(() => { state.useOsm = false; });
  const search = async (la, lo) => { queries.length = 0; titlesAsked = []; await pg.evaluate(([la, lo]) => { footprints.clear(); setManual(la, lo); }, [la, lo]); await pg.waitForFunction(() => !state.loading && state.loads > 0, null, {timeout: 20000}); };
  const notable = () => queries.filter(q => /LIMIT 250/.test(q)).length;

  await search(LAT, LON);
  let r = await pg.evaluate(() => ({n: state.items.size, colosseum: state.nearby.some(x => x.it.key === 'Q10285'), far: state.items.has('Q99'), text: document.querySelector('article[data-key="Q10285"]')?.innerText || ''}));
  ok('a city: the Colosseum, past the nearest 40 articles, is on the list', r.n === 41 && r.colosseum && /Colosseum/.test(r.text));
  ok('…one ranking query, the city itself never asked for, places already there not fetched twice', notable() === 1 && titlesAsked.join() === 'Colosseum,Far beyond');
  ok('…and nothing outside the search radius', !r.far);
  const again = queries.length; await pg.evaluate(() => refresh(false)); await pg.waitForFunction(() => !state.loading);
  ok('searching the same spot again reuses the answer', !queries.slice(again).some(q => /LIMIT 250/.test(q)));
  failNotable = true; await search(LAT, LON);
  ok('no answer: the nearest 40 stay and the notice names Wikidata', await pg.evaluate(() => state.items.size === 40) && await pg.evaluate(() => missingSources.has('Wikidata')));
  failNotable = false; dense = false; await search(LAT, LON);
  ok('a quiet town, its list not cut off, asks nothing extra', notable() === 0 && await pg.evaluate(() => state.items.size === 5));

  // An AI guide's card is rebuilt on every redraw: what it loaded must stay
  const cards = await pg.evaluate(async () => { const {lat, lon} = state.pos;
    const tl = [{date: '1885', text: 'Cemetery relocated.'}, {date: '1922', text: 'First turtle buried.'}];
    await addGuide(normalizeGuide({v: 1, mode: 'history', area: {name: 'Shore', lat, lon, summary: 'A shore.'}, places: [
      {name: 'Turtle graves', lat: lat + .001, lon, summary: 'Graves.', timeline: tl}, {name: 'Old lighthouse', id: 'Q555001', lat: lat - .002, lon, summary: 'A light.', timeline: tl}]}));
    render(); return [...state.items.values()].filter(i => i.src === 'AI guide').map(i => i.key); });
  for(const k of cards){
    const sel = `article[data-key="${k}"]`; await pg.locator(sel + ' [data-act="more"]').first().click(); await pg.waitForTimeout(500);
    const c = await pg.evaluate(k => { render(); render(); const a = document.querySelector(`article[data-key="${CSS.escape(k)}"]`);
      return {tlp: !!a.querySelector('.tlp'), list: [...a.querySelectorAll('.gd h4')].some(h => h.textContent === 'Timeline'), loading: !!a.querySelector('.gather')}; }, k);
    ok(`AI guide card (${/^Q/.test(k) ? 'with' : 'without'} a Wikidata ID): its timeline is drawn and stays through redraws`, c.tlp && !c.list && !c.loading);
  }

  // GPS: a fix 3 km out, then a good one; then small improvements don't search again
  const g = await open({permissions: ['geolocation'], geolocation: {latitude: 34.18, longitude: -118.33, accuracy: 3000}});
  await g.goto(root + 'index.html'); await g.waitForTimeout(300);
  await g.evaluate(() => { state.useOsm = false; window.S = []; const real = refresh; refresh = (...a) => { S.push([state.pos.lat, state.pos.acc]); return real(...a); };
    onFix(34.18, -118.33, 3000); onFix(34.1425, -118.2551, 2500); onFix(34.1425, -118.2551, 8); onFix(34.1500, -118.2551, 5); });
  const s = await g.evaluate(() => S);
  ok('a far better fix after a rough one searches the right spot at once, only once: ' + JSON.stringify(s), s.length >= 1 && s.filter(x => x[1] === 8).length === 1 && s[s.length - 1][1] === 8);
  await g.waitForFunction(() => !state.loading, null, {timeout: 20000});
  ok('…and the finished search is for the right spot', await g.evaluate(() => Math.abs(state.lastLoad.lat - 34.1425) < 1e-6));
  console.log(fails ? 'FAIL' : 'PASS', 'errors', errs);
  await b.close(); srv.close(); process.exit(fails || errs.length ? 1 : 0);
})();
