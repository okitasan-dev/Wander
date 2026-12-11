// One-finger map gestures like Google Maps (3.53.0): a double tap zooms in a step around the tap; a double tap held and dragged
// zooms smoothly (down in, up out) and snaps to a whole step; a pan then a tap isn't a double tap; a held double tap drops no pin;
// a one-finger pan still pans; a mouse double-click still zooms in once. Touch comes from Chromium's touch emulation.
const {chromium} = require('playwright');
const J = (r, body) => r.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)});
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true, serviceWorkers: 'block'});
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/^https?:\/\//, r => { const h = new URL(r.request().url()).hostname;
    if(/cdnjs/.test(h)) return r.continue();
    if(h === 'query.wikidata.org') return J(r, {results: {bindings: []}});
    if(h === 'nominatim.openstreetmap.org') return J(r, {name: 'Burbank', address: {city: 'Burbank', country: 'United States', country_code: 'us'}});
    if(/wikipedia/.test(h)) return J(r, {query: {pages: []}});
    return r.abort(); });
  await pg.goto('file://' + require('path').resolve(__dirname, '..') + '/index.html'); await pg.evaluate(() => localStorage.clear()); await pg.reload(); await pg.waitForTimeout(400);
  let fails = 0; const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; };
  await pg.evaluate(() => setManual(34.18, -118.31)); await pg.waitForTimeout(2000);
  const r = await pg.$eval('#map', e => { const b = e.getBoundingClientRect(); return {x: b.x, y: b.y, w: b.width, h: b.height}; });
  const at = {x: r.x + r.w * .3, y: r.y + r.h * .3};   // clear of the You-are-here dot in the middle
  const cdp = await ctx.newCDPSession(pg);
  const T = (type, x, y) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints: type === 'touchEnd' ? [] : [{x, y}]});
  const tap = async (x, y) => { await T('touchStart', x, y); await T('touchEnd'); };
  const st = () => pg.evaluate(() => ({z: M.map.getZoom(), c: M.map.getCenter(), drag: M.map.dragging.enabled(), pin: !!M.drop}));
  const llAt = (x, y) => pg.evaluate(([x, y]) => { const b = M.map.getContainer().getBoundingClientRect(); return M.map.containerPointToLatLng([x - b.left, y - b.top]); }, [x, y]);
  const reset = () => pg.evaluate(() => M.map.setView([34.18, -118.31], 16, {animate: false}));
  const settle = () => pg.waitForTimeout(700);

  // double tap
  await reset(); const before = await llAt(at.x, at.y);
  await tap(at.x, at.y); await pg.waitForTimeout(100); await tap(at.x, at.y); await settle();
  let s = await st(); const after = await llAt(at.x, at.y);
  console.log('double tap:', s.z, JSON.stringify(before), JSON.stringify(after));
  ok('a double tap zooms in one step (not two)', s.z === 17);
  ok('around the tapped spot', Math.abs(before.lat - after.lat) < 2e-4 && Math.abs(before.lng - after.lng) < 2e-4);
  ok('dragging works again', s.drag);

  // while following GPS: the zoom stays on the tapped spot, not pulled back to the dot at the next fix (3.53.1)
  await reset(); await pg.evaluate(() => { M.follow = true; });
  const b2 = await llAt(at.x, at.y);
  await tap(at.x, at.y); await pg.waitForTimeout(100); await tap(at.x, at.y); await settle();
  await pg.evaluate(() => updateMap([])); await settle();
  const a2 = await llAt(at.x, at.y), f = await pg.evaluate(() => ({follow: M.follow, btn: getComputedStyle($('#recenterBtn')).display}));
  console.log('following:', JSON.stringify(f), JSON.stringify(b2), JSON.stringify(a2));
  ok('a double tap while following stops following (the recentre button shows)', !f.follow && f.btn !== 'none');
  ok('and the tapped spot stays under the finger after a GPS update', Math.abs(b2.lat - a2.lat) < 2e-4 && Math.abs(b2.lng - a2.lng) < 2e-4);

  // double tap, hold, drag down → in; up → out
  const zoomDrag = async dy => { await tap(at.x, at.y); await pg.waitForTimeout(100); await T('touchStart', at.x, at.y);
    const zs = []; for(let i = 1; i <= 12; i++){ await T('touchMove', at.x, at.y + dy * i / 12); await pg.waitForTimeout(25); if(i === 6) zs.push((await st()).z); }
    await T('touchEnd'); await settle(); return zs; };
  await reset(); let mid = await zoomDrag(340); s = await st();
  console.log('drag down 340 px:', mid, s.z);
  ok('dragging down zooms in smoothly (a fraction midway)', mid[0] > 16.3 && mid[0] < 17.3 && mid[0] % 1 !== 0);
  ok('and snaps to a whole step on release (~2 steps)', s.z === 18 && s.drag);
  await reset(); await zoomDrag(-340); s = await st(); console.log('drag up 340 px:', s.z);
  ok('dragging up zooms out', s.z === 14);
  ok('no pin dropped, map not panned away', !s.pin && Math.abs(s.c.lat - 34.18) < .05);

  // a hold in the gesture with no move: no pin
  await reset(); await tap(at.x, at.y); await pg.waitForTimeout(100); await T('touchStart', at.x, at.y); await pg.waitForTimeout(900);
  await pg.evaluate(([x, y]) => document.elementFromPoint(x, y).dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, clientX: x, clientY: y})), [at.x, at.y]);
  await T('touchEnd'); await settle(); s = await st();
  ok('a held double tap drops no pin and leaves the zoom', !s.pin && s.z === 16);

  // a one-finger pan, then a quick tap: a pan, not a zoom
  await reset(); const c0 = (await st()).c;
  await T('touchStart', at.x, at.y); for(let i = 1; i <= 8; i++){ await T('touchMove', at.x + i * 15, at.y + i * 10); await pg.waitForTimeout(16); } await T('touchEnd');
  await pg.waitForTimeout(80); await tap(at.x + 120, at.y + 80); await settle(); s = await st();
  ok('a one-finger pan still pans', Math.abs(s.c.lng - c0.lng) > 1e-4);
  ok('a pan and then a tap is not a double tap', s.z === 16);

  // two slow taps aren't a double tap
  await reset(); await tap(at.x, at.y); await pg.waitForTimeout(450); await tap(at.x, at.y); await settle();
  ok('two slow taps don\'t zoom', (await st()).z === 16);

  // a mouse double-click still zooms in once; a right-click still drops a pin
  const mctx = await b.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block'}); const mp = await mctx.newPage(); mp.on('pageerror', e => errs.push(e.message));
  await mp.route(/^https?:\/\//, rr => /cdnjs/.test(rr.request().url()) ? rr.continue() : /wikidata/.test(rr.request().url()) ? J(rr, {results: {bindings: []}}) : /nominatim/.test(rr.request().url()) ? J(rr, {name: 'Burbank', address: {city: 'Burbank', country_code: 'us'}}) : /wikipedia/.test(rr.request().url()) ? J(rr, {query: {pages: []}}) : rr.abort());
  await mp.goto('file://' + require('path').resolve(__dirname, '..') + '/index.html'); await mp.evaluate(() => { localStorage.clear(); }); await mp.reload(); await mp.waitForTimeout(400);
  await mp.evaluate(() => setManual(34.18, -118.31)); await mp.waitForTimeout(2000);
  await mp.evaluate(() => M.map.setView([34.18, -118.31], 16, {animate: false}));
  await mp.mouse.dblclick(at.x, at.y); await mp.waitForTimeout(700);
  ok('a mouse double-click zooms in once', await mp.evaluate(() => M.map.getZoom()) === 17);
  await mp.mouse.click(at.x, at.y, {button: 'right'}); await mp.waitForTimeout(300);
  ok('a right-click (long press) still drops a pin', await mp.evaluate(() => !!M.drop));
  console.log(fails ? 'FAIL' : 'PASS'); console.log('errors', errs); await b.close(); process.exit(fails ? 1 : 0);
})();
