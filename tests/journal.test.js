// Your journal: Seen ticks on place cards, pins and species tiles; badges (with toasts, souvenirs, regional and hidden ones);
// the Places · Seen · Badges tiles in Settings (above App) and in the full sheet; Back up / Restore.
const {OUT} = require('./paths');
const {chromium} = require('playwright');
const fs = require('fs');
const J = (r, body) => r.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)});
const C = {lat: 34.1808, lon: -118.3090};   // Burbank
const at = (km, deg) => ({lat: C.lat + km / 111 * Math.cos(deg * Math.PI / 180), lon: C.lon + km / 92 * Math.sin(deg * Math.PI / 180)});
const P = (name, kind, km, deg, more) => ({name, kind, ...at(km, deg), summary: name + ' (stand-in).', confidence: 'high', located: 'GPS survey', ...more});
(async () => {
  const srv = await require('./serve.js')(8771);
  const b = await chromium.launch(); const ctx = await b.newContext({viewport: {width: 390, height: 844}, deviceScaleFactor: 2, serviceWorkers: 'block', acceptDownloads: true});
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  const ENT = {Q999: ['Hachiman Shrine', 'Shinto shrine', at(.6, 90)], Q555: ['Mission Chapel', 'chapel', at(.2, 0)]};
  const route = r => { const u = new URL(r.request().url()), h = u.hostname;
    if(/cdnjs|fonts|localhost/.test(h)) return r.continue();
    if(h === 'www.wikidata.org'){ const q = u.searchParams.get('ids'), e = ENT[q]; if(!e) return r.abort();
      return J(r, {entities: {[q]: {id: q, labels: {en: {value: e[0]}}, descriptions: {en: {value: e[1]}}, claims: {P625: [{mainsnak: {datavalue: {value: {latitude: e[2].lat, longitude: e[2].lon}}}}]}, sitelinks: {}}}}); }
    if(h === 'nominatim.openstreetmap.org') return J(r, u.pathname === '/search' ? [] : {name: 'Burbank', addresstype: 'city',
      address: {city: 'Burbank', state: 'California', 'ISO3166-2-lvl4': 'US-CA', country: 'United States', country_code: 'us'}, extratags: {}});
    if(h === 'query.wikidata.org') return J(r, {results: {bindings: []}});
    return r.abort(); };
  await pg.route(/^https?:\/\//, route);
  await pg.goto('http://localhost:8771/index.html'); await pg.evaluate(() => { localStorage.clear(); localStorage.setItem('wander.radius', '805'); localStorage.setItem('wander.ebirdKey', '"SECRET-KEY-123"'); });
  await pg.reload(); await pg.waitForTimeout(400);
  let fails = 0; const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; };

  await pg.evaluate(c => setManual(c.lat, c.lon), C); await pg.waitForTimeout(1500);
  const places = [P('Mission Chapel', 'Church', .2, 0), P('Old Stone Church', 'Church', .3, 60), P('Saint Finbar Church', 'Church', .35, 120), P('Little Brown Church', 'Church', .4, 180),
    P('Hill Temple', 'Temple', .45, 240), P('Old Town Hall', 'Building', .5, 300, {facts: ['Built 1887']}), P('Pioneer Monument', 'Monument', .25, 30)];
  await pg.evaluate(t => importGuide(t), JSON.stringify({wander: 1, area: {name: 'Burbank', lat: C.lat, lon: C.lon, summary: 'Stand-in.'}, places}));
  await pg.evaluate(() => { document.querySelectorAll('details.sheet').forEach(x => x.open = false); render(); }); await pg.waitForTimeout(300);
  const card = n => `#listWrap article[data-key]:has(h3 :text-is("${n}"))`;
  const cardState = n => pg.evaluate(n => { const a = [...document.querySelectorAll('#listWrap article[data-key]')].find(x => x.querySelector('h3').textContent.replace(/^\d+/, '').trim() === n); if(!a) return null;
    const b = a.querySelector('[data-seen]'), it = findItem(a.dataset.key), p = M.pins.get(a.dataset.key);
    return {btn: b && b.textContent.trim(), pressed: b && b.getAttribute('aria-pressed'), first: a.querySelector('.actions').firstElementChild === b, dot: !!a.querySelector('.num .seen-dot'),
      pinDot: !!(p && p.getElement() && p.getElement().querySelector('.seen-dot'))}; }, n);
  let s = await cardState('Mission Chapel'); console.log('before:', JSON.stringify(s));
  ok('every place card has a Seen button first in its row, not pressed', s && s.btn === 'Seen' && s.pressed === 'false' && s.first && !s.dot && !s.pinDot);
  ok('area cards have no Seen button', await pg.$$eval('#areaWrap [data-seen]', x => x.length) === 0);

  // tick one: the button fills in with the date, the number and the pin get a check, and the first badge pops up
  await pg.click(`[data-seen="${await pg.evaluate(() => [...state.items.values()].find(i => i.ai && /Mission Chapel/.test(JSON.stringify(i.versions))).key)}"]`);
  await pg.waitForTimeout(400);
  s = await cardState('Mission Chapel'); console.log('after tick:', JSON.stringify(s));
  ok('ticked: "Seen · Today", pressed, a check on the number and on the map pin', s.btn === 'Seen · Today' && s.pressed === 'true' && s.dot && s.pinDot);
  const toast = () => pg.evaluate(() => { const t = document.querySelector('#bToast'); return t.hidden ? '' : t.innerText.replace(/\n/g, ' | '); });
  let t = await toast(); console.log('toast:', t);
  ok('a badge toast drops in: First steps', /Badge earned/i.test(t) && /First steps/.test(t));
  await pg.screenshot({path: OUT + '/journal-tick.png'});
  const saved = await pg.evaluate(() => JSON.parse(localStorage.getItem('wander.seen')));
  console.log('saved:', JSON.stringify(saved[0]));
  ok('saved on the device with where and what it is', saved.length === 1 && saved[0].name === 'Mission Chapel' && saved[0].cat === 'relig' && saved[0].cc === 'us' && saved[0].sub === 'US-CA' && saved[0].region === 'California' && saved[0].town === 'Burbank' && saved[0].ai === 1);

  // a changed key (another source next time) still matches by name within 150 m
  await pg.evaluate(() => { SEEN[0].id = 'some-other-key'; SEEN[0].qid = undefined; seenSave(); render(); }); await pg.waitForTimeout(200);
  ok('matched by name and place when the key differs', (await cardState('Mission Chapel')).pressed === 'true');
  // untick: the badge stays earned
  await pg.click(`${card('Mission Chapel')} [data-seen]`); await pg.waitForTimeout(300);
  s = await cardState('Mission Chapel');
  ok('tapping again takes the tick back (check gone from number and pin)', s.pressed === 'false' && !s.dot && !s.pinDot && await pg.evaluate(() => SEEN.length) === 0);
  ok('…and First steps stays earned', await pg.evaluate(() => badgeRec().first && badgeRec().first.t === 1));

  // five religious sites: Pilgrim bronze
  for(const n of ['Mission Chapel', 'Old Stone Church', 'Saint Finbar Church', 'Little Brown Church', 'Hill Temple', 'Old Town Hall', 'Pioneer Monument']){ await pg.click(`${card(n)} [data-seen]`); await pg.waitForTimeout(120); }
  const rec = await pg.evaluate(() => badgeRec()); console.log('badges:', JSON.stringify(Object.fromEntries(Object.entries(rec).map(([k, v]) => [k, v.t]))));
  ok('Pilgrim bronze for 5 religious sites, a California souvenir and a US one', rec.pilgrim && rec.pilgrim.t === 1 && rec['sub:US-CA'] && rec['cc:us']);
  ok('Mission trail (a regional badge) for a mission in California', rec['us-missions'] && rec['us-missions'].t === 1);
  const yrs = await pg.evaluate(() => [oldestYear({facts: ['Built 1887']}), oldestYear({facts: ['Est. 1650', 'Grade II listed']}), oldestYear({facts: [], versions: {en: {title: 'Yasaka Shrine', extract: 'Yasaka Shrine is a Shinto shrine in Gion. Founded in 656, it is home of the Gion Matsuri.'}}}),
    oldestYear({facts: ['Built 12th century']}), oldestYear({facts: ['Built 12 houses'], versions: {}})]);
  console.log('oldest years:', yrs.join(', '));
  ok('Time traveller reads "Built 1887", "Est. 1650", "founded in 656", "12th century", not "12 houses"', yrs[0] === 1887 && yrs[1] === 1650 && yrs[2] === 656 && yrs[3] >= 1100 && yrs[3] < 1200 && yrs[4] == null);
  ok('the toasts queue: one at a time', await pg.evaluate(() => bToastQ.length) >= 1);

  // a species tile: the tick saves it, the tile's link doesn't open
  await pg.evaluate(() => { const d = document.createElement('div'); d.id = 'sptest'; d.innerHTML = `<a class="sp" target="_blank" href="https://www.inaturalist.org/taxa/4954">${spTick({common: 'Great Blue Heron', sci: 'Ardea herodias', group: 'Bird', url: 'https://www.inaturalist.org/taxa/4954', photo: ''})}<span class="ph"></span><b>Great Blue Heron</b></a>`; document.body.append(d); });
  const pages = ctx.pages().length;
  await pg.click('#sptest .sptick'); await pg.waitForTimeout(300);
  const sp = await pg.evaluate(() => SEEN.find(e => e.k === 'sp'));
  ok('a species tick saves it (name, scientific name, group) and opens nothing', sp && sp.name === 'Great Blue Heron' && sp.sci === 'Ardea herodias' && sp.grp === 'Bird' && ctx.pages().length === pages);
  ok('Both worlds: a History place and Nature on one day', await pg.evaluate(() => badgeRec().both && badgeRec().both.t === 1));
  await pg.evaluate(() => { document.querySelector('#sptest').remove(); bToastQ = []; clearTimeout(bToastT); bToastT = 0; document.querySelector('#bToast').hidden = true; });

  // hidden ones: ticked late on New Year's Day
  await pg.evaluate(() => { SEEN.push({id: 'x-ny', k: 'place', name: 'Midnight Bell', lat: 34.18, lon: -118.31, at: new Date(2026, 0, 1, 23, 30).getTime(), mode: 'history', cat: 'monu', cc: 'us', sub: 'US-CA', region: 'California', town: 'Burbank'}); seenSave(); badgeCheck(true); });
  const r2 = await pg.evaluate(() => badgeRec());
  ok('hidden badges: Night owl and First footing', r2.night && r2.newyear);
  ok('Hat trick doesn\'t count First steps or souvenirs', await pg.evaluate(() => { const r = {first: {t: 1, at: [Date.now()]}, 'cc:us': {t: 1, at: [Date.now()]}, 'sub:US-CA': {t: 1, at: [Date.now()]}}; return BADGES.find(b => b.id === 'hattrick').val(null, r); }) === 0);

  // Settings: Your journal sits above App, three tiles switch the list
  await pg.evaluate(() => { document.querySelector('#settings').open = true; }); await pg.waitForTimeout(300);
  const order = await pg.evaluate(() => { const els = [...document.querySelectorAll('#settings .sheet-body > *')]; const i = x => els.indexOf(x);
    return {journal: i([...document.querySelectorAll('#settings h4')].find(h => /Your journal/.test(h.textContent))), backup: i(document.querySelector('.bk-row')), app: i(document.querySelector('#appVer').parentElement)}; });
  console.log('order:', JSON.stringify(order));
  ok('Your journal and Backup come above App', order.journal >= 0 && order.journal < order.backup && order.backup < order.app);
  const tiles = () => pg.$$eval('#jTabsA button', bs => bs.map(b => b.innerText.replace(/\n/g, ' ') + (b.getAttribute('aria-selected') === 'true' ? '*' : '')));
  console.log('tiles:', (await tiles()).join(' | '));
  ok('tiles show the counts: 9 seen', (await tiles())[1] === '9 Seen');
  await pg.click('#jTabsA [data-jtab="seen"]'); await pg.waitForTimeout(200);
  const rows = await pg.$$eval('#jSeenA .jrow', rs => rs.map(r => r.innerText.replace(/\n/g, ' — ')));
  console.log('seen rows:', rows);
  ok('Seen shows the five newest, newest first, with where and when', rows.length === 5 && /Great Blue Heron/.test(rows[0]) && /Ardea herodias/.test(rows[0]) && /Today/.test(rows[0]));
  ok('See all says how many', /See all 9 seen/.test(await pg.$eval('#libAll', e => e.textContent)));
  await pg.screenshot({path: OUT + '/journal-settings-seen.png'});
  await pg.click('#jTabsA [data-jtab="badges"]'); await pg.waitForTimeout(200);
  const bA = await pg.evaluate(() => ({medals: document.querySelectorAll('#jBadgesA .latest .medal').length, next: [...document.querySelectorAll('#jBadgesA .prog b')].map(b => b.textContent)}));
  console.log('badges in Settings:', JSON.stringify(bA));
  ok('Badges: the latest medals and Next up', bA.medals >= 5 && bA.next.length === 2);
  await pg.evaluate(() => document.querySelector('#jTabsA').scrollIntoView({block: 'start'})); await pg.waitForTimeout(150);
  await pg.screenshot({path: OUT + '/journal-settings-badges.png'});
  // a badge tapped in Settings opens its window right there; a tap outside closes it, Settings stays open
  const sy = await pg.evaluate(() => document.querySelector('#settings .sheet-body').scrollTop);
  await pg.click('#jBadgesA .prog'); await pg.waitForTimeout(250);
  const spop = await pg.evaluate(() => { const p = document.querySelector('#bPop'), a = document.querySelector('#jBadgesA .prog').getBoundingClientRect(), r = p.getBoundingClientRect();
    return {shown: !p.hidden, text: p.innerText, near: Math.abs(r.top - a.bottom) < 30 || Math.abs(r.bottom - a.top) < 30, inView: r.top >= 0 && r.bottom <= innerHeight, settings: document.querySelector('#settings').open, lib: document.querySelector('#lib').open,
      scroll: document.querySelector('#settings .sheet-body').scrollTop}; });
  console.log('Settings pop-up:', JSON.stringify({...spop, text: spop.text.replace(/\n/g, ' | ')}));
  ok('a badge in Settings opens a small window next to it, without leaving Settings or scrolling', spop.shown && spop.near && spop.inView && spop.settings && !spop.lib && spop.scroll === sy);
  await pg.screenshot({path: OUT + '/journal-settings-pop.png'});
  await pg.mouse.click(30, 30); await pg.waitForTimeout(200);
  ok('a tap outside closes it and Settings stays open', await pg.evaluate(() => document.querySelector('#bPop').hidden && document.querySelector('#bPopBg').hidden && document.querySelector('#settings').open));

  // the full sheet: same tiles, badges by group, one opened
  await pg.click('#libAll'); await pg.waitForTimeout(400);
  const full = await pg.evaluate(() => ({open: document.querySelector('#lib').open, tabs: [...document.querySelectorAll('#jTabsB button')].map(b => b.getAttribute('aria-selected')),
    groups: [...document.querySelectorAll('#jBadgesB .bsec')].map(x => x.textContent), cells: [...document.querySelectorAll('#jBadgesB .bcell b')].map(x => x.textContent),
    secret: (document.querySelector('#jBadgesB .secret') || {}).textContent || ''}));
  console.log('sheet groups:', full.groups.join(', '), '| secret:', full.secret.trim());
  ok('See all opens the journal sheet on Badges', full.open && full.tabs[2] === 'true');
  ok('groups: Getting started … Regional, Souvenirs, Surprises', ['Getting started', 'History', 'Nature', 'Travel', 'Regional', 'Souvenirs', 'Surprises'].every(g => full.groups.includes(g)));
  ok('souvenirs for the United States and California', full.cells.includes('United States') && full.cells.includes('California'));
  ok('US regional badges listed (Mission trail, Wild West waters, National Register)', ['Mission trail', 'Wild West waters', 'National Register'].every(n => full.cells.includes(n)) && !full.cells.includes('Goshuin trail'));
  ok('earned hidden ones show; the rest are counted, as are other countries\' regional badges', full.cells.includes('Night owl') && !full.cells.includes('Ghost hunter') && /hidden badges? left to find/.test(full.secret) && /regional badges wait in other countries/.test(full.secret));
  // a badge far down the sheet: its window opens by it, the sheet stays where it was
  await pg.evaluate(() => document.querySelector('#jBadgesB [data-badge="night"]').scrollIntoView({block: 'center'})); await pg.waitForTimeout(150);
  const y0 = await pg.evaluate(() => document.querySelector('#lib .sheet-body').scrollTop);
  await pg.click('#jBadgesB [data-badge="night"]'); await pg.waitForTimeout(250);
  const np = await pg.evaluate(() => { const p = document.querySelector('#bPop'), a = document.querySelector('#jBadgesB [data-badge="night"]').getBoundingClientRect(), r = p.getBoundingClientRect();
    return {shown: !p.hidden, text: p.innerText, near: Math.abs(r.top - a.bottom) < 30 || Math.abs(r.bottom - a.top) < 30, y: document.querySelector('#lib .sheet-body').scrollTop, sel: document.querySelector('#jBadgesB [data-badge="night"]').classList.contains('sel')}; });
  ok('a badge down the sheet opens its window right there, no jump to the top', np.shown && /Night owl/.test(np.text) && np.near && np.y === y0 && y0 > 200 && np.sel);
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(150);
  ok('Escape closes the window, not the sheet', await pg.evaluate(() => document.querySelector('#bPop').hidden && document.querySelector('#lib').open));
  await pg.click('#jBadgesB [data-badge="pilgrim"]'); await pg.waitForTimeout(250);
  const det = await pg.$eval('#bPop', e => e.innerText.replace(/\n/g, ' | ')).catch(() => '');
  console.log('detail:', det);
  ok('a badge opens with its tiers', /Pilgrim/.test(det) && /Bronze · 5/.test(det) && /Silver · 15/.test(det) && /Gold · 40/.test(det));
  await pg.screenshot({path: OUT + '/journal-sheet-badges.png'});
  await pg.mouse.click(200, 120); await pg.waitForTimeout(200);
  ok('a tap outside closes it; the sheet stays open and nothing under the tap fires', await pg.evaluate(() => document.querySelector('#bPop').hidden && document.querySelector('#lib').open && !document.querySelector('[data-badge].sel')));
  await pg.click('#jTabsB [data-jtab="seen"]'); await pg.waitForTimeout(250);
  const sh = await pg.evaluate(() => ({days: [...document.querySelectorAll('#jSeenB .jday')].map(x => x.textContent), rows: document.querySelectorAll('#jSeenB .jrow').length}));
  ok('Seen in the sheet: grouped by day', sh.rows === 9 && sh.days[0] === 'Today');
  await pg.click('#jSeenB [data-seenf="s"]'); await pg.waitForTimeout(150);
  ok('…and filtered to species', await pg.$$eval('#jSeenB .jrow', r => r.length) === 1);
  await pg.screenshot({path: OUT + '/journal-sheet-seen.png'});
  await pg.click('#jTabsB [data-jtab="places"]'); await pg.waitForTimeout(150);
  ok('Places in the sheet: the library list as before', await pg.evaluate(() => !document.querySelector('#jPlacesB').hidden && document.querySelectorAll('#libList .lib-row').length > 0));

  // Back up: a file without the eBird key; Restore adds it back
  await pg.evaluate(() => { document.querySelector('#lib').open = false; document.querySelector('#settings').open = true; }); await pg.waitForTimeout(200);
  const [dl] = await Promise.all([pg.waitForEvent('download'), pg.click('#bkSave')]);
  const file = OUT + '/journal-backup.json'; await dl.saveAs(file); const txt = fs.readFileSync(file, 'utf8'), bk = JSON.parse(txt);
  console.log('backup:', dl.suggestedFilename(), Object.keys(bk.data).join(', '));
  ok('the backup holds seen, badges, guides and settings', bk.app === 'wander' && bk.data.seen.length === 9 && bk.data.badges.pilgrim && bk.data.guides.length === 1 && bk.data.radius === 805);
  ok('…but never the eBird key or the last search', !txt.includes('SECRET-KEY-123') && !('ebirdKey' in bk.data) && !('session' in bk.data));
  ok('Settings says when it was last backed up', /Last backed up: Today/.test(await pg.$eval('#bkNote', e => e.textContent)));
  // lose everything but one new tick, then restore: both kept
  await pg.evaluate(() => { localStorage.removeItem('wander.badges'); localStorage.setItem('wander.seen', JSON.stringify([{id: 'new-one', k: 'place', name: 'New Place', lat: 34.2, lon: -118.3, at: Date.now(), mode: 'history', cat: 'bldg', cc: 'us'}])); localStorage.setItem('wander.radius', '402'); });
  pg.once('dialog', d => { console.log('asks:', d.message()); d.accept(); });
  await Promise.all([pg.waitForEvent('load'), pg.setInputFiles('#bkFile', file)]); await pg.waitForTimeout(600);
  const after = await pg.evaluate(() => ({seen: SEEN.length, names: SEEN.map(e => e.name), pilgrim: badgeRec().pilgrim, radius: store.get('radius'), key: store.get('ebirdKey')}));
  console.log('after restore:', JSON.stringify({...after, names: after.names.length}));
  ok('restored: the backup\'s 9 plus the new one, badges back, settings from the file', after.seen === 10 && after.names.includes('New Place') && after.pilgrim && after.pilgrim.t === 1 && after.radius === 805);
  ok('…and the eBird key on this phone is untouched', after.key === 'SECRET-KEY-123');
  // On a phone the backup goes through the share sheet with the file alone (a title or text there makes iPhone save a second .txt file)
  const shared = await pg.evaluate(async () => { let got = null; const mm = window.matchMedia;
    window.matchMedia = q => /pointer:coarse/.test(q) ? {matches: true} : mm(q); navigator.canShare = () => true; navigator.share = async d => { got = d; };
    await backupSave(); window.matchMedia = mm; return got && {keys: Object.keys(got), files: got.files.length, name: got.files[0].name, type: got.files[0].type}; });
  console.log('shared:', JSON.stringify(shared));
  ok('on a phone the share sheet gets just the backup file (no title or text)', shared && shared.keys.join() === 'files' && shared.files === 1 && /^wander-backup-.*\.json$/.test(shared.name) && shared.type === 'application/json');
  // a file that isn't a backup
  pg.once('dialog', d => { console.log('says:', d.message()); d.dismiss(); });
  fs.writeFileSync(OUT + '/not-backup.json', '{"hello":1}'); await pg.setInputFiles('#bkFile', OUT + '/not-backup.json'); await pg.waitForTimeout(300);
  ok('a file that isn\'t a backup changes nothing', await pg.evaluate(() => SEEN.length) === 10);

  // the place page: its own Seen button, the same list, a badge pop-up there, and the main page follows
  await pg.evaluate(c => { localStorage.setItem('wander.session', JSON.stringify({v: 1, pos: c, cc: 'us', sub: 'US-CA', region: 'California', city: 'Burbank'})); localStorage.removeItem('wander.badges'); }, C);
  const pp = await ctx.newPage(); pp.on('pageerror', e => errs.push('place: ' + e.message)); await pp.route(/^https?:\/\//, route);
  await pp.goto('http://localhost:8771/place.html?id=Q999&lang=en&t=Hachiman'); await pp.waitForTimeout(2500);
  const pbtn = () => pp.$eval('#seenBtn', b => [b.textContent.trim(), b.getAttribute('aria-pressed'), b.parentElement.firstElementChild === b]);
  let pb = await pbtn(); console.log('place page button:', pb.join(' | '));
  ok('place page: a Seen button first among its links, not pressed', pb[0] === 'Seen' && pb[1] === 'false' && pb[2]);
  await pp.click('#seenBtn'); await pp.waitForTimeout(400);
  pb = await pbtn(); const pe = await pp.evaluate(() => SEEN.find(e => e.qid === 'Q999'));
  console.log('ticked there:', pb.join(' | '), JSON.stringify(pe));
  ok('…ticked: "Seen · Today", saved as a religious site in Burbank, California', pb[0] === 'Seen · Today' && pb[1] === 'true' && pe && pe.cat === 'relig' && pe.cc === 'us' && pe.sub === 'US-CA' && pe.town === 'Burbank' && pe.name === 'Hachiman Shrine');
  const pt = await pp.evaluate(() => { const t = document.getElementById('bToast'); return t && !t.hidden ? t.innerText.replace(/\n/g, ' | ') : ''; });
  console.log('place page pop-up:', pt);
  ok('…the badge pop-up shows on the place page too', /Badge earned/i.test(pt));
  await pp.screenshot({path: OUT + '/journal-place.png'});
  await pg.waitForTimeout(300);
  ok('the main page follows at once (11 seen, the tile too)', await pg.evaluate(() => SEEN.length) === 11 && /11/.test(await pg.$eval('#jTabsA [data-jtab="seen"]', b => b.textContent)));
  await pp.click('#seenBtn'); await pp.waitForTimeout(300);
  ok('…tapped again there, it comes off on both pages', (await pbtn())[1] === 'false' && await pg.evaluate(() => SEEN.length) === 10);
  await pp.goto('http://localhost:8771/place.html?id=Q555&lang=en&t=Mission'); await pp.waitForTimeout(2500);
  ok('a place ticked on its card shows as seen on its page (same name, same spot)', (await pbtn())[1] === 'true');
  await pp.close();

  // dark mode look
  await pg.emulateMedia({colorScheme: 'dark'}); await pg.reload(); await pg.waitForTimeout(500);
  await pg.evaluate(() => jOpenSheet('badges', 'pilgrim')); await pg.waitForTimeout(300);
  await pg.screenshot({path: OUT + '/journal-sheet-dark.png'});

  console.log(fails ? `${fails} FAILED` : 'all passed'); console.log('errors', errs);
  await b.close(); srv.close && srv.close(); process.exit(fails ? 1 : 0);
})();
