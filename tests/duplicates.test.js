// One card per place (3.32.1): cards of the same place from different sources (Wikipedia, Wikidata, OpenStreetMap, Wikivoyage,
// the AI guide) fold into one before each redraw; different places with similar names stay apart. Simulated sources.
const {OUT} = require('./paths');
const {chromium} = require('playwright');
const J = (r, body) => r.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)});
const C = {lat: 34.1000, lon: -118.2000};
const at = (m, deg) => ({lat: C.lat + m / 111000 * Math.cos(deg * Math.PI / 180), lon: C.lon + m / 92300 * Math.sin(deg * Math.PI / 180)});
(async () => {
  const srv = await require('./serve.js')(8774);
  const b = await chromium.launch(); const ctx = await b.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block'});
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/^https?:\/\//, r => { const u = new URL(r.request().url()), h = u.hostname;
    if(/cdnjs|fonts|localhost/.test(h)) return r.continue();
    if(h === 'nominatim.openstreetmap.org') return J(r, {name: 'Somewhere', addresstype: 'city', address: {city: 'Somewhere', state: 'California', 'ISO3166-2-lvl4': 'US-CA', country: 'United States', country_code: 'us'}, extratags: {}});
    if(h === 'query.wikidata.org') return J(r, {results: {bindings: []}});
    return r.abort(); });
  await pg.goto('http://localhost:8774/index.html'); await pg.evaluate(() => { localStorage.clear(); localStorage.setItem('wander.radius', '4828'); }); await pg.reload(); await pg.waitForTimeout(400);
  await pg.evaluate(c => setManual(c.lat, c.lon), C); await pg.waitForTimeout(1500);
  let fails = 0; const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; };

  const W = (qid, title, m, deg, more) => ({key: qid, qid, ...at(m, deg), versions: {en: {title, extract: title + ' is a place (stand-in).', url: 'https://en.wikipedia.org/wiki/' + encodeURIComponent(title)}}, facts: [], factsLoaded: true, ...more});
  const O = (id, title, m, deg, tags, more) => ({key: 'osm:node/' + id, src: 'OpenStreetMap', ...at(m, deg), versions: {en: {title, extract: '', url: 'https://www.openstreetmap.org/node/' + id}}, facts: [], tags: tags || {}, factsLoaded: true, ...more});
  const items = [
    W('Q1939046', 'Mission San Gabriel Arcángel', 100, 0),
    W('Q21016156', 'San Gabriel Mission Playhouse', 200, 10),                       // another place: stays
    W('Q1624932', 'Hollywood Forever Cemetery', 800, 90, {facts: ['Cemetery']}),
    O(1, 'Hollywood Forever', 1050, 90, {landuse: 'cemetery'}),                       // same cemetery, OSM's point 250 m off: folds
    W('Q30612337', "St. James' Episcopal Church", 600, 180),
    W('Q5150', 'Griffith Park', 1500, 270, {facts: ['Park']}), W('Q5151', 'Griffith Observatory', 1600, 270),   // two places: stay
    O(2, 'Griffith Observatory', 1650, 270, {tourism: 'attraction'}, {inscription: 'Dedicated 1935'}),          // folds into the Wikipedia card, plaque text kept
    O(3, 'War Memorial', 400, 45, {historic: 'memorial'}), O(4, 'War Memorial', 1300, 45, {historic: 'memorial'}),   // two memorials 900 m apart: stay
    W('Q979424', 'Lake Arrowhead', 2000, 135, {facts: ['Lake']}), O(5, 'Lake Arrowhead Village', 2300, 135, {shop: 'mall'}),   // stay
    {key: 'voy:en:old pasadena', src: 'Wikivoyage', ...at(700, 300), versions: {en: {title: 'Old Pasadena', extract: 'Shops and restaurants in old brick buildings.', url: 'x'}}, facts: ['Sight']},
    W('Q2023460', 'Old Pasadena', 760, 300),                                          // Wikivoyage folds into Wikipedia
  ];
  const guide = {wander: 1, area: {name: 'Somewhere', lat: C.lat, lon: C.lon, summary: 'Stand-in.'}, places: [
    {name: 'Mission San Gabriel', kind: 'Mission', ...at(320, 20), summary: 'The fourth mission (AI).', confidence: 'high', located: 'approx'},           // no ID, 230 m off: folds
    {name: 'Saint James Episcopal Church', kind: 'Church', ...at(900, 180), summary: 'A church (AI).', confidence: 'medium', located: 'approx'},          // St./Saint, 300 m off: folds
    {name: 'Old Town Hall', id: 'Q99999999', kind: 'Building', ...at(1200, 220), summary: 'Wrong ID (AI).', confidence: 'medium', located: 'approx'},    // a wrong ID: names decide
    {name: 'Hidden Garden Shrine', kind: 'Shrine', ...at(500, 240), summary: 'Only the guide knows it.', confidence: 'low', located: 'approx'},         // stays
  ]};
  const res = await pg.evaluate(([items, guide, W2]) => {
    state.items.clear(); for(const it of items) state.items.set(it.key, it);
    state.items.set('Q7000', {key: 'Q7000', qid: 'Q7000', lat: W2.lat, lon: W2.lon, versions: {en: {title: 'Old Town Hall', extract: 'The old town hall.', url: 'x'}}, facts: [], factsLoaded: true});
    importGuide(JSON.stringify(guide)); document.querySelectorAll('details.sheet').forEach(x => x.open = false);
    const t0 = performance.now(); render(); const ms = performance.now() - t0;
    const cards = [...document.querySelectorAll('#listWrap article[data-key]')].map(a => ({key: a.dataset.key, name: a.querySelector('h3').textContent.replace(/^\d+/, '').trim(), ai: !!findItem(a.dataset.key).ai, txt: a.textContent}));
    return {cards, ms, pins: M.pins.size};
  }, [items, guide, at(1350, 220)]);
  const names = res.cards.map(c => c.name); console.log(names.join(' · '), `| ${res.ms.toFixed(0)} ms`);
  const n = s => names.filter(x => x === s).length, card = s => res.cards.find(c => c.name === s) || {};
  ok('Mission San Gabriel: Wikipedia and the AI guide (no ID) are one card, with the guide\'s words', n('Mission San Gabriel Arcángel') === 1 && !names.includes('Mission San Gabriel') && card('Mission San Gabriel Arcángel').ai);
  ok('…the Playhouse next door stays its own card', n('San Gabriel Mission Playhouse') === 1);
  ok('Hollywood Forever: Wikipedia and OpenStreetMap (another name, 250 m off) are one card', n('Hollywood Forever Cemetery') === 1 && !names.includes('Hollywood Forever'));
  ok('St. James\' / Saint James (AI, 300 m off) are one card', n("St. James' Episcopal Church") === 1 && !names.includes('Saint James Episcopal Church') && card("St. James' Episcopal Church").ai);
  ok('Griffith Park and Griffith Observatory stay two; OpenStreetMap\'s observatory folds in, its plaque text kept', n('Griffith Park') === 1 && n('Griffith Observatory') === 1 && /Dedicated 1935/.test(card('Griffith Observatory').txt));
  ok('two War Memorials 900 m apart stay two', n('War Memorial') === 2);
  ok('Lake Arrowhead and Lake Arrowhead Village stay two', n('Lake Arrowhead') === 1 && n('Lake Arrowhead Village') === 1);
  ok('Wikivoyage\'s Old Pasadena folds into Wikipedia\'s', n('Old Pasadena') === 1 && card('Old Pasadena').key === 'Q2023460');
  ok('an AI place with a wrong Wikidata ID still folds by name (Old Town Hall), and the card keeps its own ID', n('Old Town Hall') === 1 && card('Old Town Hall').key === 'Q7000' && await pg.evaluate(() => findItem('Q7000').qid === 'Q7000'));
  ok('an AI-only place stays', n('Hidden Garden Shrine') === 1);
  ok('one pin per card', res.pins === res.cards.length);

  // A tick on the AI card before it folded still shows on the merged card
  const seen = await pg.evaluate(() => { const g = [...state.items.values()].find(x => x._alias && x._alias.some(k => k.startsWith('guide:') && /saint james/.test(k)));
    const alias = g._alias.find(k => k.startsWith('guide:')); SEEN.push({id: alias, k: 'place', name: 'Saint James Episcopal Church', lat: 0, lon: 0, at: Date.now(), mode: 'history', cat: 'relig'}); seenSave(); render();
    return document.querySelector(`#listWrap article[data-key="${CSS.escape(g.key)}"] [data-seen]`).getAttribute('aria-pressed'); });
  ok('a tick saved on the AI card shows on the merged card', seen === 'true');
  // a second redraw doesn't change anything
  const again = await pg.evaluate(() => { render(); return [...document.querySelectorAll('#listWrap article[data-key]')].length; });
  ok('stable across redraws', again === res.cards.length);

  // Nature: Wikidata and OpenStreetMap peaks and creeks
  await pg.evaluate(() => { state.mode = 'nature'; document.documentElement.classList.add('nature'); });
  const nat = await pg.evaluate(([a, b2, c, d, e, f]) => {
    state.items.clear();
    const add = it => state.items.set(it.key, {factsLoaded: true, facts: [], ...it});
    add({key: 'Q100', qid: 'Q100', src: 'Wikidata', ...a, versions: {en: {title: 'Mount Lee', extract: '', url: 'x'}}, facts: ['Mountain']});
    add({key: 'osm:node/10', src: 'OpenStreetMap', ...b2, versions: {en: {title: 'Mt. Lee', extract: '', url: 'x'}}, facts: ['Peak'], tags: {natural: 'peak'}});
    add({key: 'Q101', qid: 'Q101', src: 'Wikidata', ...c, versions: {en: {title: 'Deep Creek', extract: '', url: 'x'}}, facts: ['Stream']});
    add({key: 'osm:way/11', src: 'OpenStreetMap', ...d, versions: {en: {title: 'Deep Creek', extract: '', url: 'x'}}, facts: ['Stream'], tags: {waterway: 'stream'}});
    add({key: 'osm:node/12', src: 'OpenStreetMap', ...e, versions: {en: {title: 'Strawberry Peak', extract: '', url: 'x'}}, facts: ['Peak'], tags: {natural: 'peak'}});
    add({key: 'osm:node/13', src: 'OpenStreetMap', ...f, versions: {en: {title: 'Strawberry Flat', extract: '', url: 'x'}}, facts: ['Flat'], tags: {natural: 'flat'}});
    render(); return [...document.querySelectorAll('#listWrap article[data-key]')].map(a => a.querySelector('h3').textContent.replace(/^\d+/, '').trim());
  }, [at(300, 0), at(380, 0), at(900, 90), at(3400, 80), at(1500, 200), at(1700, 200)]);
  console.log('nature:', nat.join(' · '));
  ok('Mt. Lee and Mount Lee are one card', nat.filter(x => /Lee/.test(x)).length === 1);
  ok('Deep Creek from Wikidata (its mouth) and OpenStreetMap (2.5 km along) are one card', nat.filter(x => x === 'Deep Creek').length === 1);
  ok('Strawberry Peak and Strawberry Flat stay two', nat.includes('Strawberry Peak') && nat.includes('Strawberry Flat'));

  // Speed: 250 cards, many without IDs
  const ms = await pg.evaluate(() => { state.mode = 'history'; state.items.clear();
    for(let i = 0; i < 250; i++){ const k = i % 3 ? 'osm:node/' + (1000 + i) : 'Q' + (5000 + i);
      state.items.set(k, {key: k, qid: i % 3 ? undefined : k, src: i % 3 ? 'OpenStreetMap' : undefined, lat: 34.1 + (i % 17) * .001, lon: -118.2 + Math.floor(i / 17) * .001, versions: {en: {title: ['Old', 'Mill', 'Bridge', 'Church', 'Hall', 'Park', 'Memorial'][i % 7] + ' ' + ['North', 'South', 'River', 'Hill', 'Oak'][i % 5] + ' ' + i, extract: '', url: 'x'}}, facts: [], factsLoaded: true}); }
    mergeDupes(); const t = performance.now(); for(let i = 0; i < 10; i++) mergeDupes(); return (performance.now() - t) / 10; });
  console.log('merge pass, 250 cards (a redraw):', ms.toFixed(1), 'ms');
  ok('the merge pass on a redraw is quick (250 cards under 8 ms)', ms < 8);

  console.log(fails ? `${fails} FAILED` : 'all passed'); console.log('errors', errs);
  await b.close(); srv.close && srv.close(); process.exit(fails ? 1 : 0);
})();
