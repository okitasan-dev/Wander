// The Explore layout (3.54.0): on an iPad held sideways (or a computer) the map fills the left and the list is a column on the
// right; "Search this area" appears once the map is moved away and searches there (recorded in Places); a card under the pointer
// lifts its pin and a pin outlines its card; a card's Map button doesn't scroll the list away; Settings opens over the list column;
// an iPad held upright and a phone keep the phone layout, and turning the iPad switches between them.
const {OUT} = require('./paths');
const {chromium} = require('playwright');
const J = (r, body) => r.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)});
const P = (id, title, q, lat, lon) => ({pageid: id, title, extract: `${title} is a historic place (stand-in text for the test, long enough to fill a card).`,
  fullurl: 'https://en.wikipedia.org/wiki/' + encodeURIComponent(title.replace(/ /g, '_')), coordinates: [{lat, lon}], pageprops: {wikibase_item: q}});
const GEO = ['Alex Theatre', 'Glendale Central Library', 'Brand Library', 'Casa Adobe de San Rafael', 'Forest Lawn', 'Glendale City Hall', 'Masonic Temple', 'Rockhaven Sanitarium']
  .map((t, i) => P(i + 1, t, 'Q99000' + i, 34.1425 + (i % 3 - 1) * .002, -118.2551 + (Math.floor(i / 3) - 1) * .002));
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({viewport: {width: 1180, height: 820}, serviceWorkers: 'block'});   // an iPad Air held sideways
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  let geoAsks = [];
  await pg.route(/^https?:\/\//, r => { const u = new URL(r.request().url()), h = u.hostname, sp = u.searchParams;
    if(/cdnjs|fonts/.test(h)) return r.continue();
    if(/tile\.openstreetmap/.test(h)) return r.fulfill({status: 200, contentType: 'image/png', body: require('fs').readFileSync(require('path').join(__dirname, 'fixtures', require('fs').readdirSync(require('path').join(__dirname, 'fixtures')).find(f => /\.png$/.test(f))))});
    if(h === 'nominatim.openstreetmap.org') return J(r, {name: 'Glendale', addresstype: 'city', address: {city: 'Glendale', state: 'California', country: 'United States', country_code: 'us'}, extratags: {}});
    if(/wikipedia\.org$/.test(h) && sp.get('generator') === 'geosearch'){ geoAsks.push(sp.get('ggscoord')); return J(r, {query: {pages: h.startsWith('en.') ? GEO : []}}); }
    if(/wikipedia\.org$/.test(h)) return J(r, {query: {pages: []}});
    if(h === 'query.wikidata.org') return J(r, {results: {bindings: []}});
    return r.abort(); });
  await pg.goto('file://' + require('path').resolve(__dirname, '..') + '/index.html'); await pg.evaluate(() => { localStorage.clear(); localStorage.setItem('wander.userLang', JSON.stringify('en')); localStorage.setItem('wander.mapHidden', 'true'); }); await pg.reload(); await pg.waitForTimeout(400);
  let fails = 0; const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; };
  ok('welcome screen centred before there is a map', await pg.evaluate(() => { const m = document.querySelector('main').getBoundingClientRect(); return document.documentElement.classList.contains('wide') && Math.abs((m.left + m.right) / 2 - innerWidth / 2) < 30; }));
  await pg.evaluate(() => setManual(34.1425, -118.2551));
  await pg.waitForFunction(() => document.querySelectorAll('#listWrap article[data-key]').length >= 8, null, {timeout: 20000}).catch(() => {});
  await pg.waitForTimeout(1500);
  const box = s => pg.$eval(s, e => { const r = e.getBoundingClientRect(); return {l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height)}; });
  let m = await box('#map'), list = await box('#listWrap'), dock = await box('.dock'), card = await box('#listWrap article[data-key]');
  console.log('map', JSON.stringify(m), 'list', JSON.stringify(list), 'dock', JSON.stringify(dock));
  ok('map on the left, full height', m.l === 0 && m.t === 0 && m.w > 600 && m.h > 600);
  ok('list in a column on the right, beside the map', list.l >= m.r - 2 && list.w >= 380 && list.w <= 530 && card.t < 820 && card.l >= m.r - 2);
  ok('the map shows even though it was hidden on the phone', await pg.evaluate(() => getComputedStyle($('#map')).display !== 'none' && getComputedStyle($('#mapToggle')).display === 'none'));
  ok('dock over the middle of the map', Math.abs((dock.l + dock.r) / 2 - m.w / 2) < 4 && dock.r < m.r);
  await pg.screenshot({path: OUT + '/explore-layout.png'});

  // scrolling the list leaves the map put
  await pg.mouse.move(950, 400); await pg.mouse.wheel(0, 900); await pg.waitForTimeout(300);
  m = await box('#map'); ok('scrolling the list leaves the map in place', m.t === 0 && await pg.evaluate(() => scrollY > 100));
  // a card's Map button doesn't scroll the list away
  const y0 = await pg.evaluate(() => scrollY);
  await pg.evaluate(() => { const it = [...state.items.values()].find(i => i.lat != null && !i.chain); showOnMap(it); }); await pg.waitForTimeout(800);
  ok('Map on a card leaves the list where it was', Math.abs(await pg.evaluate(() => scrollY) - y0) < 5);
  await pg.evaluate(() => scrollTo(0, 0)); await pg.waitForTimeout(200);

  // card hover lifts its pin; pin hover outlines its card
  const key = await pg.$eval('#listWrap article[data-key]', a => a.dataset.key);
  await pg.hover(`#listWrap article[data-key="${key}"] h3`); await pg.waitForTimeout(150);
  ok('a card under the pointer lifts its pin', await pg.evaluate(k => { const p = M.pins.get(k); return !!(p && p.getElement() && p.getElement().classList.contains('pin-hl')); }, key));
  await pg.evaluate(() => M.map.setZoom(18, {animate: false})); await pg.waitForTimeout(400);
  const pk = await pg.evaluate(() => { for(const [k, p] of M.pins){ const e = p.getElement && p.getElement(); if(e){ const r = e.getBoundingClientRect(); if(r.left > 20 && r.right < innerWidth - 560 && r.top > 80 && r.bottom < 640) return {k, x: r.left + r.width / 2, y: r.top + r.height / 2}; } } return null; });
  if(pk){ await pg.mouse.move(pk.x, pk.y); await pg.waitForTimeout(150); }
  ok('a pin under the pointer outlines its card', !!pk && await pg.evaluate(k => document.querySelector(`#listWrap article[data-key="${CSS.escape(k)}"]`).classList.contains('hl'), pk.k));

  // Search this area
  await pg.evaluate(() => { M.map.closePopup(); M.map.setView([34.1425, -118.2551], 16, {animate: false}); }); await pg.waitForTimeout(300);
  ok('no Search this area while the map shows the searched spot', await pg.$eval('#areaSearch', e => e.hidden));
  await pg.mouse.move(300, 400); await pg.mouse.down(); await pg.mouse.move(40, 420, {steps: 8}); await pg.mouse.up(); await pg.waitForTimeout(1200);
  ok('moving the map away shows Search this area', await pg.$eval('#areaSearch', e => !e.hidden && e.getBoundingClientRect().width > 50));
  const c = await pg.evaluate(() => M.map.getCenter()); geoAsks = [];
  await pg.click('#areaSearch', {timeout: 3000}).catch(() => {}); await pg.waitForTimeout(2500);
  const s = await pg.evaluate(() => ({pos: state.pos, hidden: $('#areaSearch').hidden, lib: JSON.parse(localStorage.getItem('wander.places') || '[]').map(e => e.name + ' [' + e.kinds + ']')}));
  console.log('searched:', JSON.stringify(s), geoAsks.slice(0, 2));
  ok('it searches the map centre', Math.abs(s.pos.lat - c.lat) < 1e-6 && Math.abs(s.pos.lon - c.lng) < 1e-6 && geoAsks.length > 0 && s.hidden);
  ok('and records it in Places as searched', s.lib.some(x => /searched/.test(x)));

  // Settings over the list column
  await pg.click('#settingsBtn'); await pg.waitForTimeout(400);
  const sh = await box('#settings .sheet-body'); m = await box('#map');
  ok('Settings opens over the list column', sh.l >= m.r - 2 && sh.w > 380);
  await pg.evaluate(() => { $('#settings').open = false; });

  // iPad turned upright: the phone layout; back sideways: the explore layout
  await pg.setViewportSize({width: 820, height: 1180}); await pg.waitForTimeout(500);
  m = await box('#mapWrap'); list = await box('#listWrap');
  ok('upright: phone layout (map row above the list, full width)', !(await pg.evaluate(() => document.documentElement.classList.contains('wide'))) && m.w >= 740 && list.t >= m.b - 2 && await pg.$eval('#areaSearch', e => e.hidden));
  ok('upright: the map stays hidden as chosen on the phone', await pg.evaluate(() => $('#mapWrap').classList.contains('collapsed')));
  await pg.screenshot({path: OUT + '/explore-upright.png'});
  await pg.setViewportSize({width: 1366, height: 1024}); await pg.waitForTimeout(500);
  m = await box('#mapWrap'); const mm = await box('#map'); ok('sideways again (iPad Pro): explore layout', await pg.evaluate(() => document.documentElement.classList.contains('wide')) && m.h === 1024 && mm.w > 800 && mm.h > 850);

  // a phone is unchanged
  const ph = await b.newPage({viewport: {width: 390, height: 844}}); await ph.route(/^https?:\/\//, r => r.abort());
  await ph.goto('file://' + require('path').resolve(__dirname, '..') + '/index.html'); await ph.waitForTimeout(300);
  ok('a phone keeps the phone layout', !(await ph.evaluate(() => document.documentElement.classList.contains('wide'))));
  console.log(fails ? 'FAIL' : 'PASS'); console.log('errors', errs); await b.close(); process.exit(fails ? 1 : 0);
})();
