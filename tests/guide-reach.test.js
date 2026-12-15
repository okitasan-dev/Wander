// Nearby and guide map boundaries.
const {chromium} = require('playwright');
const J = (r, body) => r.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)});
const C = {lat: 34.1808, lon: -118.3090};   // Burbank
const at = (km, deg) => ({lat: C.lat + km / 111 * Math.cos(deg * Math.PI / 180), lon: C.lon + km / 92 * Math.sin(deg * Math.PI / 180)});
const P = (name, km, deg) => ({name, kind: 'Building', ...at(km, deg), summary: name + ' (stand-in).', confidence: 'high', located: 'GPS survey'});
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({viewport: {width: 390, height: 844}, deviceScaleFactor: 2, serviceWorkers: 'block'});
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/^https?:\/\//, r => { const u = new URL(r.request().url()), h = u.hostname;
    if(/cdnjs|fonts/.test(h)) return r.continue();
    if(h === 'nominatim.openstreetmap.org') return J(r, u.pathname === '/search' ? [] : {name: 'Burbank', addresstype: 'city', address: {city: 'Burbank', country: 'United States', country_code: 'us'}, extratags: {}});
    if(h === 'query.wikidata.org') return J(r, {results: {bindings: []}});
    return r.abort(); });
  await pg.goto('file://' + require('path').resolve(__dirname, '..') + '/index.html'); await pg.evaluate(() => { localStorage.clear(); localStorage.setItem('wander.radius', '805'); }); await pg.reload(); await pg.waitForTimeout(400);
  let fails = 0; const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; };

  // the AI guide sheet: a 3 mi Area, and the prompt says so
  const area = await pg.evaluate(() => [...document.querySelectorAll('input[name="gRadius"]')].map(r => r.parentElement.textContent.trim()));
  console.log('AI guide Area:', area.join(' · '));
  ok('AI guide Area has 3 mi between 2 mi and Town', area.join('|') === '¼ mi|½ mi|1 mi|2 mi|3 mi|Town');
  await pg.evaluate(() => setManual(34.1808, -118.3090)); await pg.waitForTimeout(1500);
  const pr = await pg.evaluate(() => guidePrompt(false, 4828));
  ok('the 3 mi prompt asks for about 3 mi (4828 m)', /within about 3 mi \(4828 m\)/.test(pr));

  // a town-wide guide for Burbank, and one for Kyoto
  const guide = (name, c, places) => JSON.stringify({wander: 1, area: {name, lat: c.lat, lon: c.lon, summary: 'Stand-in.'}, places});
  await pg.evaluate(t => importGuide(t), guide('Burbank', C, [P('Near place', .3, 0), P('Edge place', .95, 0), P('Three km place', 3, 90), P('Six km place', 6, 200), P('Ten km place', 10, 120)]));
  await pg.evaluate(t => importGuide(t), guide('Kyoto', {lat: 35.0037, lon: 135.7788}, [{name: 'Kyoto place', kind: 'Temple', lat: 35.004, lon: 135.779, summary: 'x', confidence: 'high'}]));
  await pg.evaluate(() => { document.querySelectorAll('details.sheet').forEach(x => x.open = false); render(); }); await pg.waitForTimeout(300);
  const look = () => pg.evaluate(() => ({cards: [...document.querySelectorAll('#listWrap article[data-key] h3')].map(h => h.textContent.replace(/^\d+/, '').trim()),
    bands: [...document.querySelectorAll('#listWrap h2.band')].map(h => h.textContent.trim()), pins: M.pins.size}));
  let s = await look(); console.log('in Burbank, radius ½ mi:', JSON.stringify(s));
  ok('only the nearby place is in range', s.cards.join() === 'Near place' && s.pins === 1);
  await pg.evaluate(() => {
    openGuide();
    const id = loadGuides().find(g=>g.area.name==='Burbank').id;
    document.querySelector(`[data-guide-map="${id}"]`).click();
  });
  await pg.waitForTimeout(500);
  s = await look();
  ok('wide map fits all five places in distance order', s.cards.join() === 'Near place,Edge place,Three km place,Six km place,Ten km place' && s.pins === 5);
  ok('large guide keeps live requests bounded', await pg.evaluate(()=>mapScan.tooWide && mapScan.sections.every(x=>x.radius<=1500)));
  await pg.evaluate(()=>recenter());
  s = await look();
  ok('Nearby restores the radius', s.cards.join() === 'Near place' && s.pins === 1);
  await pg.evaluate(c => setManual(c.lat, c.lon), at(25, 0)); await pg.waitForTimeout(1500);
  s = await look(); console.log('25 km away:', JSON.stringify(s.cards));
  ok('25 km away, none show', !s.cards.some(n => /place$/.test(n)));
  console.log(fails ? 'FAIL' : 'PASS'); console.log('errors', errs); await b.close(); process.exit(fails ? 1 : 0);
})();
