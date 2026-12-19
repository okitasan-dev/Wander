// The Explore layout (3.55.0, after onX Backcountry on iPad): on an iPad either way up (or a computer) the map fills the screen and
// the list floats in a panel down the left that scrolls itself, with the dock under it at the bottom left; the map keeps what you're
// looking at in the part the panel leaves free; 3.56.0: the panel is a sheet with a handle: swiped down it stops half way or as a strip
// above the dock, up it rises, a tap collapses or fully expands it; tapping a pin brings it up at its card; Search this area, hover highlights, Settings over the panel;
// a phone keeps the phone layout.
const {OUT} = require('./paths');
const {chromium} = require('playwright');
const J = (r, body) => r.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)});
const P = (id, title, q, lat, lon) => ({pageid: id, title, extract: `${title} is a historic place (stand-in text for the test, long enough to fill a card).`,
  fullurl: 'https://en.wikipedia.org/wiki/' + encodeURIComponent(title.replace(/ /g, '_')), coordinates: [{lat, lon}], pageprops: {wikibase_item: q}});
const GEO = ['Alex Theatre', 'Glendale Central Library', 'Brand Library', 'Casa Adobe de San Rafael', 'Forest Lawn', 'Glendale City Hall', 'Masonic Temple', 'Rockhaven Sanitarium']
  .map((t, i) => P(i + 1, t, 'Q99000' + i, 34.1425 + (i % 3 - 1) * .002, -118.2551 + (Math.floor(i / 3) - 1) * .002));
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({viewport: {width: 1180, height: 820}, serviceWorkers: 'block', hasTouch: true});   // an iPad Air held sideways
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
  const box = s => pg.$eval(s, e => { const r = e.getBoundingClientRect(); return {l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height)}; });
  const posX = () => pg.evaluate(() => Math.round(M.map.latLngToContainerPoint([state.pos.lat, state.pos.lon]).x));
  const cdp = await ctx.newCDPSession(pg);

  ok('welcome screen centred before there is a map', await pg.evaluate(() => { const m = document.querySelector('main').getBoundingClientRect(); return document.documentElement.classList.contains('wide') && Math.abs((m.left + m.right) / 2 - innerWidth / 2) < 30; }));
  await pg.evaluate(() => setManual(34.1425, -118.2551));
  await pg.waitForFunction(() => document.querySelectorAll('#listWrap article[data-key]').length >= 8, null, {timeout: 20000}).catch(() => {});
  await pg.waitForTimeout(1500);
  const layout = async label => {
    const W = await pg.evaluate(() => innerWidth), H = await pg.evaluate(() => innerHeight);
    const wrap = await box('#mapWrap'), pan = await box('main'), dock = await box('.dock'), lg = await box('.legend');
    console.log(label, 'panel', JSON.stringify(pan), 'dock', JSON.stringify(dock), 'legend', JSON.stringify(lg));
    ok(label + ': the map fills the screen', wrap.l === 0 && wrap.t === 0 && wrap.w === W && wrap.h === H && (await box('#map')).h === H);
    ok(label + ': the list is a panel down the left that scrolls itself', pan.l === 12 && pan.t <= 14 && pan.w >= 340 && pan.w <= 460 && await pg.evaluate(() => { const m = document.querySelector('main'); return getComputedStyle(m).overflowY === 'auto' && m.scrollHeight > m.clientHeight && m.contains($('#listWrap')) && !m.contains($('#mapWrap')) && m.contains(document.querySelector('footer')); }));
    ok(label + ': the dock sits under it at the bottom left', Math.abs(dock.l - 12) <= 2 && Math.abs(dock.w - pan.w) <= 2 && dock.t >= pan.b - 2 && dock.b <= H);
    ok(label + ': the Go box and filters float over the map beside the panel', lg.l > pan.r && lg.t < 40);
    await pg.evaluate(() => setStatus('<span class="spin"></span>Loading'));
    const busy = await box("#status");
    ok(label + ": loading circle clears search and the panel", busy.h > 0 && busy.r + 8 <= lg.l && Math.abs(busy.t + busy.b - lg.t - lg.b) <= 4 && lg.r <= W && busy.l > pan.r && busy.b < H);
    await pg.evaluate(() => setStatus(""));
    const sh = await pg.evaluate(() => (document.querySelector('main').getBoundingClientRect().right + 12) / 2);
    ok(label + ': the searched spot sits in the middle of the free part of the map', Math.abs(await posX() - (W / 2 + sh)) < 6);
  };
  const dropdowns = async () => {
    const bar = await box('.legend'), panel = await box('main');
    for(const [button, sheet] of [['.lg-filtbtn','#filter'], ['[data-tool="then"]','#histSheet']]){
      const btn = await box(button);
      await pg.click(button);
      const menu = await box(sheet + ' .sheet-body');
      ok(sheet + ' drops below its button and clears the list', menu.t > bar.b && menu.t < bar.b + 20 &&
        menu.l > panel.r && menu.l <= btn.l && menu.r >= btn.r && menu.b < pg.viewportSize().height);
      if(sheet === "#filter") await pg.mouse.click(pg.viewportSize().width - 12, 180);
      else await pg.keyboard.press("Escape");
      ok(sheet + " closes", !(await pg.locator(sheet).evaluate(el => el.open)));
    }
  };
  await layout('sideways');
  await dropdowns();
  ok('the map shows even though it was hidden on the phone', await pg.evaluate(() => !$('#mapWrap').classList.contains('collapsed') && getComputedStyle($('#mapToggle')).display === 'none'));
  await pg.screenshot({path: OUT + '/explore-layout.png'});

  // the panel scrolls, not the page
  await pg.mouse.move(200, 400); await pg.mouse.wheel(0, 900); await pg.waitForTimeout(300);
  const st = await pg.evaluate(() => document.querySelector('main').scrollTop);
  ok('scrolling the list scrolls the panel; the page and map stay', st > 100 && await pg.evaluate(() => scrollY === 0) && (await box('#mapWrap')).t === 0);
  // a card's Map button: the list stays, the popup stays open, the place in the free part
  await pg.evaluate(() => { const it = [...state.items.values()].find(i => i.lat != null && !i.chain); window._it = it.key; showOnMap(it); }); await pg.waitForTimeout(900);
  ok('Map on a card leaves the list where it was and opens the pin', Math.abs(await pg.evaluate(() => document.querySelector('main').scrollTop) - st) < 5 && await pg.evaluate(() => !!document.querySelector('.leaflet-popup')));
  ok('and puts the place in the free part of the map', await pg.evaluate(() => { const it = state.items.get(window._it), x = M.map.latLngToContainerPoint([it.lat, it.lon]).x; return x > document.querySelector('main').getBoundingClientRect().right; }));
  await pg.evaluate(() => { M.map.closePopup(); document.querySelector('main').scrollTop = 0; }); await pg.waitForTimeout(200);

  // the sheet: a handle at the top; swipe down to lower it, up to raise it
  const vc = await pg.evaluate(() => { const c = exploreLayout.visibleCentre(); window._vc = c; return Math.round(M.map.latLngToContainerPoint(c).x); });
  const vx = () => pg.evaluate(() => Math.round(M.map.latLngToContainerPoint(window._vc).x));
  const where = () => pg.evaluate(() => exploreLayout.panel);
  const vswipe = async (x, y0, y1) => { await cdp.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x, y: y0}]});
    for(let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', {type: 'touchMove', touchPoints: [{x, y: y0 + (y1 - y0) * i / 8}]});
    await cdp.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []}); await pg.waitForTimeout(600); };
  let gb = await box('#panelGrab'), pan0 = await box('main');
  ok('the panel has a handle at its top', gb.t - pan0.t < 4 && gb.h >= 20 && gb.w >= pan0.w - 2 && await pg.$eval('#panelGrab .pg-bar', e => e.getBoundingClientRect().width >= 30));
  const H = await pg.evaluate(() => innerHeight), mid = gb.l + gb.w / 2;
  await vswipe(mid, gb.t + 10, gb.t + 120);
  ok('a short swipe down on the handle lowers it half way', await where() === 'half' && Math.abs((await box('main')).t - H / 2) < 4);
  ok('the dock stays put', (await box('.dock')).l <= 14 && (await box('.dock')).b <= H);
  gb = await box('#panelGrab'); await vswipe(mid, gb.t + 10, H - 20);
  pan0 = await box('main');
  ok('swiped down further it is a strip above the dock, saying how many places', await where() === 'peek' && pan0.h < 70 && pan0.b <= (await box('.dock')).t + 2 && await pg.$eval('#panelGrab .pg-t', e => getComputedStyle(e).display !== 'none' && /8 places/.test(e.textContent)));
  ok('the map shifts so the same spot stays in the middle', Math.abs(await vx() - 590) < 6 && vc - 590 > 100);
  await pg.screenshot({path: OUT + '/explore-layout-off.png'});
  gb = await box('#panelGrab'); await vswipe(mid, gb.t + 10, 20);
  ok('a long swipe up brings it back to the top', await where() === 'full' && (await box('main')).t <= 14 && Math.abs(await vx() - vc) < 6);
  await pg.click('#panelGrab'); await pg.waitForTimeout(600);
  ok('a tap (or click) on the handle lowers it', await where() === 'peek');
  await pg.click('#panelGrab'); await pg.waitForTimeout(600);
  ok('a tap on the strip fully expands it', await where() === 'full');
  gb = await box('#panelGrab'); await vswipe(mid, gb.t + 10, gb.t + 120);
  await vswipe(200, 600, 300);
  ok('a push up on the half-way list raises it', await where() === 'full');
  await pg.evaluate(() => document.querySelector('main').scrollTop = 300);
  await vswipe(200, 300, 500);
  ok('a pull down on a scrolled list only scrolls it', await where() === 'full');
  await pg.evaluate(() => document.querySelector('main').scrollTop = 0);
  await vswipe(200, 300, 520);
  ok('a pull down at the top of the list lowers it', await where() === 'half');

  await pg.tap('#panelGrab'); await pg.waitForTimeout(600);
  ok('a tap on the halfway list fully expands it', await where() === 'full');
  // tapping a pin opens the panel at its card
  await pg.click('#panelGrab'); await pg.waitForTimeout(600);
  await pg.evaluate(() => M.map.setView([34.1425, -118.2551], 17, {animate: false})); await pg.waitForTimeout(500);
  const pk = await pg.evaluate(() => { const ks = [...document.querySelectorAll('#listWrap article[data-key]')].map(a => a.dataset.key);
    for(const k of ks.slice().reverse()){ const p = M.pins.get(k), e = p && p.getElement && p.getElement(); if(e){ const r = e.getBoundingClientRect(); if(r.left > 40 && r.right < innerWidth - 80 && r.top > 120 && r.bottom < innerHeight - 120) return {k, x: r.left + r.width / 2, y: r.top + r.height / 2}; } } return null; });
  if(pk) await pg.mouse.click(pk.x, pk.y); await pg.waitForTimeout(1200);
  ok('tapping a pin brings the strip up half way at its card, with no popup', !!pk && await pg.evaluate(k => { const a = document.querySelector(`#listWrap article[data-key="${CSS.escape(k)}"]`), r = a.getBoundingClientRect(), m = document.querySelector('main').getBoundingClientRect();
    return document.documentElement.classList.contains('panel-half') && r.top >= m.top - 2 && r.bottom <= m.bottom + 40 && !document.querySelector('.leaflet-popup'); }, pk.k));

  await pg.evaluate(() => exploreLayout.open('full')); await pg.waitForTimeout(500);
  // card hover lifts its pin; pin hover outlines its card
  const key = await pg.$eval('#listWrap article[data-key]', a => a.dataset.key);
  await pg.evaluate(() => document.querySelector('main').scrollTop = 0);
  await pg.hover(`#listWrap article[data-key="${key}"] h3`); await pg.waitForTimeout(150);
  ok('a card under the pointer lifts its pin', await pg.evaluate(k => { const p = M.pins.get(k); return !!(p && p.getElement() && p.getElement().classList.contains('pin-hl')); }, key));
  const pk2 = await pg.evaluate(() => { const L0 = document.querySelector('main').getBoundingClientRect().right + 10; for(const [k, p] of M.pins){ const e = p.getElement && p.getElement(); if(e){ const r = e.getBoundingClientRect(); if(r.left > L0 && r.right < innerWidth - 80 && r.top > 120 && r.bottom < innerHeight - 120 && (document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) || document.body).closest('.leaflet-marker-icon') === e) return {k, x: r.left + r.width / 2, y: r.top + r.height / 2}; } } return null; });
  if(pk2){ await pg.mouse.move(pk2.x, pk2.y); await pg.waitForTimeout(150); }
  ok('a pin under the pointer outlines its card', !!pk2 && await pg.evaluate(k => document.querySelector(`#listWrap article[data-key="${CSS.escape(k)}"]`).classList.contains('hl'), pk2.k));

  // Search this area
  await pg.evaluate(() => { M.map.closePopup(); M.map.setView(exploreLayout.centreAt([34.1425, -118.2551], 16), 16, {animate: false}); }); await pg.waitForTimeout(300);
  ok('no Search this area while the map shows the searched spot', await pg.$eval('#areaSearch', e => e.hidden));
  await pg.mouse.move(900, 400); await pg.mouse.down(); await pg.mouse.move(600, 420, {steps: 8}); await pg.mouse.up(); await pg.waitForTimeout(1200);
  const asb = await box('#areaSearch'), panR = (await box('main')).r;
  ok('moving the map away shows Search this area over the free part', await pg.$eval('#areaSearch', e => !e.hidden) && asb.l > panR && asb.t > 40);
  const original = await pg.evaluate(() => state.pos);
  // Exercise an uncached search even when the default two-mile circle covers this pan.
  await pg.evaluate(() => footprints.clear());
  const c = await pg.evaluate(() => exploreLayout.visibleCentre()); geoAsks = [];
  await pg.click('#areaSearch', {timeout: 3000}).catch(() => {}); await pg.waitForTimeout(2500);
  const s = await pg.evaluate(() => ({centre: mapScan?.centre, pos: state.pos, hidden: $('#areaSearch').hidden, lib: JSON.parse(localStorage.getItem('wander.places') || '[]').map(e => e.name + ' [' + e.kinds + ']')}));
  ok('it searches the middle of the free part of the map', Math.abs(s.centre?.lat - c.lat) < 1e-6 && Math.abs(s.centre?.lon - c.lng) < 1e-6 && geoAsks.length > 0 && s.hidden);
  ok('and records it in Places as searched', s.lib.some(x => /searched/.test(x)));
  ok('the selected spot stays put', s.pos.lat === original.lat && s.pos.lon === original.lon);
  await pg.click('#recenterBtn'); await pg.waitForFunction(() => !state.loading && !mapScan);

  // Settings over the panel
  await pg.click('#settingsBtn'); await pg.waitForTimeout(400);
  const sh = await box('#settings .sheet-body');
  ok('Settings opens over the panel, the map in view', sh.l <= 14 && sh.w < 480 && sh.w > 330);
  await pg.evaluate(() => { $('#settings').open = false; });

  // iPad turned upright: the same layout, a narrower panel
  await pg.setViewportSize({width: 820, height: 1180}); await pg.waitForTimeout(700);
  await pg.evaluate(() => M.map.setView(exploreLayout.centreAt([state.pos.lat, state.pos.lon]), M.map.getZoom(), {animate: false}));
  await layout('upright');
  await dropdowns();
  await pg.screenshot({path: OUT + '/explore-layout-upright.png'});
  await pg.setViewportSize({width: 1366, height: 1024}); await pg.waitForTimeout(700);
  const bar = await box('.legend');
  ok('search centered in the window', Math.abs(bar.l + bar.r - 1366) <= 2);
  await dropdowns();
  ok('an iPad Pro sideways: the explore layout', (await box('#mapWrap')).h === 1024 && (await box('main')).l === 12);
  // a phone: unchanged
  const ph = await b.newPage({viewport: {width: 390, height: 844}}); await ph.goto('file://' + require('path').resolve(__dirname, '..') + '/index.html'); await ph.waitForTimeout(400);
  ok('a phone keeps the phone layout', await ph.evaluate(() => !document.documentElement.classList.contains('wide')));
  await ph.setViewportSize({width: 844, height: 390}); await ph.waitForTimeout(300);
  ok('a phone on its side too', await ph.evaluate(() => !document.documentElement.classList.contains('wide')));
  console.log(fails ? `FAIL ${fails}` : 'PASS', 'errors', JSON.stringify(errs));
  await b.close();
})();
