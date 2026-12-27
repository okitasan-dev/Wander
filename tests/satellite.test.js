// Satellite tiles (3.85.0), simulated Esri: a sharp screen gets the next level's images at half size, an ordinary screen its own
// level; close-ups up to level 20; where Esri has none, the right part of the wider image shows instead; labels stay; leaving
// for the street map at level 20 steps back to 19. With the service worker: tiles saved in readable (CORS) form, a missing one
// never saved, and a tile saved by an older version still shows with no connection.
const {ROOT} = require('./paths');
const {chromium} = require('playwright'); const zlib = require('zlib');
// a solid 2x2-quadrant picture: red, green / blue, white, so an enlarged part tells which quarter it is
function png(){ const crcT = [...Array(256)].map((_, n) => { for(let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = b => { let c = ~0; for(const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (~c) >>> 0; };
  const ch = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(d.length); c.writeUInt32BE(crc(b)); return Buffer.concat([l, b, c]); };
  const N = 256, h = Buffer.alloc(13); h.writeUInt32BE(N, 0); h.writeUInt32BE(N, 4); h[8] = 8; h[9] = 2; const raw = Buffer.alloc(N * (N * 3 + 1));
  for(let y = 0; y < N; y++) for(let x = 0; x < N; x++) raw.set([[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 255]][(y >= 128) * 2 + (x >= 128)], y * (N * 3 + 1) + 1 + x * 3);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch('IHDR', h), ch('IDAT', zlib.deflateSync(raw)), ch('IEND', Buffer.alloc(0))]); }
const PIC = png(); let fails = 0; const ok = (t, c, x = '') => { console.log((c ? 'ok   ' : 'FAIL ') + t, c ? '' : x); if(!c) fails++; };
const zOf = u => +/tile\/(\d+)/.exec(u)[1];
(async () => {
  const b = await chromium.launch(); const errs = [];
  const open = async (dpr, max) => {
    const pg = await b.newPage({viewport: {width: 390, height: 700}, deviceScaleFactor: dpr}); pg.on('pageerror', e => errs.push(e.message)); pg.asked = [];
    await pg.route(/^https?:\/\//, r => { const u = r.request().url();
      if(/World_Imagery/.test(u)){ pg.asked.push(u); return zOf(u) > max ? r.fulfill({status: 404, body: 'none'}) : r.fulfill({status: 200, contentType: 'image/png', body: PIC}); }
      return r.abort(); });
    await pg.goto('file://' + ROOT + '/index.html');
    await pg.evaluate(() => { state.pos = {lat: 34.18172, lon: -118.31143}; state.manual = true; state.loading = false; state.lastLoadTime = Date.now(); render(); });
    await pg.waitForTimeout(700); return pg; };
  const at = async (pg, z) => { pg.asked.length = 0; await pg.evaluate(z => M.map.setView(M.map.getCenter(), z, {animate: false}), z); await pg.waitForTimeout(900);
    return pg.evaluate(() => { const l = M.base[0], ts = Object.values(l._tiles).filter(t => t.current);
      return {n: ts.length, loaded: ts.every(t => t.loaded && t.el.firstChild && t.el.firstChild.naturalWidth > 0), size: ts[0].el.style.width, z: M.map.getZoom(),
        levels: [...new Set(ts.map(t => +/tile\/(\d+)/.exec(t.el.firstChild.src)[1]))],
        right: ts.every(t => { const i = t.el.firstChild, m = /tile\/(\d+)\/(\d+)\/(\d+)/.exec(i.src), up = l._getZoomForUrl() - m[1], n = 2 ** up;
          const w = M.map.options.crs.wrapLng, x = ((t.coords.x % 2 ** (+m[1] + up)) + 2 ** (+m[1] + up)) % 2 ** (+m[1] + up), b = t.el.getBoundingClientRect(), k = i.getBoundingClientRect();
          return Math.abs(k.width - b.width * n) < 1 && +m[3] === x >> up && +m[2] === t.coords.y >> up && Math.abs((b.left - k.left) - (x % n) * b.width) < 1 && Math.abs((b.top - k.top) - (t.coords.y % n) * b.height) < 1; })}; }); };
  const sharp = await open(3, 20);
  let r = await at(sharp, 16); ok('sharp screen, zoom 16: level 17 images at 128 px', r.loaded && r.levels.join() === '17' && r.size === '128px' && r.right, JSON.stringify(r));
  r = await at(sharp, 19); ok('zoom 19: level 20', r.loaded && r.levels.join() === '20', JSON.stringify(r));
  r = await at(sharp, 20); ok('zoom 20 allowed, never asks past level 20', r.loaded && r.z === 20 && r.levels.join() === '20' && sharp.asked.every(u => zOf(u) <= 20), JSON.stringify(r));
  await sharp.evaluate(() => setLayer('street')); await sharp.waitForTimeout(600);
  ok('to the street map at zoom 20: back to 19', await sharp.evaluate(() => M.map.getZoom()) === 19);
  const rural = await open(3, 18);
  r = await at(rural, 17); ok('no close-ups: zoom 17 still sharp', r.loaded && r.levels.join() === '18' && r.right, JSON.stringify(r));
  r = await at(rural, 19); ok('zoom 19: the right part of level 18, no gaps', r.loaded && r.levels.join() === '18' && r.right, JSON.stringify(r));
  await rural.evaluate(async () => { for(const z of [15, 19, 16, 18]){ M.map.setZoom(z); await new Promise(r => setTimeout(r, 120)); } }); await rural.waitForTimeout(1200);
  ok('quick zooming leaves no unfinished or stray tiles', await rural.evaluate(() => Object.values(M.base[0]._tiles).every(t => t.current && t.loaded) && document.querySelectorAll('.sat-tile').length === Object.keys(M.base[0]._tiles).length));
  // 3.87.1: no light lines between the squares, at a whole zoom and part-way through one (all-dark pictures; anything light is a gap)
  const sp = await b.newPage({viewport: {width: 393, height: 700}, deviceScaleFactor: 3}); sp.on('pageerror', e => errs.push(e.message));
  const DARK = Buffer.from((await sp.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#203020'; x.fillRect(0, 0, 256, 256); return c.toDataURL(); })).split(',')[1], 'base64');
  await sp.route(/^https?:\/\//, q => /World_Imagery/.test(q.request().url()) ? q.fulfill({contentType: 'image/png', body: DARK}) : q.abort());
  await sp.goto('file://' + ROOT + '/index.html');
  await sp.addStyleTag({content: '.leaflet-map-pane>*:not(.leaflet-tile-pane),.leaflet-map-pane>*:not(.leaflet-tile-pane) *,.leaflet-control-container,#mapWrap>*:not(#map){visibility:hidden!important}'});
  await sp.evaluate(() => { state.pos = {lat: 34.18172, lon: -118.31143}; state.manual = true; state.loading = false; state.lastLoadTime = Date.now(); render(); setLayer('sat'); $('#map').style.background = '#fff'; }); await sp.waitForTimeout(1000);
  for(const f of [0, .33, .5]){
    await sp.evaluate(f => { M.map._move(M.map.getCenter(), 16 + f, {pinch: true, round: false}); document.querySelector('.leaflet-map-pane').style.marginLeft = f * .7 + 'px'; }, f); await sp.waitForTimeout(250);
    const box = await sp.locator('#map').boundingBox(), shot = (await sp.screenshot({clip: {x: 0, y: box.y + 70, width: 300, height: box.height - 120}})).toString('base64');
    const light = await sp.evaluate(async s => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data; let n = 0; for(let k = 0; k < d.length; k += 4) if(d[k] > 45) n++; return n; }, shot);
    ok(`no lines between the squares at zoom 16 + ${f}`, light === 0, light + ' light pixels'); }
  await sp.close();
  const plain = await open(1, 20);
  r = await at(plain, 16); ok('ordinary screen: level 16 at 256 px', r.loaded && r.levels.join() === '16' && r.size === '256px' && r.right, JSON.stringify(r));
  // Low data (3.86.0): the ordinary size on a sharp screen, switched at once, smaller photos, remembered
  const low = await open(3, 18); await at(low, 16);
  const set = v => low.evaluate(v => { $('#settings').open = true; $('#setMain').open = true; const c = $('#optLow'), was = c.checked; if(was !== v) c.click(); setSummary(); return {was, sum: $('#setSum').textContent}; }, v);
  const T960 = 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/330px-X.jpg', big = () => low.evaluate(u => [bigThumb(u), docPhotos({items: [{thumb: u}]})[1]].map(x => x.match(/(\d+)px/)[1]).join(), T960);
  ok('Low data is off at first: 960 px photos', await big() === '960,960');
  low.asked.length = 0; let st = await set(true); await low.waitForTimeout(900);
  ok('switched on: the map changes at once to level 16', !st.was && low.asked.length > 0 && low.asked.every(u => zOf(u) === 16), low.asked.join());
  ok('the summary says so; photos at 500 px', /low data/.test(st.sum) && await big() === '500,960', st.sum);
  r = await at(low, 20); ok('close zooms still filled from the wider image', r.loaded && r.levels.join() === '18' && r.right, JSON.stringify(r));
  await low.screenshot({path: require('./paths').OUT + '/low-data.png'});
  await low.reload(); ok('remembered', await low.evaluate(() => $('#optLow').checked && lowData()));
  await low.evaluate(() => { state.pos = {lat: 34.18172, lon: -118.31143}; state.manual = true; state.loading = false; state.lastLoadTime = Date.now(); render(); }); await low.waitForTimeout(500);
  st = await set(false); r = await at(low, 16); ok('switched off: sharp again', r.levels.join() === '17' && !/low data/.test(st.sum), JSON.stringify(r));
  await low.close();
  await Promise.all([sharp, rural, plain].map(p => p.close()));

  // The service worker's rules, run on their own with a stand-in cache and network
  const src = require('fs').readFileSync(ROOT + '/sw.js', 'utf8'); const cut = (a, z) => src.slice(src.indexOf(a), src.indexOf(z));
  const saved = new Map(); let net = 'on';
  const caches = {match: async q => saved.get(q.url || q), open: async () => ({put: async (q, res) => saved.set(q.url, res), keys: async () => []})};
  const fetch = async (q, o = {}) => { if(net === 'off') throw new Error('offline'); const u = q.url || q;
    if(zOf(u) > 19){ if(o.mode === 'cors') throw new Error('no CORS header on a 404'); return {type: 'opaque', ok: false}; }
    return {type: o.mode === 'cors' ? 'cors' : 'opaque', ok: o.mode === 'cors', clone(){ return this; }}; };
  const cacheFirst = new Function('caches', 'fetch', 'LIMITS', 'SAVED', 'Response', cut('async function trim', 'async function networkFirst') + cut('const CORS_OK', '// Shown only if a page') + 'return cacheFirst;')(caches, fetch, {}, 's', {error: () => ({type: 'error'})});
  const T = (z, q = '?blankTile=false') => ({url: `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/5/6${q}`, mode: 'no-cors'});
  await cacheFirst('t', T(19)); await new Promise(r => setTimeout(r, 20)); ok('a satellite tile is saved in readable form', (saved.get(T(19).url) || {}).type === 'cors');
  await cacheFirst('t', T(20)); await new Promise(r => setTimeout(r, 20)); ok('"no image this close" is never saved', !saved.has(T(20).url));
  saved.set(T(18, '').url, {type: 'old'}); net = 'off';
  ok('no connection: a tile saved by an older version still answers', (await cacheFirst('t', T(18))).type === 'old');
  ok('no connection and nothing saved: an error, so the wider one is tried', (await cacheFirst('t', T(17))).type === 'error');
  console.log(fails ? 'FAIL' : 'PASS', 'errors', errs); await b.close(); process.exit(fails || errs.length ? 1 : 0);
})();
