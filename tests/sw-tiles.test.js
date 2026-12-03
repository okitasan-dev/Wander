// Service worker on: map tiles from hosts that allow CORS (OpenStreetMap, Macrostrat) are saved in CORS form, which Chrome counts
// at their real size, not as opaque answers it counts as ~7 MB each; the tiles still show; the old v1 tile and photo caches are
// deleted. Live OpenStreetMap and Macrostrat tiles.
const {chromium} = require('playwright');
(async () => {
  const srv = await require('./serve.js')(8782);
  const b = await chromium.launch(); const ctx = await b.newContext({viewport: {width: 390, height: 844}}); const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://localhost:8782/index.html');
  await pg.evaluate(async () => { const c = await caches.open('wander-tiles-v1'); await c.put('https://tile.openstreetmap.org/old.png', new Response('x')); await caches.open('wander-img-v1'); });
  await pg.evaluate(() => navigator.serviceWorker.ready); await pg.reload(); await pg.waitForFunction(() => navigator.serviceWorker.controller, null, {timeout: 30000});
  const URLS = ['https://tile.openstreetmap.org/16/11233/26147.png', 'https://tiles.macrostrat.org/carto/12/702/1634.png'];
  const shown = await pg.evaluate(async U => Promise.all(U.map(u => new Promise(res => { const i = new Image(); i.onload = () => res(i.naturalWidth); i.onerror = () => res(0); i.src = u; document.body.append(i); }))), URLS);
  await pg.waitForTimeout(1500);
  const r = await pg.evaluate(async U => { const c = await caches.open('wander-tiles-v2'), out = [];
    for(const u of U){ const m = await c.match(u, {ignoreVary: true}); out.push(m ? m.type : 'not saved'); }
    return {types: out, names: await caches.keys()}; }, URLS);
  let fails = 0; const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; };
  console.log(JSON.stringify({shown, ...r}));
  ok('both tiles show', shown.every(w => w > 0));
  ok('both are saved in CORS form, not opaque', r.types.every(t => t === 'cors'));
  ok('the old tile and photo caches are gone', !r.names.includes('wander-tiles-v1') && !r.names.includes('wander-img-v1'));
  // a second view of the same tile comes from the saved copy, with the network cut
  await ctx.setOffline(true); await pg.route(/tile\.openstreetmap\.org/, rt => rt.abort());
  const again = await pg.evaluate(u => new Promise(res => { const i = new Image(); i.onload = () => res(i.naturalWidth); i.onerror = () => res(0); i.src = u; }), URLS[0]);
  ok('the saved tile shows again from the saved copy', again > 0);
  console.log(fails ? 'FAIL' : 'PASS', 'errors', errs);
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
