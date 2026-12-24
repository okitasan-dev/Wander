// Save offline (service worker on): the tool saves this spot's cards and land card, the cards' photos, and the map tiles of the area
// already seen (none fetched ahead: OpenStreetMap's policy); the saved tiles are served after the normal tile cache is gone; the area
// shows in Places as "Saved offline", opens from the saved copy, and "Remove saved copy" deletes it. Simulated data services.
const {chromium} = require('playwright');
const J = (r, body) => r.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)});
const LAT = 34.1425, LON = -118.2551;
(async () => {
  const srv = await require('./serve.js')(8786);
  const b = await chromium.launch(); const ctx = await b.newContext({viewport: {width: 390, height: 844}}); const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  // Wikimedia photos come from a stand-in (Wikimedia often refuses the sandbox); routed on the context so the service worker's requests are caught too
  await ctx.route(/upload\.wikimedia\.org/, r => r.fulfill({status: 200, contentType: 'image/jpeg', headers: {'access-control-allow-origin': '*'}, body: require('fs').readFileSync(require('./paths').FIX + '/sp2.jpg')}));
  // Service worker fetches can bypass page routes. Supply the same synthetic town there too.
  await ctx.route(/nominatim\.openstreetmap\.org/, r => J(r, {name: "Glendale", addresstype: "city", address: {city: "Glendale", country_code: "us"}, extratags: {}}));
  await pg.route(/^https?:\/\//, r => { const h = new URL(r.request().url()).hostname;
    if(h === 'localhost' || /cdnjs|fonts|tile\.openstreetmap|upload\.wikimedia/.test(h)) return r.continue();
    if(h === 'nominatim.openstreetmap.org') return J(r, {name: 'Glendale', addresstype: 'city', address: {city: 'Glendale', country_code: 'us'}, extratags: {}});
    if(h === 'query.wikidata.org') return J(r, {results: {bindings: []}});
    return r.abort(); });
  await pg.goto('http://localhost:8786/index.html'); await pg.evaluate(() => localStorage.clear());
  await pg.evaluate(() => navigator.serviceWorker.ready); await pg.reload(); await pg.waitForFunction(() => navigator.serviceWorker.controller, null, {timeout: 30000});
  await pg.evaluate(([la, lo]) => setManual(la, lo), [LAT, LON]); await pg.waitForFunction(() => !state.loading && state.loads > 0, null, {timeout: 30000});
  await pg.evaluate(([la, lo]) => { state.items.clear();
    for(let i = 0; i < 6; i++) state.items.set('Q' + (600 + i), {key: 'Q' + (600 + i), qid: 'Q' + (600 + i), lat: la + i * .0008, lon: lo, versions: {en: {title: 'Landmark ' + i, extract: 'A landmark.', url: '#'}}, facts: ['Building'], factsLoaded: true, chainChecked: 2,
      thumb: i === 0 ? 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a9/Example.jpg/250px-Example.jpg' : undefined});
    render(); }, [LAT, LON]);
  await pg.waitForTimeout(5000);   // the map's tiles load (and the service worker keeps them, as you look)
  // a stand-in tile of this area in the normal tile cache, to follow it into the saved copy (z16 tile here)
  const fake = await pg.evaluate(async ([la, lo]) => { const z = 16, n = 2 ** z, x = Math.floor((lo + 180) / 360 * n), y = Math.floor((1 - Math.log(Math.tan(la * Math.PI / 180) + 1 / Math.cos(la * Math.PI / 180)) / Math.PI) / 2 * n);
    const u = `https://tile.openstreetmap.org/${z}/${x}/${y}.png?stand-in`; await (await caches.open('wander-tiles-v2')).put(u, new Response('stand-in tile')); return u; }, [LAT, LON]);
  let fails = 0; const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; };
  ok('no Save offline button above the list any more', await pg.evaluate(() => !document.querySelector('#listWrap [data-tool="save"]')));
  await pg.evaluate(() => { $('#settings').open = true; }); await pg.waitForTimeout(300);
  ok('Settings → Offline offers "Save this area"', await pg.evaluate(() => /Offline/.test(document.querySelector('.off-row .lbl').textContent) && /Save this area/.test(document.querySelector('[data-off-save]').textContent)));
  await pg.click('[data-off-save]');
  await pg.waitForFunction(() => /Update the saved copy here/.test((document.querySelector('[data-off-save]') || {}).textContent || ''), null, {timeout: 60000}).catch(() => {});
  const r = await pg.evaluate(async () => { const c = await caches.open('wander-saved-v1'), keys = (await c.keys()).map(k => k.url);
    return {list: JSON.parse(localStorage.getItem('wander.savedAreas') || '[]'), keys, status: $('#status').textContent, btn: document.querySelector('[data-off-save]').textContent, box: $('#offBox').innerText}; });
  console.log(r.status, '|', r.btn, '|', r.keys.length, 'saved entries');
  ok('the area is listed as saved, with its places', r.list.length === 1 && r.list[0].places === 6 && /Glendale/.test(r.list[0].name));
  ok('its cards are saved (the snapshot)', r.keys.some(k => /__saved\/a.+\.json$/.test(k)));
  ok("the card's photo is saved, at both sizes", r.keys.some(k => /250px-Example/.test(k)) && r.keys.some(k => /960px-Example/.test(k)));
  ok('map tiles already seen here are kept, and none are fetched ahead', r.keys.includes(fake) && r.list[0].tiles >= 1 && r.keys.filter(k => /tile\.openstreetmap|arcgisonline/.test(k)).length === r.list[0].tiles);
  ok('Settings lists it (name, when, places, tiles) and offers to update it', /Update the saved copy here/.test(r.btn) && /Saved Glendale.* for offline: 6 places/.test(r.status)
    && /1 area saved/.test(r.box) && /Glendale/.test(r.box) && /saved (just now|today|\d+ min)/i.test(r.box) && /6 places/.test(r.box) && /map tiles/.test(r.box));
  console.log(JSON.stringify(r.box));
  await pg.screenshot({path: require('./paths').OUT + '/offline-settings.png'});
  await pg.evaluate(() => { $('#settings').open = false; });
  // the normal tile cache is cleared: the saved tile still answers through the service worker
  const back = await pg.evaluate(async u => { await caches.delete('wander-tiles-v2'); const res = await fetch(u.replace('?stand-in', '?stand-in'), {mode: 'cors'}).catch(() => null); return res ? await res.text() : null; }, fake);
  ok('a saved tile is served from the saved copy after the tile cache is gone', back === 'stand-in tile');
  // Places: tagged, and opening it shows the saved copy
  await pg.evaluate(([la, lo]) => { state.items.clear(); state.pos = {lat: la + .05, lon: lo}; render(); }, [LAT, LON]);
  await pg.evaluate(() => jOpenSheet ? jOpenSheet() : ($('#lib').open = true)); await pg.waitForTimeout(400);
  await pg.evaluate(() => { const b = document.querySelector('#libFilter [data-f="offline"]'); if(b) b.click(); }); await pg.waitForTimeout(300);
  const row = await pg.evaluate(() => { const r = [...document.querySelectorAll('#libList .lib-row')].find(x => /Saved offline/.test(x.textContent)); return r && r.textContent; });
  ok('Places lists it as "Saved offline" (and the Offline filter finds it)', !!row && /Glendale/.test(row));
  await pg.evaluate(() => [...document.querySelectorAll('#libList .lib-row')].find(x => /Saved offline/.test(x.textContent)).querySelector('.lib-go').click());
  await pg.waitForTimeout(1500);
  const opened = await pg.evaluate(() => ({n: [...state.items.values()].filter(i => /^Landmark/.test((Object.values(i.versions)[0] || {}).title)).length, status: $('#status').textContent, pos: state.pos}));
  console.log(JSON.stringify(opened));
  ok('opening it from Places brings back its cards from the saved copy', opened.n === 6 && Math.abs(opened.pos.lat - LAT) < 1e-4);
  // Settings → Offline: open it from there too, then delete it (asks first)
  await pg.evaluate(([la, lo]) => { state.items.clear(); state.pos = {lat: la + .05, lon: lo}; render(); $('#settings').open = true; }, [LAT, LON]); await pg.waitForTimeout(300);
  await pg.click('[data-off-open]'); await pg.waitForTimeout(1500);
  ok('opening it from Settings closes Settings and brings back its cards', await pg.evaluate(() => !$('#settings').open && [...state.items.values()].filter(i => /^Landmark/.test((Object.values(i.versions)[0] || {}).title)).length === 6));
  await pg.evaluate(() => { $('#settings').open = true; }); await pg.waitForTimeout(300);
  pg.once('dialog', d => d.dismiss()); await pg.click('[data-off-del]'); await pg.waitForTimeout(400);
  ok('Delete asks first: saying no keeps it', await pg.evaluate(() => JSON.parse(localStorage.getItem('wander.savedAreas') || '[]').length === 1));
  pg.once('dialog', d => d.accept()); await pg.click('[data-off-del]'); await pg.waitForTimeout(800);
  const gone = await pg.evaluate(async () => ({list: JSON.parse(localStorage.getItem('wander.savedAreas') || '[]').length, keys: (await (await caches.open('wander-saved-v1')).keys()).map(k => k.url)}));
  ok('Settings shows nothing saved any more', await pg.evaluate(() => !document.querySelector('[data-off-del]') && /Keep this spot/.test($('#offBox').innerText)));
  ok('Delete removes it and its tiles', gone.list === 0 && !gone.keys.some(k => /__saved\//.test(k)) && !gone.keys.some(k => /tile\.openstreetmap|arcgisonline/.test(k)));
  console.log(fails ? 'FAIL' : 'PASS', 'errors', errs);
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
