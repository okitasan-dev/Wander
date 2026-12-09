// Tools above the list. Walk a loop: up to 9 places within the radius, the most notable first, in a short loop from where you are,
// as Google Maps walking directions (hidden types and places built after the year slider's year left out). What stood here…:
// the year slider (History) fades places built later on the list and the map, keeps undated ones marked, and Back to today.
const {chromium} = require('playwright');
const J = (r, body) => r.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)});
const LAT = 34.1425, LON = -118.2551;
(async () => {
  const srv = await require('./serve.js')(8784);
  const b = await chromium.launch(); const pg = await (await b.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block'})).newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message + ' @ ' + (e.stack || '').split('\n').slice(0, 3).join(' | ')));
  await pg.route(/^https?:\/\//, r => { const h = new URL(r.request().url()).hostname;
    if(h === 'localhost' || /cdnjs|tile\.openstreetmap/.test(h)) return r.continue();
    if(h === 'nominatim.openstreetmap.org') return J(r, {name: 'Glendale', addresstype: 'city', address: {city: 'Glendale', country_code: 'us'}, extratags: {}});
    if(h === 'query.wikidata.org') return J(r, {results: {bindings: []}});
    return r.abort(); });
  await pg.goto('http://localhost:8784/index.html'); await pg.evaluate(() => localStorage.clear()); await pg.reload(); await pg.waitForTimeout(300);
  await pg.evaluate(([la, lo]) => setManual(la, lo), [LAT, LON]); await pg.waitForFunction(() => !state.loading && state.loads > 0, null, {timeout: 30000});
  // 14 places in a ring around you, every other one a Wikipedia article, with founding years; one undated; one 2 km out (beyond ½ mi)
  await pg.evaluate(([la, lo]) => {
    state.items.clear();
    for(let i = 0; i < 14; i++){ const a = i / 14 * 2 * Math.PI, d = 150 + (i % 5) * 100;
      state.items.set('Q' + (700 + i), {key: 'Q' + (700 + i), qid: 'Q' + (700 + i), lat: la + d / 111320 * Math.cos(a), lon: lo + d / 92000 * Math.sin(a), src: i % 2 ? 'OpenStreetMap' : undefined,
        versions: {en: {title: 'Place ' + i, extract: 'A place.', url: '#'}}, facts: i === 3 ? ['Building'] : ['Building', 'Est. ' + (1850 + i * 10)], factsLoaded: true, chainChecked: true}); }
    state.items.set('Q799', {key: 'Q799', qid: 'Q799', lat: la + 2000 / 111320, lon: lo, versions: {en: {title: 'Far place', extract: '', url: '#'}}, facts: ['Est. 1800'], factsLoaded: true, chainChecked: true});
    render();
  }, [LAT, LON]);
  let fails = 0; const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; };
  const walk = await pg.evaluate(() => { const a = document.querySelector('#lgTools a[data-tool="walk"]'); const u = new URL(a.href); return {text: a.getAttribute('aria-label'), href: a.href, p: Object.fromEntries(u.searchParams)}; });
  console.log(walk.text, walk.p);
  const wps = walk.p.waypoints.split('|');
  ok('Walk a loop is a round icon in the row under the map, named "Walk a loop: 9 stops, …"', /^Walk a loop: 9 stops, [\d.]+ mi, in Google Maps$/.test(walk.text)
    && await pg.evaluate(() => { const a = document.querySelector('.legend #lgTools a[data-tool="walk"]'); return a.classList.contains('lg-btn') && !a.innerText.trim() && !document.querySelector('#listWrap .tools'); }));
  ok('Walk a loop opens Google Maps walking directions', walk.href.startsWith('https://www.google.com/maps/dir/') && walk.p.api === '1' && walk.p.travelmode === 'walking');
  ok('it is a loop from and back to where you are', walk.p.origin === walk.p.destination && walk.p.origin === `${LAT.toFixed(6)},${LON.toFixed(6)}`);
  ok('9 stops, all within the radius (not the place 2 km out)', wps.length === 9 && !walk.p.waypoints.includes((LAT + 2000 / 111320).toFixed(6)));
  const picked = await pg.evaluate(w => { const s = new Set(w); return [...state.items.values()].filter(i => s.has(`${i.lat.toFixed(6)},${i.lon.toFixed(6)}`)).map(i => i.src ? 'osm' : 'wiki'); }, wps);
  ok('Wikipedia places are picked first (all 7 of them)', picked.filter(x => x === 'wiki').length === 7);
  const loopLen = await pg.evaluate(w => { const pts = [state.pos, ...w.map(s => { const [la, lo] = s.split(',').map(Number); return {lat: la, lon: lo}; }), state.pos];
    let L = 0; for(let i = 1; i < pts.length; i++) L += hav(pts[i - 1], pts[i]);
    const pts2 = [state.pos, ...pts.slice(1, -1).sort((a, b) => a.lon - b.lon), state.pos]; let L2 = 0; for(let i = 1; i < pts2.length; i++) L2 += hav(pts2[i - 1], pts2[i]); return {L, L2}; }, wps);
  ok('the loop is short (shorter than a west-to-east order)', loopLen.L < loopLen.L2);
  // hide Buildings? no: hide the Wikipedia source and the walk uses the rest
  await pg.evaluate(() => { state.hiddenSrc = new Set(['wiki']); render(); });
  const w2 = await pg.evaluate(() => new URL(document.querySelector('#lgTools a[data-tool="walk"]').href).searchParams.get('waypoints').split('|').length);
  ok('a hidden source is left out of the walk (7 OpenStreetMap places left)', w2 === 7);
  await pg.evaluate(() => { state.hiddenSrc = new Set(); render(); });

  // What stood here in 1900
  await pg.click('[data-tool="then"]'); await pg.waitForTimeout(300);
  const t = await pg.evaluate(() => ({panel: document.querySelector('.then-panel') && document.querySelector('.then-panel').textContent, later: [...document.querySelectorAll('#listWrap article.later')].length,
    laterPins: [...document.querySelectorAll('.leaflet-marker-pane .pin.later')].length, undated: [...document.querySelectorAll('.src.undated')].length,
    walk: new URL(document.querySelector('#lgTools a[data-tool="walk"]').href).searchParams.get('waypoints').split('|').length}));
  console.log(JSON.stringify(t));
  ok('In 1900: places built after 1900 are faded on the list (8 of them: 1910–1980)', t.later === 8);
  ok('…and on the map', t.laterPins === 8);
  ok('the undated place is kept and marked "date unknown"', t.undated === 1);
  ok('the panel says what is faded', /What stood here in 1900/.test(t.panel) && /8 places built later are faded/.test(t.panel) && /1 with no known date/.test(t.panel));
  ok('the walk leaves out places built later', t.walk === 6);
  await pg.evaluate(() => { const r = document.querySelector('#thenYear'); r.value = '1945'; r.dispatchEvent(new Event('input', {bubbles: true})); }); await pg.waitForTimeout(300);
  const t2 = await pg.evaluate(() => ({later: document.querySelectorAll('#listWrap article.later').length, label: document.querySelector('.then-panel b').textContent, btn: document.querySelector('[data-tool="then"]').getAttribute('aria-label'), _x: document.querySelector('[data-tool="then"]').textContent}));
  ok('moving the slider to 1945 fades fewer (4: 1950–1980) and says the year', t2.later === 4 && t2.label === '1945' && /What stood here in 1945/.test(t2.btn));
  await pg.click('[data-tool="then-off"]'); await pg.waitForTimeout(300);
  const t3 = await pg.evaluate(() => ({later: document.querySelectorAll('#listWrap article.later').length, panel: !!document.querySelector('.then-panel')}));
  ok('Back to today: nothing faded, panel closed', t3.later === 0 && !t3.panel);
  await pg.evaluate(() => setMode('nature')); await pg.waitForTimeout(500);
  ok('Nature mode has no year slider', await pg.evaluate(() => !document.querySelector('[data-tool="then"]')));
  console.log(fails ? 'FAIL' : 'PASS', 'errors', errs);
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
