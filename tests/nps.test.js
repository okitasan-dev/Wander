// National Park Service (live; the key from WANDER_NPS_KEY, else api.data.gov's DEMO_KEY, which allows a few requests an hour):
// in Joshua Tree, Nature mode lists the park with its current alerts on the land card, and NPS places near you become cards with
// their own Sources entry. Other services simulated.
const {chromium} = require('playwright');
const J = (r, body) => r.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)});
const LAT = 33.9858, LON = -116.0255, KEY = process.env.WANDER_NPS_KEY || 'DEMO_KEY';   // Arch Rock, Joshua Tree
(async () => {
  const srv = await require('./serve.js')(8787);
  const b = await chromium.launch(); const pg = await (await b.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block'})).newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); const nps = [];
  await pg.route(/^https?:\/\//, r => { const u = new URL(r.request().url()), h = u.hostname;
    if(h === 'localhost' || /cdnjs/.test(h)) return r.continue();
    if(h === 'developer.nps.gov'){ nps.push(u.pathname); return r.continue(); }
    if(h === 'nominatim.openstreetmap.org') return J(r, {name: 'Joshua Tree', addresstype: 'village', address: {village: 'Twentynine Palms', county: 'San Bernardino County', state: 'California', 'ISO3166-2-lvl4': 'US-CA', country_code: 'us'}, extratags: {}});
    if(h === 'query.wikidata.org') return J(r, {results: {bindings: []}});
    return r.abort(); });
  await pg.goto('http://localhost:8787/index.html');
  await pg.evaluate(k => { localStorage.clear(); localStorage.setItem('wander.mode', '"nature"'); localStorage.setItem('wander.npsKey', JSON.stringify(k)); localStorage.setItem('wander.radius', '1609'); }, KEY);
  await pg.reload(); await pg.waitForTimeout(300);
  await pg.evaluate(([la, lo]) => setManual(la, lo), [LAT, LON]);
  await pg.waitForFunction(() => state.nature && (state.nature.nps || state.nature.npsError), null, {timeout: 60000}).catch(() => {});
  await pg.waitForTimeout(1500);
  const r = await pg.evaluate(() => { state.expanded.add('nature'); render(); const n = state.nature || {};
    const sec = [...document.querySelectorAll('.layer')].find(x => /National parks nearby/.test(x.querySelector('h4').textContent));
    return {err: n.npsError, parks: n.nps && n.nps.parks.map(p => [p.name, Math.round(p.d / 1000) + ' km', p.alerts.length]), section: sec && sec.textContent.slice(0, 400),
      cards: [...state.items.values()].filter(i => i.src === 'National Park Service').map(i => (Object.values(i.versions)[0] || {}).title).slice(0, 8),
      legend: !document.querySelector('.legend .g-nps').hidden}; });
  console.log(JSON.stringify(r, null, 1), 'NPS requests:', nps);
  let fails = 0; const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; };
  if(r.err && /too many/.test(r.err)){ console.log('skipped: the demo key is used up for this hour (set WANDER_NPS_KEY)'); await b.close(); srv.close(); process.exit(0); }
  ok('Joshua Tree National Park is listed nearby', r.parks && r.parks.some(p => /Joshua Tree/.test(p[0])));
  ok('the land card has a National parks nearby section with the park', r.section && /Joshua Tree National Park/.test(r.section));
  ok('NPS places near you become cards (Arch Rock)', r.cards.some(t => /Arch Rock/.test(t)));
  ok('the Sources menu shows National park', r.legend);
  ok('four requests at most: parks of the state, places, visitor centres, alerts', nps.length <= 4);
  console.log(fails ? 'FAIL' : 'PASS', 'errors', errs);
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
