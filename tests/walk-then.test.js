// Tools above the list. Walk a loop: up to 9 places within the radius, the most notable first, in a short loop from where you are,
// as Google Maps walking directions (hidden types and places built after the year slider's year left out). What stood here…:
// the year slider (History) shows only what stood in that year (built later and undated fold away), and Back to today.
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
  await pg.goto('http://localhost:8784/index.html'); await pg.evaluate(() => { localStorage.clear(); localStorage.setItem('wander.radius', '805'); }); await pg.reload(); await pg.waitForTimeout(300);
  await pg.evaluate(([la, lo]) => setManual(la, lo), [LAT, LON]); await pg.waitForFunction(() => !state.loading && state.loads > 0, null, {timeout: 30000});
  // 14 places in a ring around you, every other one a Wikipedia article, with founding years; one undated; one 2 km out (beyond ½ mi)
  await pg.evaluate(([la, lo]) => {
    state.items.clear();
    for(let i = 0; i < 14; i++){ const a = i / 14 * 2 * Math.PI, d = 150 + (i % 5) * 100;
      state.items.set('Q' + (700 + i), {key: 'Q' + (700 + i), qid: 'Q' + (700 + i), lat: la + d / 111320 * Math.cos(a), lon: lo + d / 92000 * Math.sin(a), src: i % 2 ? 'OpenStreetMap' : undefined,
        versions: {en: {title: 'Place ' + i, extract: 'A place.', url: '#'}}, facts: i === 3 ? ['Building'] : ['Building', 'Est. ' + (1850 + i * 10)], factsLoaded: true, chainChecked: 2}); }
    state.items.set('Q799', {key: 'Q799', qid: 'Q799', lat: la + 2000 / 111320, lon: lo, versions: {en: {title: 'Far place', extract: '', url: '#'}}, facts: ['Est. 1800'], factsLoaded: true, chainChecked: 2});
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

  // Then and now (3.76.0, replaced the year slider): Still here · Vanished · Both, in a sheet from the clock icon
  await pg.evaluate(() => { localStorage.setItem('wander.featured', 'true'); state.items.get('Q713').thumb = 'https://upload.wikimedia.org/x/250px-a.jpg';
    state.items.get('Q701').facts.push('Demolished 1960'); state.items.get('Q705').facts.push('Closed 1999'); render(); });
  ok('a featured card shows', await pg.evaluate(() => !!document.querySelector('#listWrap .feat')));
  ok('Both by default: all 14 places, no line over the list', await pg.evaluate(() => document.querySelectorAll('#listWrap article.card:not(.area)').length === 14 && !document.querySelector('.hist-line')));
  await pg.click('[data-tool="then"]'); await pg.waitForTimeout(300);
  const sheet = await pg.evaluate(() => ({open: $('#histSheet').open, counts: [...document.querySelectorAll('#histBody [data-hist="status"]')].map(b => b.innerText.replace(/\s+/g, ' ')), note: $('#histNote').textContent}));
  console.log(JSON.stringify(sheet));
  ok('the clock opens Then and now: Still here 12 · Vanished 2 · Both 14', sheet.open && sheet.counts.join('|') === 'Still here 12|Vanished 2|Both 14');
  await pg.click('#histBody [data-hist="status"][data-v="vanished"]'); await pg.click('#histDone'); await pg.waitForTimeout(300);
  const look = () => pg.evaluate(() => ({cards: [...document.querySelectorAll('#listWrap article.card:not(.area)')].map(a => a.dataset.key), feat: !!document.querySelector('#listWrap .feat'),
    line: document.querySelector('.hist-line')?.innerText.replace(/\s+/g, ' '), on: document.querySelector('[data-tool="then"]').classList.contains('hist-on'),
    walk: new URL(document.querySelector('#lgTools a[data-tool="walk"]').href).searchParams.get('waypoints')?.split('|').length || 0}));
  let t = await look(); console.log(JSON.stringify(t));
  ok('Vanished: the 2 places that are gone, without decade headings', t.cards.length === 2 && await pg.evaluate(() => document.querySelectorAll('#listWrap .gone-head').length === 0));
  ok('…the featured card steps aside, the clock is lit and a line says what is on', !t.feat && t.on && /^Vanished only 2 places Reset$/.test(t.line.trim()));
  ok('…and Walk a loop walks them', t.walk === 2);
  await pg.screenshot({path: require('./paths').OUT + '/then-vanished.png'});
  await pg.evaluate(() => setHist({status: 'standing'}));
  t = await look();
  ok('Still here: the other 12', t.cards.length === 12 && t.feat);
  await pg.click('.hist-line [data-hist-clear="status"]'); await pg.waitForTimeout(300);
  t = await look();
  ok('the chip\'s × goes back to Both: 14, no line', t.cards.length === 14 && !t.line && !t.on);
  await pg.evaluate(() => setMode('nature')); await pg.waitForTimeout(500);
  ok('Nature mode has no Then and now', await pg.evaluate(() => !document.querySelector('[data-tool="then"]')));
  console.log(fails ? 'FAIL' : 'PASS', 'errors', errs);
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
