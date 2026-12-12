// Long-press (right-click here) on the map drops a pin; "Look around here" searches that spot; closing the popup removes the pin.
const {OUT} = require('./paths');
const {chromium} = require('playwright');
const J = (r, body) => r.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)});
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({viewport: {width: 390, height: 844}, deviceScaleFactor: 2, serviceWorkers: 'block'});
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/^https?:\/\//, r => { const u = new URL(r.request().url()), h = u.hostname, sp = u.searchParams;
    if(/cdnjs|fonts/.test(h)) return r.continue();
    if(/tile\.openstreetmap/.test(h)) return r.fulfill({status: 200, contentType: 'image/png', body: require('fs').readFileSync(require('path').join(__dirname, 'fixtures', require('fs').readdirSync(require('path').join(__dirname, 'fixtures')).find(f => /\.png$/.test(f))))});
    if(h === 'nominatim.openstreetmap.org'){ const east = +sp.get('lon') > -118.31; return J(r, {name: east ? 'Toluca Lake' : 'Magnolia Park', addresstype: 'suburb', osm_type: 'way', osm_id: east ? 2 : 1,
      address: {suburb: east ? 'Toluca Lake' : 'Magnolia Park', city: 'Los Angeles', country: 'United States', country_code: 'us'}, extratags: {}}); }
    if(h === 'query.wikidata.org') return J(r, {results: {bindings: []}});
    if(/wikipedia\.org$/.test(h)) return J(r, {query: {pages: []}});
    return r.abort(); });
  await pg.goto('file://' + require('path').resolve(__dirname, '..') + '/index.html'); await pg.evaluate(() => localStorage.clear()); await pg.reload(); await pg.waitForTimeout(400);
  let fails = 0; const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; };
  await pg.evaluate(() => setManual(34.18172, -118.31143)); await pg.waitForTimeout(2500);
  const box = await pg.$eval('#map', e => { const r = e.getBoundingClientRect(); return {x: r.x, y: r.y, w: r.width, h: r.height}; });
  const at = {x: box.x + box.w * .8, y: box.y + box.h * .35};

  // drop, then close: the pin goes away and nothing is searched
  await pg.mouse.click(at.x, at.y, {button: 'right'}); await pg.waitForTimeout(300);
  let s = await pg.evaluate(() => ({pin: !!M.drop, popup: document.querySelector('.leaflet-popup-content')?.innerText}));
  console.log('dropped:', JSON.stringify(s));
  ok('long press drops a pin with a Look around here button', s.pin && /Dropped pin/.test(s.popup) && /· (.+ away|right where you are)/.test(s.popup) && /Look around here/.test(s.popup));
  await pg.screenshot({path: OUT + '/drop-pin.png', clip: {x: 0, y: box.y, width: 390, height: box.h}});
  await pg.click('.leaflet-popup-close-button'); await pg.waitForTimeout(200);
  ok('closing the popup removes the pin and stays put', await pg.evaluate(() => !M.drop && !document.querySelector('.drop-pin') && Math.abs(state.pos.lon + 118.31143) < 1e-6));

  // What was here before? on a pin with no address (this answer has no street address): one link, asking by its coordinates alone
  const savedLangs = await pg.evaluate(() => { const prev = state.langs; state.langs = ['es','en']; return prev; });
  await pg.mouse.click(at.x, at.y, {button: 'right'}); await pg.waitForTimeout(300);
  const pll = await pg.evaluate(() => M.drop.getLatLng());
  await pg.click('.spot-l'); await pg.waitForTimeout(1500);
  const hq = await pg.evaluate(() => { const a = document.querySelector('.leaflet-popup-content a.spot-past'); return a ? {tag: a.tagName, t: a.target, q: decodeURIComponent(a.href.split('?q=')[1] || '')} : null; });
  await pg.evaluate(prev => { state.langs = prev; }, savedLangs);
  ok('US pin ignores Spanish from the search center and requests local records first', hq && !hq.q.includes('Spanish') && hq.q.includes('search sources in those languages first'));
  const f6 = n => n.toFixed(6);
  ok('a pin with no address: What was here before? is one ChatGPT link asking by the pin’s coordinates alone', hq && hq.tag === 'A' && hq.t === '_blank'
    && hq.q.startsWith(`WHAT WAS HERE BEFORE?\nThe spot where I dropped a map pin at ${f6(pll.lat)}, ${f6(pll.lng)}, in `) && !/local spelling/.test(hq.q) && !/Search in .* first/.test(hq.q));
  await pg.click('.leaflet-popup-close-button'); await pg.waitForTimeout(700);

  // drop again and look around there
  await pg.mouse.click(at.x, at.y, {button: 'right'}); await pg.waitForTimeout(300);
  const ll = await pg.evaluate(() => M.drop.getLatLng());
  await pg.click('.lookhere'); await pg.waitForTimeout(3000);
  s = await pg.evaluate(() => ({pos: state.pos, manual: state.manual, place: state.place, pin: !!document.querySelector('.drop-pin'),
    centre: M.map.getCenter(), lib: JSON.parse(localStorage.getItem('wander.places') || '[]').map(e => e.name + ' [' + e.kinds + ']')}));
  console.log('looked:', JSON.stringify(s));
  ok('searches the pin\'s spot', Math.abs(s.pos.lat - ll.lat) < 1e-6 && Math.abs(s.pos.lon - ll.lng) < 1e-6 && s.manual && /Toluca Lake/.test(s.place));
  ok('map moves there and the pin is gone', Math.abs(s.centre.lng - ll.lng) < .002 && !s.pin);
  ok('Places library records it as searched', s.lib.some(x => /Toluca Lake.*searched/.test(x)));
  // the link is on screen and tappable at small sizes (tested before automation could scroll it into view)
  const reachable = selector => pg.evaluate(sel => {
    const row = document.querySelector(sel + ' a.spot-past'); if(!row) return false;
    const bounds = sel === '#herePop' ? {top:0, bottom:innerHeight} : $('#map').getBoundingClientRect(), r = row.getBoundingClientRect();
    return r.top >= bounds.top && r.bottom <= bounds.bottom && row.contains(document.elementFromPoint(r.x + r.width/2, r.y + r.height/2));
  }, selector);
  for(const [width,height] of [[320,568],[375,667],[390,844]]){
    await pg.setViewportSize({width,height}); await pg.waitForTimeout(400);
    await pg.evaluate(() => {
      const point = L.latLng(34.18,-118.35);
      M.map.setView(point,17,{animate:false});
      dropPin(point);
    });
    await pg.waitForTimeout(350);
    await pg.click('.spot-l'); await pg.waitForTimeout(800);
    ok('pin’s What was here before? reachable at ' + width, await reachable('.leaflet-popup-content'));
    ok('panned pin uses its own neighbourhood', await pg.evaluate(() => {
      const q = new URL($('.leaflet-popup-content a.spot-past').href).searchParams.get('q');
      return q.includes('Magnolia Park') && !q.includes('Toluca Lake');
    }));
    await pg.evaluate(() => M.drop.closePopup());
  }
  await pg.setViewportSize({width:667,height:320}); await pg.waitForTimeout(400);
  await pg.click('#hereBtn'); await pg.waitForTimeout(300);
  ok('landscape dock: What was here before? reachable', await reachable('#herePop'));
  await pg.keyboard.press('Escape');
  console.log(fails ? 'FAIL' : 'PASS'); console.log('errors', errs); await b.close(); process.exit(fails ? 1 : 0);
})();
