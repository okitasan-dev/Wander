// Wikidata themes (3.63.0): a place where films were shot (P915) gets Film & TV and an "On screen" tag, one where someone notable
// is buried (P119) Notable people and "Notable burials", with no AI guide; one query for all cards; theme chips follow (simulated Wikidata)
const {chromium} = require('playwright');
const J = (r, body) => r.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)});
(async () => {
  const srv = await require('./serve.js')(8783);
  const b = await chromium.launch(); const pg = await (await b.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block'})).newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  let asks = 0;
  await pg.route(/^https?:\/\//, r => { const u = new URL(r.request().url()), h = u.hostname;
    if(h === 'localhost' || /cdnjs/.test(h)) return r.continue();
    if(h === 'query.wikidata.org'){ const q = decodeURIComponent(u.search + (r.request().postData() || ''));
      if(/P915/.test(q)){ asks++; const row = (i, k, n) => ({item: {value: 'http://www.wikidata.org/entity/' + i}, k: {value: k}, n: {value: String(n)}});
        return J(r, {results: {bindings: [row('Q1624932', 'b', 754), row('Q1624932', 'f', 3), row('Q2926090', 'f', 2), row('Q575901', 'f', 1)]}}); }
      return J(r, {results: {bindings: []}}); }
    return r.abort(); });
  await pg.goto('http://localhost:8783/index.html'); await pg.evaluate(() => { localStorage.clear(); localStorage.setItem('wander.userLang', JSON.stringify('en')); }); await pg.reload(); await pg.waitForTimeout(300);
  let fails = 0; const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; };
  const P = [['Q1624932', 'Hollywood Forever Cemetery', 'A cemetery.'], ['Q2926090', 'Bronson Caves', 'A cave.'], ['Q575901', 'Griffith Observatory', 'An observatory.'], ['Q99', 'Plain House', 'A house.']];
  const r = await pg.evaluate(async P => {
    state.pos = {lat: 34.1, lon: -118.3}; state.mode = 'history'; state.items.clear();
    P.forEach(([q, t, x], i) => state.items.set('w' + i, {key: 'w' + i, qid: q, src: 'Wikipedia', lat: 34.1 + i * .001, lon: -118.3, facts: [], versions: {en: {title: t, extract: x, url: '#'}}}));
    const before = [...state.items.values()].map(it => themesOf(it).join());
    const n = await loadWdThemes([...state.items.values()]); render();
    const g = k => state.items.get(k), meta = k => (document.querySelector(`article[data-key="${k}"] .meta`) || {}).textContent || '';
    return {before, n, th: P.map((_, i) => themesOf(g('w' + i)).join()), m0: meta('w0'), m1: meta('w1'), m2: meta('w2'), m3: meta('w3'),
      lens: (document.querySelector('.lens') || {}).textContent || '', again: await loadWdThemes([...state.items.values()])};
  }, P);
  console.log(JSON.stringify(r));
  ok('no film or people themes before', r.before.every(t => !/film|people/.test(t)));
  ok('one query for every card, not repeated', asks === 1 && r.again === 0);
  ok('the cemetery: Film & TV and Notable people', /film/.test(r.th[0]) && /people/.test(r.th[0]));
  ok('the caves and the observatory: Film & TV', /film/.test(r.th[1]) && /film/.test(r.th[2]) && !/people/.test(r.th[1]));
  ok('a place with neither: unchanged', !/film|people/.test(r.th[3]));
  ok('tags on the cards: Notable burials · 754, On screen · 3, On screen (one)', /Notable burials · 754/.test(r.m0) && /On screen · 3/.test(r.m0) && /On screen · 2/.test(r.m1) && /On screen(?! ·)/.test(r.m2) && !/On screen|burials/.test(r.m3));
  ok('theme chips: Film & TV 3, Notable people 1', /Film & TV\s*3/.test(r.lens) && /Notable people\s*1/.test(r.lens));
  console.log(fails ? 'FAIL' : 'PASS', 'errors', JSON.stringify(errs));
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
