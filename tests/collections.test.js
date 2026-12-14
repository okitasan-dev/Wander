// Phase 4 (3.69.0): personal collections are never trimmed, a failed save says so and changes nothing, stale tabs can't write
// over newer entries, backups are checked and restored all or nothing without device-only offline data, and offline saves count
// what is really stored. Synthetic data only; data services simulated; the service worker blocked (the Cache API still works).
const {chromium} = require('playwright');
const fs = require('fs');
const {OUT, FIX} = require('./paths');
const J = (r, body) => r.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)});
const C = {lat: 34.1808, lon: -118.3090};   // Burbank
const PHOTO = fs.readFileSync(FIX + '/sp2.jpg');
(async () => {
  const srv = await require('./serve.js')(8793);
  const b = await chromium.launch(); const ctx = await b.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block', acceptDownloads: true});
  // Storage failures on demand: window.__fail = {re, kind} makes localStorage.setItem throw for matching keys
  await ctx.addInitScript(() => { const orig = Storage.prototype.setItem;
    Storage.prototype.setItem = function(k, v){ const f = window.__fail; if(f && new RegExp(f.re).test(k)) throw new DOMException('refused', f.kind); return orig.call(this, k, v); }; });
  const route = r => { const u = new URL(r.request().url()), h = u.hostname;
    if(/cdnjs|fonts|localhost/.test(h)) return r.continue();
    if(h === 'upload.wikimedia.org') return /broken/.test(u.pathname) ? r.fulfill({status: 500, body: 'no'}) : r.fulfill({status: 200, contentType: 'image/jpeg', headers: {'access-control-allow-origin': '*'}, body: PHOTO});
    if(h === 'nominatim.openstreetmap.org') return J(r, u.pathname === '/search' ? [] : {name: 'Burbank', addresstype: 'city',
      address: {city: 'Burbank', state: 'California', 'ISO3166-2-lvl4': 'US-CA', country: 'United States', country_code: 'us'}, extratags: {}});
    if(h === 'query.wikidata.org') return J(r, {results: {bindings: []}});
    return r.abort(); };
  await ctx.route(/^https?:\/\//, route);
  const errs = []; let fails = 0; const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; };
  const open = async () => { const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => { pg._dialogs = [...(pg._dialogs || []), d.message()]; d.accept(); });
    await pg.goto('http://localhost:8793/index.html'); await pg.waitForTimeout(300); return pg; };
  const pg = await open();
  const cards = async p => { await p.evaluate(c => setManual(c.lat, c.lon), C); await p.waitForFunction(() => !state.loading && state.loads > 0, null, {timeout: 30000}).catch(() => {});
    await p.evaluate(c => { state.items.clear();
      for(let i = 0; i < 3; i++) state.items.set('Q' + (700 + i), {key: 'Q' + (700 + i), qid: 'Q' + (700 + i), lat: c.lat + i * .004, lon: c.lon, versions: {en: {title: ['Alpha Mill', 'Bravo Tower', 'Charlie Barn'][i], extract: 'A hall.', url: '#'}}, facts: ['Building'], factsLoaded: true, chainChecked: 2,
        thumb: `https://upload.wikimedia.org/wikipedia/commons/thumb/a/a${i}/${i === 2 ? 'broken' : 'Ok' + i}.jpg/250px-x.jpg`}); render(); }, C);
    await p.waitForTimeout(300); };
  const far = i => ({lat: 20 + i, lon: 10 + i});
  const guideRec = i => ({id: 'g' + i, mode: 'history', area: {name: 'Spot ' + i, ...far(i)}, places: [{name: 'Place ' + i, ...far(i), summary: 's', sources: []}], savedAt: 1000 + i, count: 1});
  const guideText = (name, pos, extra = {}) => JSON.stringify({wander: 1, mode: 'history', ...extra, area: {name, ...pos, summary: 'An area.'}, places: [{name: name + ' Hall', ...pos, summary: 'A hall.', confidence: 'high', located: 'GPS survey'}]});

  // ---------- 1. No silent loss: guide 21, Seen 5,001, offline area 11 ----------
  await pg.evaluate(gs => { localStorage.setItem('wander.guides', JSON.stringify(gs));
    localStorage.setItem('wander.seen', JSON.stringify(Array.from({length: 5000}, (_, i) => ({id: 's' + i, k: 'place', name: 'Seen ' + i, lat: 10, lon: 10 + i / 1000, at: 1e12 + i, mode: 'history', cat: 'bldg'})))); },
    Array.from({length: 20}, (_, i) => guideRec(i)));
  await pg.reload(); await pg.waitForTimeout(300);
  await pg.evaluate(t => importGuide(t), guideText('Spot Twenty-one', far(40)));
  await pg.evaluate(() => seenCommit(list => list.push({id: 's5000', k: 'place', name: 'Seen 5000', lat: 11, lon: 11, at: Date.now(), mode: 'history', cat: 'bldg'})));
  await cards(pg);
  // ten saved areas already (stand-in copies), then an eleventh saved for real
  await pg.evaluate(async () => { const c = await caches.open('wander-saved-v1'), list = [];
    for(let i = 0; i < 10; i++){ const id = 'old' + i; list.push({id, name: 'Old area ' + i, lat: 40 + i, lon: 5, r: 900, mode: 'history', at: 1e12 + i, places: 1});
      await c.put(savedDoc(id), new Response(JSON.stringify({v: 1, mode: 'history', items: [], savedOffline: id, savedPhotos: []}))); }
    localStorage.setItem('wander.savedAreas', JSON.stringify(list)); });
  await pg.evaluate(() => saveArea()); await pg.waitForFunction(() => !saving, null, {timeout: 30000});
  await pg.reload(); await pg.waitForTimeout(300);
  const n1 = await pg.evaluate(() => ({g: loadGuides().length, g0: loadGuides().some(g => g.id === 'g0'), s: SEEN.length, s0: SEEN.some(e => e.id === 's0'), a: savedList().length, a0: savedList().some(a => a.id === 'old0')}));
  console.log('after reload:', JSON.stringify(n1));
  ok('guide 21 is added and guide 1 is still there', n1.g === 21 && n1.g0);
  ok('Seen entry 5,001 is added and the first is still there', n1.s === 5001 && n1.s0);
  ok('offline area 11 is added and the first is still listed', n1.a === 11 && n1.a0);

  // ---------- 2. Failures: Seen, badges, guide import, writer reassignment, restore, offline update ----------
  await pg.evaluate(() => { localStorage.setItem('wander.seen', '[]'); localStorage.removeItem('wander.badges'); localStorage.setItem('wander.guides', '[]'); localStorage.setItem('wander.savedAreas', '[]'); });
  await pg.reload(); await pg.waitForTimeout(300); await cards(pg);
  await pg.evaluate(() => { window.__fail = {re: '^wander\\.seen$', kind: 'QuotaExceededError'}; });
  await pg.click('[data-seen="Q700"]'); await pg.waitForTimeout(300);
  const sf = await pg.evaluate(() => ({toast: !$('#storeToast').hidden && $('#storeToast').textContent, pressed: document.querySelector('[data-seen="Q700"]').getAttribute('aria-pressed'), mem: SEEN.length,
    badge: !document.querySelector('#bToast') || document.querySelector('#bToast').hidden, stored: localStorage.getItem('wander.seen')}));
  console.log('seen refused:', sf.toast);
  ok('a Seen tick that can\'t be saved: a note says storage is full, the button stays off, no tick in memory', /storage on this device is full/.test(sf.toast) && sf.pressed === 'false' && sf.mem === 0);
  ok('…and no badge pops up for it', sf.badge && sf.stored === '[]');
  await pg.evaluate(() => { window.__fail = {re: '^wander\\.badges$', kind: 'QuotaExceededError'}; });
  await pg.click('[data-seen="Q700"]'); await pg.waitForTimeout(300);
  const bf = await pg.evaluate(() => ({seen: SEEN.length, toast: !document.querySelector('#bToast') || document.querySelector('#bToast').hidden, rec: localStorage.getItem('wander.badges')}));
  ok('a tick saved but its badge not: no "Badge earned" pop-up, nothing recorded', bf.seen === 1 && bf.toast && bf.rec == null);
  await pg.evaluate(() => { window.__fail = null; $('#storeToast').hidden = true; }); await pg.click('[data-seen="Q701"]'); await pg.waitForTimeout(300);
  ok('once it can save, the next tick earns the badge as usual', await pg.evaluate(() => !!badgeRec().first || Object.keys(badgeRec()).length > 0));
  await pg.evaluate(() => { window.__fail = {re: '^wander\\.seen$', kind: 'SecurityError'}; }); await pg.click('[data-seen="Q702"]'); await pg.waitForTimeout(300);
  ok('storage turned off: a different note, nothing changed', await pg.evaluate(() => /isn’t letting it store/.test($('#storeToast').textContent) && SEEN.length === 2));
  await pg.evaluate(() => { window.__fail = null; });
  // guide import refused
  await pg.evaluate(() => openGuide()); await pg.waitForTimeout(200);
  const gt = guideText('Refused Town', {lat: C.lat + .01, lon: C.lon}, {by: 'Claude'});
  await pg.evaluate(t => { window.__fail = {re: '^wander\\.guides$', kind: 'QuotaExceededError'}; $('#gImport').value = t; }, gt); await pg.click('#gImportBtn'); await pg.waitForTimeout(200);
  const gf = await pg.evaluate(() => ({msg: $('#gMsg').textContent, box: $('#gImport').value.length, n: loadGuides().length}));
  ok('a guide that can\'t be saved: says so, keeps the paste in the box, adds nothing', /storage on this device is full/.test(gf.msg) && /still in the box/.test(gf.msg) && gf.box > 50 && gf.n === 0);
  await pg.evaluate(() => { window.__fail = null; }); await pg.click('#gImportBtn'); await pg.waitForTimeout(200);
  ok('…and the same paste goes in once it can', await pg.evaluate(() => loadGuides().length === 1 && /Added/.test($('#gMsg').textContent)));
  // writer reassignment refused, then done: never a moment without the guide, never two copies
  await pg.evaluate(t => { $('#gImport').value = t; }, guideText('Unsigned Town', {lat: C.lat + .02, lon: C.lon})); await pg.click('#gImportBtn'); await pg.waitForTimeout(200);
  const before = await pg.evaluate(() => ({asked: !$('#gAsk').hidden, raw: localStorage.getItem('wander.guides')}));
  await pg.evaluate(() => { window.__fail = {re: '^wander\\.guides$', kind: 'QuotaExceededError'}; }); await pg.click('#gAsk [data-by="claude"]'); await pg.waitForTimeout(200);
  const wf = await pg.evaluate(() => ({msg: $('#gMsg').textContent, raw: localStorage.getItem('wander.guides'), asked: !$('#gAsk').hidden}));
  ok('choosing the writer when it can\'t save: says so, the guides stay exactly as imported, and you can choose again', before.asked && /full/.test(wf.msg) && wf.raw === before.raw && wf.asked);
  await pg.evaluate(() => { window.__fail = null; }); await pg.click('#gAsk [data-by="claude"]'); await pg.waitForTimeout(200);
  const wd = await pg.evaluate(() => { const gs = loadGuides(); return {n: gs.length, u: gs.filter(g => g.area.name === 'Unsigned Town').length, by: (gs.find(g => g.area.name === 'Unsigned Town') || {}).places[0].voices}; });
  ok('…then saved as Claude\'s: one copy, two guides in all', wd.n === 2 && wd.u === 1 && wd.by && 'claude' in wd.by);
  // restore refused part-way: everything put back
  await pg.evaluate(() => { $('#guide').open = false; localStorage.setItem('wander.radius', '402'); });
  const snapBefore = await pg.evaluate(() => JSON.stringify(Object.fromEntries(Object.keys(localStorage).filter(k => k.startsWith('wander.')).sort().map(k => [k, localStorage.getItem(k)]))));
  const bk = {app: 'wander', kind: 'backup', version: '3.68.1', savedAt: '2026-12-01T10:00:00Z', data: {seen: [{id: 'bk1', k: 'place', name: 'Backup Hall', lat: 34.1, lon: -118.3, at: 1.7e12, mode: 'history', cat: 'bldg'}], radius: 1609, places: [{id: 'pp', name: 'Pinned', lat: 1, lon: 2, kinds: [], pinned: true, at: 1}]}};
  fs.writeFileSync(OUT + '/c-bk1.json', JSON.stringify(bk));
  pg._dialogs = [];
  await pg.evaluate(() => { window.__fail = {re: '^wander\\.places$', kind: 'QuotaExceededError'}; });
  await pg.setInputFiles('#bkFile', OUT + '/c-bk1.json'); await pg.waitForTimeout(500);
  const snapAfter = await pg.evaluate(() => JSON.stringify(Object.fromEntries(Object.keys(localStorage).filter(k => k.startsWith('wander.')).sort().map(k => [k, localStorage.getItem(k)]))));
  console.log('restore refused says:', pg._dialogs[1]);
  ok('a restore that can\'t be saved part-way: nothing restored, everything here as it was, no reload', /Nothing was restored/.test(pg._dialogs[1] || '') && /as it was/.test(pg._dialogs[1] || '') && snapAfter === snapBefore);
  await pg.evaluate(() => { window.__fail = null; });
  // offline update refused: the copy saved before stays, the list unchanged
  await cards(pg); await pg.evaluate(() => saveArea()); await pg.waitForFunction(() => !saving, null, {timeout: 30000});
  const s1 = await pg.evaluate(() => ({list: localStorage.getItem('wander.savedAreas'), id: savedList()[0] && savedList()[0].id}));
  await pg.evaluate(() => { window.__fail = {re: '^wander\\.savedAreas$', kind: 'QuotaExceededError'}; state.items.delete('Q701'); render(); });
  await pg.evaluate(() => saveArea()); await pg.waitForFunction(() => !saving, null, {timeout: 30000});
  // Codex's review, 1: the failure comes after the cache write; the list and the copy it points at must both be the earlier ones
  const s2 = await pg.evaluate(async id => { const c = await caches.open('wander-saved-v1'), a = savedList().find(x => x.id === id), r = await c.match(savedDocOf(a));
    const files = (await c.keys()).map(k => k.url).filter(u => u.includes('/__saved/' + id));
    return {list: localStorage.getItem('wander.savedAreas'), status: $('#status').textContent, doc: !!r, items: r ? (await r.json()).items.map(it => it.key).join() : '', files: files.length}; }, s1.id);
  console.log('offline update refused, copy kept:', s2.items, s2.files, 'file(s)');
  console.log('offline update refused:', s2.status);
  ok('an offline update that can\'t be saved: says so, the list is as it was and the saved copy is still there', /Could not save this area/.test(s2.status) && /still there/.test(s2.status) && s2.list === s1.list && s2.doc && s2.items === 'Q700,Q701,Q702' && s2.files === 1);
  await pg.evaluate(() => { window.__fail = null; });

  // ---------- 3. Two tabs and the place page ----------
  const tb = await open();
  await pg.evaluate(() => seenCommit(list => list.push({id: 'tabA', k: 'place', name: 'Tab A Hall', lat: 1, lon: 1, at: Date.now(), mode: 'history'})));
  await tb.evaluate(() => { SEEN = []; seenCommit(list => list.push({id: 'tabB', k: 'place', name: 'Tab B Hall', lat: 2, lon: 2, at: Date.now(), mode: 'history'})); });   // B's copy is stale
  ok('two tabs: a stale tab\'s tick doesn\'t write over the other\'s', await pg.evaluate(() => { const ids = JSON.parse(localStorage.getItem('wander.seen')).map(e => e.id); return ids.includes('tabA') && ids.includes('tabB'); }));
  await pg.evaluate(() => openGuide()); await pg.waitForTimeout(150);
  await pg.click('#gSavedBtn');
  const rmId = await pg.evaluate(() => loadGuides()[0].id);
  const entry = pg.locator(`.gentry:has([data-rm="${rmId}"])`);
  const city = entry.locator('..');
  if(!await city.evaluate(el=>el.open)) await city.locator(':scope > summary').click();
  await entry.locator('summary').click();
  await pg.click(`[data-rm="${rmId}"]`); await pg.waitForTimeout(150);
  await tb.evaluate(t => importGuide(t), guideText('Other Tab Town', far(60), {by: 'ChatGPT'}));
  await pg.click('#gUndo'); await pg.waitForTimeout(200);
  const u = await pg.evaluate(id => loadGuides().map(g => g.id === id ? 'back' : g.area.name), rmId);
  ok('Undo in one tab brings the removed guide back and keeps the guide another tab added meanwhile', u.includes('back') && u.includes('Other Tab Town') && u.length === 3);
  const pp = await ctx.newPage(); pp.on('pageerror', e => errs.push(e.message));
  await pp.goto('http://localhost:8793/place.html?id=Q700&lang=en'); await pp.waitForTimeout(800);
  await pp.evaluate(() => { SEEN = []; seenCommit(list => list.push({id: 'Q700', k: 'place', name: 'Alpha Mill', qid: 'Q700', lat: 1, lon: 1, at: Date.now(), mode: 'history'})); });
  ok('the place page opened directly ticks onto what\'s stored, keeping both tabs\' ticks', await pg.evaluate(() => { const ids = JSON.parse(localStorage.getItem('wander.seen')).map(e => e.id); return ['tabA', 'tabB', 'Q700'].every(x => ids.includes(x)); }));
  await pp.evaluate(() => { window.__fail = {re: '^wander\\.seen$', kind: 'QuotaExceededError'}; });
  ok('…and on the place page a refused tick says so and changes nothing', await pp.evaluate(() => { const n = JSON.parse(localStorage.getItem('wander.seen')).length; const r = seenCommit(l => l.push({id: 'x', k: 'place'})); if(!r) storeToast(); return !r && JSON.parse(localStorage.getItem('wander.seen')).length === n && !$('#storeToast').hidden; }));
  await pp.close(); await tb.close();
  // unreadable is not empty: never written over, kept in backups
  await pg.evaluate(() => { localStorage.setItem('wander.guides', '{"broken'); });
  const ur = await pg.evaluate(t => { let msg = ''; try{ importGuide(t); }catch(e){ msg = e.message; } return {msg, raw: localStorage.getItem('wander.guides'), bk: backupData().unreadable}; }, guideText('Any Town', far(70), {by: 'Claude'}));
  ok('guides that can\'t be read: an import is refused rather than written over them', /couldn’t read/.test(ur.msg) && ur.raw === '{"broken');
  ok('…and a backup carries their text', ur.bk && ur.bk.guides === '{"broken');

  // ---------- 4. Restoring an older backup: fresh profile, populated device, repeat, damaged and malformed files ----------
  const legacy = {app: 'wander', kind: 'backup', version: '3.68.1', savedAt: '2026-12-01T10:00:00Z', data: {
    seen: [{id: 'L1', k: 'place', name: 'Legacy Hall', lat: 34.1, lon: -118.3, at: 1.70e12, mode: 'history', cat: 'bldg'}, {id: 'L2', k: 'sp', name: 'Mallard', sci: 'Anas platyrhynchos', at: 1.71e12, mode: 'nature'},
      {name: 'no id'}, {id: 'L3', lat: 'abc'}],
    badges: {first: {t: 1, at: [1.70e12]}, bad: {t: 'x'}},
    guides: [guideRec(90), {id: 'gbad', area: {}}],
    places: [{id: 'P1', name: 'Pinned spot', lat: 35, lon: 139, kinds: [], pinned: true, at: 1}, {id: 'P2', name: 'Searched and saved', lat: 36, lon: 139, kinds: ['searched', 'offline'], at: 2},
      {id: 'P3', name: 'Saved only', lat: 37, lon: 139, kinds: ['offline'], at: 3}],
    savedAreas: [{id: 'aGhost', name: 'Ghost area', lat: 37, lon: 139, r: 900, mode: 'history', at: 3, tiles: 50, places: 9}],
    ebirdKey: 'LEGACY-EBIRD', npsKey: 'LEGACY-NPS', session: {v: 1}, radius: 1609, style: 'material'}};
  fs.writeFileSync(OUT + '/c-legacy.json', JSON.stringify(legacy));
  const restore = async (p, f) => { p._dialogs = []; await Promise.all([p.waitForEvent('load'), p.setInputFiles('#bkFile', f)]); await p.waitForTimeout(900);
    return p.evaluate(() => ({seen: SEEN.map(e => e.id).sort().join(), badges: Object.keys(badgeRec()).join(), guides: loadGuides().map(g => g.id).sort().join(), places: JSON.parse(localStorage.getItem('wander.places') || '[]'),
      areas: localStorage.getItem('wander.savedAreas'), eb: localStorage.getItem('wander.ebirdKey'), nps: localStorage.getItem('wander.npsKey'), radius: store.get('radius'), toast: !$('#storeToast').hidden && $('#storeToast').textContent})); };
  // fresh profile
  const fr = await ctx.newPage(); fr.on('pageerror', e => errs.push(e.message)); fr.on('dialog', d => { fr._dialogs.push(d.message()); d.accept(); }); fr._dialogs = [];
  await fr.goto('http://localhost:8793/index.html'); await fr.evaluate(() => { for(const k of Object.keys(localStorage)) localStorage.removeItem(k); }); await fr.reload(); await fr.waitForTimeout(300);
  const f1 = await restore(fr, OUT + '/c-legacy.json');
  console.log('fresh restore:', JSON.stringify({...f1, places: f1.places.map(p => p.id + ':' + p.kinds.join('+'))}));
  ok('legacy backup on a fresh profile: good ticks, badges, guides and settings in; damaged records skipped', f1.seen === 'L1,L2' && f1.badges.split(',').includes('first') && !f1.badges.includes('bad') && f1.guides === 'g90' && f1.radius === 1609);
  ok('…no offline areas from the other device (no "50 tiles" ghost), and no offline tags in Places', f1.areas == null && f1.places.every(p => !p.kinds.includes('offline')) && !f1.places.some(p => p.id === 'P3') && f1.places.some(p => p.id === 'P2' && p.kinds.join() === 'searched'));
  ok('…the pinned place kept, no keys and no old session', f1.places.some(p => p.id === 'P1' && p.pinned) && f1.eb == null && f1.nps == null);
  ok('…and after the reload a note says what was restored and skipped, and that offline areas are saved per device', /Restored 2 seen entries \(2 new\)/.test(f1.toast) && /Skipped 4 damaged records/.test(f1.toast) && /Offline areas aren’t in backups/.test(f1.toast));
  const f2 = await restore(fr, OUT + '/c-legacy.json');
  ok('restoring the same file again adds nothing twice', f2.seen === f1.seen && f2.guides === f1.guides && f2.places.length === f1.places.length && /\(0 new\)/.test(f2.toast));
  // a populated second device with its own offline area, an overlapping tick and its own key
  await fr.evaluate(() => { localStorage.setItem('wander.savedAreas', JSON.stringify([{id: 'aMine', name: 'Mine', lat: 36, lon: 139, r: 900, mode: 'history', at: 5}]));
    localStorage.setItem('wander.places', JSON.stringify([{id: 'P2', name: 'Searched and saved', lat: 36, lon: 139, kinds: ['offline'], at: 9}]));
    localStorage.setItem('wander.seen', JSON.stringify([{id: 'L1', k: 'place', name: 'Legacy Hall', lat: 34.1, lon: -118.3, at: 1.60e12, mode: 'history'}, {id: 'M1', k: 'place', name: 'Mine', lat: 1, lon: 1, at: 1.75e12}]));
    localStorage.setItem('wander.ebirdKey', '"MY-KEY"'); });
  const f3 = await restore(fr, OUT + '/c-legacy.json');
  console.log('second device:', JSON.stringify({...f3, places: f3.places.map(p => p.id + ':' + p.kinds.join('+'))}));
  ok('on a second device: its own offline area and offline tag stay, the overlapping tick once (the earlier), its key untouched',
    /aMine/.test(f3.areas) && !/aGhost/.test(f3.areas) && f3.places.find(p => p.id === 'P2').kinds.sort().join() === 'offline,searched' && f3.seen === 'L1,L2,M1' && f3.eb === '"MY-KEY"'
    && await fr.evaluate(() => SEEN.find(e => e.id === 'L1').at === 1.60e12));
  fs.writeFileSync(OUT + '/c-bad.json', '{"app":"wander","kind":"backup","data":[1,2]'); fr._dialogs = [];
  const raw0 = await fr.evaluate(() => localStorage.getItem('wander.seen'));
  await fr.setInputFiles('#bkFile', OUT + '/c-bad.json'); await fr.waitForTimeout(300);
  fs.writeFileSync(OUT + '/c-bad2.json', JSON.stringify({app: 'wander', kind: 'backup', data: [1, 2]}));
  await fr.setInputFiles('#bkFile', OUT + '/c-bad2.json'); await fr.waitForTimeout(300);
  ok('a damaged file and one with the wrong shape are refused and change nothing', fr._dialogs.filter(m => /isn't a Wander backup/.test(m)).length === 2 && raw0 === await fr.evaluate(() => localStorage.getItem('wander.seen')));
  // a backup made here leaves the offline areas and tags out
  const [dl] = await Promise.all([fr.waitForEvent('download'), fr.evaluate(() => { $('#settings').open = true; $('#bkSave').click(); })]);
  const out = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
  ok('a new backup leaves out this device\'s offline areas and tags, and the keys', !('savedAreas' in out.data) && out.data.places.every(p => !p.kinds.includes('offline')) && !JSON.stringify(out).includes('MY-KEY'));
  const cnt = await fr.evaluate(async () => { await bkCounts(); return $('#bkCounts').textContent; });
  console.log('counts:', cnt);
  ok('Settings shows how much is on this device and labels the browser\'s figure as an estimate', /On this device: 3 seen · 1 AI guide · \d+ places · \d+ badges? · 1 offline area/.test(cnt) && /Browser estimate/.test(cnt) && /Keep backing up/.test(cnt));
  await fr.close();

  // ---------- 5. Offline: partial downloads, missing copies, shared photos ----------
  await pg.evaluate(() => { localStorage.setItem('wander.guides', '[]'); localStorage.setItem('wander.savedAreas', '[]'); window.__fail = null; }); await pg.reload(); await pg.waitForTimeout(300);
  await pg.evaluate(async () => { for(const k of await caches.keys()) await caches.delete(k); });
  await cards(pg); await pg.evaluate(() => saveArea()); await pg.waitForFunction(() => !saving, null, {timeout: 30000});
  const pd = await pg.evaluate(() => ({st: $('#status').textContent, a: savedList()[0]}));
  console.log('partial:', pd.st);
  ok('a photo that fails to download isn\'t counted: "4 photos (2 couldn’t be downloaded)", and the list says 4 of 6', /4 photos \(2 couldn’t be downloaded\)/.test(pd.st) && pd.a.photos === 4 && pd.a.photosWanted === 6);
  // two areas sharing a photo; delete one, open the other with no network
  const shared = 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a0/Ok0.jpg/250px-x.jpg', own = 'https://upload.wikimedia.org/wikipedia/commons/thumb/z/zz/OnlyB.jpg/250px-x.jpg';
  await pg.evaluate(async ([shared, own]) => { const c = await caches.open('wander-saved-v1'), a = savedList()[0];
    await c.put(own, new Response('b')); await c.put(shared, new Response('a'));
    const doc = {v: 1, mode: 'history', pos: {lat: 50, lon: 8}, items: [{key: 'QB', qid: 'QB', lat: 50, lon: 8, src: 'Wikipedia', versions: {en: {title: 'Hall B', extract: 'b', url: '#'}}, facts: [], factsLoaded: true, chainChecked: 2}], area: [], langs: ['en'], savedOffline: 'aB', savedPhotos: [shared, own]};
    await c.put(savedDoc('aB'), new Response(JSON.stringify(doc)));
    store.set('savedAreas', [...savedList(), {id: 'aB', name: 'Area B', lat: 50, lon: 8, r: 900, mode: 'history', at: Date.now(), places: 1},
      {id: 'aGone', name: 'Gone area', lat: 51, lon: 8, r: 900, mode: 'history', at: Date.now(), places: 9, tiles: 50}]); }, [shared, own]);
  await pg.evaluate(() => { $('#settings').open = false; $('#settings').open = true; }); await pg.waitForTimeout(500);
  ok('a listed area with no saved copy here shows as missing in Settings', await pg.evaluate(() => /Gone area[\s\S]*Missing on this device/.test($('#offBox').innerText)));
  await pg.evaluate(() => openSaved(savedList().find(a => a.id === 'aGone'))); await pg.waitForTimeout(300);
  ok('…and opening it says the copy isn\'t on this device, rather than quietly searching', await pg.evaluate(() => /isn’t on this device any more/.test($('#status').textContent)));
  const aId = await pg.evaluate(() => savedList()[0].id);
  await pg.evaluate(id => unsaveArea(savedList().find(a => a.id === id)), aId); await pg.waitForTimeout(500);
  const del = await pg.evaluate(async ([shared, own, id]) => { const c = await caches.open('wander-saved-v1');
    return {shared: !!(await c.match(shared)), own: !!(await c.match(own)), docA: (await c.keys()).some(k => k.url.includes('/__saved/' + id)), docB: !!(await c.match(savedDoc('aB'))),
      other: !!(await c.match('https://upload.wikimedia.org/wikipedia/commons/thumb/a/a1/Ok1.jpg/250px-x.jpg')), list: savedList().map(a => a.id).join()}; }, [shared, own, aId]);
  console.log('after delete:', JSON.stringify(del));
  ok('deleting one of two areas: its own photos go, the photo the other area shares stays, the other area\'s copy stays', !del.docA && !del.other && del.shared && del.own && del.docB && del.list === 'aB,aGone');
  await ctx.setOffline(true);
  await pg.evaluate(() => openSaved(savedList().find(a => a.id === 'aB'))); await pg.waitForTimeout(600);
  ok('…and the other opens from its saved copy with no network', await pg.evaluate(() => state.items.has('QB') && /Area B · saved/.test($('#status').textContent)));

  await ctx.setOffline(false);

  // ---------- 6. Codex's review of a3820cc ----------
  // 2: a search moving elsewhere while a save runs can't mix two places
  await pg.evaluate(async () => { for(const k of await caches.keys()) await caches.delete(k); localStorage.setItem('wander.savedAreas', '[]'); });
  await cards(pg);
  const mixed = await pg.evaluate(async () => { const p = saveArea();
    state.pos = {lat: 37.5, lon: -118.3}; state.items.clear(); state.items.set('QFAR', {key: 'QFAR', qid: 'QFAR', lat: 37.5, lon: -118.3, versions: {en: {title: 'Far Barn', extract: 'x', url: '#'}}, facts: [], factsLoaded: true, chainChecked: 2});
    await p; const a = savedList()[0], d = await (await (await caches.open('wander-saved-v1')).match(savedDocOf(a))).json();
    return {alat: a.lat, dlat: d.pos.lat, items: d.items.map(it => it.key).join(), places: a.places}; });
  console.log('moved mid-save:', JSON.stringify(mixed));
  ok('moving elsewhere during a save: the list and the saved copy are both the spot where saving started', Math.abs(mixed.alat - 34.18) < .01 && Math.abs(mixed.dlat - 34.18) < .01 && mixed.items === 'Q700,Q701,Q702' && mixed.places === 3);
  // 4: guides added in one go get their own ids; colliding ids from older versions stay distinct, also across repeated restores
  const ids = await pg.evaluate(() => { localStorage.setItem('wander.guides', '[]'); for(let i = 0; i < 5; i++) addGuide({mode: 'history', area: {name: 'Loop ' + i, lat: 60 + i, lon: 0}, places: [{name: 'L' + i, lat: 60 + i, lon: 0, summary: 's', sources: []}]});
    return {ids: new Set(loadGuides().map(g => g.id)).size, merged: backupMerge(backupData()).out.guides.length}; });
  ok('five guides added in a tight loop get five ids, and a backup of them restores five', ids.ids === 5 && ids.merged === 5);
  await pg.evaluate(() => localStorage.setItem('wander.guides', JSON.stringify([{id: 'dup', mode: 'history', area: {name: 'Here', lat: 1, lon: 1}, places: [], savedAt: 1}, {id: 'dup', mode: 'history', area: {name: 'There', lat: 2, lon: 2}, places: [], savedAt: 2}])));
  await pg.reload(); await pg.waitForTimeout(300);
  ok('two guides saved by an older version under one id get their own ids on opening', await pg.evaluate(() => { const g = loadGuides(); return g.length === 2 && g[0].id === 'dup' && g[1].id !== 'dup' && g[1].area.name === 'There'; }));
  const dupBk = {app: 'wander', kind: 'backup', version: '3.68.1', savedAt: '2026-12-01T10:00:00Z', data: {guides: ['North', 'South', 'East'].map((n, i) => ({id: 'dup', mode: 'history', area: {name: n, lat: 10 + i, lon: 10}, places: [], savedAt: 10 + i}))}};
  fs.writeFileSync(OUT + '/c-dup.json', JSON.stringify(dupBk));
  const rr = async () => { await Promise.all([pg.waitForEvent('load'), pg.setInputFiles('#bkFile', OUT + '/c-dup.json')]); await pg.waitForTimeout(500);
    return pg.evaluate(() => loadGuides().map(g => g.area.name).sort().join()); };
  const r1 = await rr(), r2 = await rr();
  console.log('colliding restore:', r1, '|', r2);
  ok('a backup whose guides share an id, restored onto a device with that id too: every area kept, and the same again on a second restore', r1 === 'East,Here,North,South,There' && r2 === r1);
  const identity = await pg.evaluate(() => {
    const merge = (mine, guides) => {
      saveGuides(mine);
      return backupMerge({data: {guides}}).out.guides;
    };
    const pair = [34, 35].map(lat => ({id: 'legacy', mode: 'history', area: {}, places: [{name: 'House ' + lat, lat, lon: -118, summary: 'House', sources: []}]}));
    const first = merge([], pair), again = merge(first, [...pair].reverse());
    const old = {...pair[0], id: newGuideId([]), area: {name: 'Town', lat: 34, lon: -118}, savedAt: 1};
    const latest = {...old, area: {name: 'Town East', lat: 34.003, lon: -118}, savedAt: 2};
    return [first, again, merge([old], [latest]), merge([latest], [old])].map(gs => gs.map(g => g.area.name || g.places[0].lat).join());
  });
  ok('missing area coordinates and reversed legacy restore preserve both guides once', identity[0] === '34,35' && identity[1] === identity[0]);
  ok('a changed modern area keeps only the newest in either restore direction', identity[2] === 'Town East' && identity[3] === identity[2]);
  // 3: one tab's writer choice (or Undo) can't erase what another tab imported into the same guide since
  const ta = await open(), tb2 = await open();
  await ta.evaluate(() => { localStorage.setItem('wander.guides', '[]'); openGuide(); });
  await ta.evaluate(t => { $('#gImport').value = t; }, guideText('Schoolhouse', {lat: 45, lon: 7})); await ta.click('#gImportBtn'); await ta.waitForTimeout(200);
  await tb2.evaluate(t => importGuide(t), JSON.stringify({wander: 1, mode: 'history', by: 'ChatGPT', area: {name: 'Schoolhouse', lat: 45, lon: 7}, places: [{name: 'River House', lat: 45.001, lon: 7, summary: 'A house.', confidence: 'high', located: 'GPS survey'}]}));
  await ta.click('#gAsk [data-by="claude"]'); await ta.waitForTimeout(200);
  const cf = await ta.evaluate(() => ({msg: $('#gMsg').textContent, places: loadGuides().flatMap(g => g.places.map(p => p.name)).sort().join(), asked: !$('#gAsk').hidden}));
  console.log('writer conflict:', cf.msg);
  ok('choosing a writer after another tab added to the same guide: stops with a note, and both places stay', /changed since then/.test(cf.msg) && cf.places === 'River House,Schoolhouse Hall' && !cf.asked);
  await ta.evaluate(t => { localStorage.setItem('wander.guides', '[]'); importGuide(t); importGuide(t.replace('Mill Hall', 'Mill Hall Two')); updateGuideSheet(); }, guideText('Mill', {lat: 46, lon: 7}, {by: 'Claude'}).replace('"Mill Hall"', '"Mill Hall"'));
  await ta.waitForTimeout(150); await ta.click('#gSavedBtn');
  const mill = ta.locator('.gentry:has([data-fresh])');
  if(!await mill.locator('..').evaluate(el=>el.open)) await mill.locator('..').locator(':scope > summary').click();
  await mill.locator('summary').click();
  await ta.click('[data-fresh]'); await ta.waitForTimeout(150);
  await tb2.evaluate(() => importGuide(JSON.stringify({wander: 1, mode: 'history', by: 'ChatGPT', area: {name: 'Mill', lat: 46, lon: 7}, places: [{name: 'Weir Cottage', lat: 46.001, lon: 7, summary: 'A cottage.', confidence: 'high', located: 'GPS survey'}]})));
  await ta.click('#gUndo'); await ta.waitForTimeout(200);
  const uf = await ta.evaluate(() => ({msg: $('#gMsg').textContent, places: loadGuides().flatMap(g => g.places.map(p => p.name)).join()}));
  ok('…and Undo in one tab after another tab added to that guide: stops with a note, the other tab\'s place stays', /changed since then/.test(uf.msg) && /Weir Cottage/.test(uf.places));
  await ta.close(); await tb2.close();

  console.log(fails ? `FAIL ${fails}` : 'PASS', 'errors', JSON.stringify(errs));
  await b.close(); srv.close();
})();
