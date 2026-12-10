// The vertical timeline (3.30.0). History "About this area" for Tokoname (ChatGPT's guide, simulated Nominatim, Wikipedia,
// Wikidata and Commons): one timeline from Wikipedia's dated sentences, Wikidata's founding date, the AI guide's timeline and
// old photos, the same moment from two sources merged; the card preview (bar to scale, first four moments that open in place
// and stay open through a redraw, Open timeline); the full view (Japan's periods beside the line, centuries, folds that open
// and fold back, groups, a moment opened in place with its period and sources, a photo full screen, zooms, no sideways
// scrolling, Back and × close it); a place card in the list; the place page; dark mode; dates given as periods.
const {chromium} = require('playwright'); const fs = require('fs'); const path = require('path');
const {ROOT, FIX, OUT} = require('./paths');
const J = (r, body) => r.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)});
const ADDR = {quarter: '字仲井', city: 'Tokoname', province: 'Aichi Prefecture', 'ISO3166-2-lvl4': 'JP-23', country: 'Japan', country_code: 'jp'};
const NOM = {14: {name: '字仲井', addresstype: 'quarter', address: ADDR, extratags: null}, 12: {name: 'Tokoname', addresstype: 'city', address: ADDR, extratags: {wikidata: 'Q209683'}}};
const C = {lat: 34.88832, lon: 136.84567};
// stand-in Wikipedia article with a history section (dated sentences)
const HIST = `Tokoname is a city in Aichi Prefecture, Japan. (stand-in Wikipedia text)

== History ==
The area around Tokoname has been settled since the Japanese Paleolithic period, and kilns in its hills were firing stoneware jars by 1150 as one of the Six Ancient Kilns.
During the Edo period the area was part of the holdings of Owari Domain, and in 1834 its potters began making large clay pipes for drains.
The town of Tokoname was established with the creation of the modern municipalities system on October 1, 1889.
The Toeigama climbing kiln, with eight chambers on a twenty-degree slope, was built in 1887 and fired for the last time in 1974.
Tokoname was raised to city status on April 1, 1954, after merging with the neighbouring villages.
Chubu Centrair International Airport opened on reclaimed land off the coast of Tokoname in 2005.`;
const PHOTOS = [{title: 'File:Kiln chimneys 1935.jpg', year: '1935'}, {title: 'File:Pipe works harbour 1958.jpg', year: '1958'}, {title: 'File:Station 2015.jpg', year: '2015'}];
(async () => {
  const b = await chromium.launch(); let fails = 0; const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; };
  const errs = [];
  const open = async (scheme) => {
    const ctx = await b.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block', colorScheme: scheme || 'light'});
    const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message));
    await pg.route(/^https?:\/\//, r => { const u = new URL(r.request().url()), h = u.hostname, sp = u.searchParams;
      if(/cdnjs|fonts/.test(h)) return r.continue();
      if(h === 'nominatim.openstreetmap.org') return J(r, /search/.test(u.pathname) ? [] : NOM[sp.get('zoom')] || NOM[12]);
      if(h === 'www.wikidata.org') return J(r, {entities: Object.fromEntries((sp.get('ids') || 'Q209683').split('|').map(q => [q, {id: q, labels: {en: {value: 'Tokoname'}}, sitelinks: {enwiki: {title: 'Tokoname'}}, claims: {}}]))});
      if(h === 'upload.wikimedia.org') return r.fulfill({status: 200, contentType: 'image/jpeg', headers: {'access-control-allow-origin': '*'}, body: fs.readFileSync(path.join(FIX, 'sp' + (u.pathname.length % 3) + '.jpg'))});
      if(h === 'commons.wikimedia.org' && sp.get('generator') === 'geosearch') return J(r, {query: {pages: PHOTOS.map((p, i) => ({title: p.title, index: i, coordinates: [{lat: C.lat, lon: C.lon}],
        imageinfo: [{thumburl: `https://upload.wikimedia.org/wikipedia/commons/thumb/a/a${i}/x${i}.jpg/250px-x${i}.jpg`, descriptionurl: 'https://commons.wikimedia.org/wiki/' + encodeURIComponent(p.title),
          extmetadata: {DateTimeOriginal: {value: p.year}, Artist: {value: 'A. Photographer'}}}]}))}});
      if(/wikipedia\.org$/.test(h) && sp.get('explaintext') && sp.get('exsectionformat')) return J(r, {query: {pages: [{title: sp.get('titles'), extract: HIST}]}});
      if(/wikipedia\.org$/.test(h) && sp.get('titles')) return J(r, {query: {pages: sp.get('titles').split('|').map(t => ({title: t, extract: `${t} is a city in Aichi Prefecture, Japan. (stand-in Wikipedia text)`, fullurl: 'https://en.wikipedia.org/wiki/' + encodeURIComponent(t)}))}});
      if(/wikipedia\.org$/.test(h)) return J(r, {query: {pages: []}});
      if(h === 'query.wikidata.org'){ const q = sp.get('query') || '';
        if(/P571/.test(q) && /P1249/.test(q)) return J(r, {results: {bindings: [{item: {value: 'http://www.wikidata.org/entity/Q209683'}, inc: {value: '+1954-04-01T00:00:00Z'}, incP: {value: '11'}}]}});
        return J(r, {results: {bindings: []}}); }
      return r.abort(); });
    return pg;
  };
  let pg = await open();
  await pg.goto('file://' + ROOT + '/index.html'); await pg.evaluate(st => { localStorage.clear(); if(st) localStorage.setItem('wander.style', JSON.stringify(st)); }, process.env.WANDER_STYLE || ''); await pg.reload(); await pg.waitForTimeout(400);   // WANDER_STYLE=ios|material: the same run in that style (for its pictures)

  // dates given in words, and merging
  const unit = await pg.evaluate(() => ({
    jomon: tlYearOf('Middle Jomon period', 'jp'), yayoi: tlYearOf('Yayoi period', 'jp'), vic: tlYearOf('late Victorian', 'gb'), none: tlYearOf('Before the railway', 'jp'),
    merged: tlMerge([{y: 1954, date: '1954', text: 'Tokoname became a city.', src: 'ai'}, {y: 1954, date: '1 April 1954', text: 'Founded', src: 'wd', key: true},
      {y: 1954, date: '1954', text: 'Tokoname was raised to city status on April 1, 1954, after merging with the neighbouring villages.', src: 'wiki'},
      {y: 1954, date: '1954', text: 'The pipe works close.', src: 'ai'}, {y: 1954, date: '1954', text: 'Harbour', src: 'photo', thumb: 'x'}]).map(e => [e.srcs.join('+'), e.text.slice(0, 30)]),
    scot: tlCountry('gb', 'GB-SCT'), eng: tlCountry('gb', 'GB-ENG')}));
  console.log(JSON.stringify(unit));
  ok('dates in words: Middle Jōmon, Yayoi (its middle), late Victorian; none for plain words', unit.jomon.y === -3500 && unit.yayoi.y === -25 && unit.vic.y > 1880 && unit.vic.y < 1901 && unit.none === null);
  ok('the same moment from the guide, Wikidata and Wikipedia becomes one, in Wikipedia\'s words; a different one and a photo stay apart',
    unit.merged.length === 3 && unit.merged[0][0] === 'wiki+ai+wd' && /^Tokoname was raised/.test(unit.merged[0][1]) && unit.merged.some(m => m[0] === 'ai' && /pipe works/.test(m[1])) && unit.merged.some(m => m[0] === 'photo'));
  ok('the UK nation picks its own periods (Scotland), England uses Britain\'s', unit.scot === 'gb-sct' && unit.eng === 'gb');

  // the area card
  await pg.evaluate(t => importGuide(t), fs.readFileSync(path.join(FIX, 'tokoname-guide.json'), 'utf8'));
  await pg.evaluate(c => setManual(c.lat, c.lon), C); await pg.waitForTimeout(5000);
  await pg.click('#areaWrap [data-act="areatoggle"]'); await pg.waitForTimeout(1500);
  const prev = () => pg.evaluate(() => { const t = document.querySelector('#areaWrap .tlp'); return t ? {head: t.querySelector('.tlp-h').innerText, rib: !!t.querySelector('.tlp-rib'), dots: t.querySelectorAll('.tlp-dot').length,
    li: [...t.querySelectorAll('.tlp-list li')].map(l => [l.querySelector('.yr').textContent, l.querySelector('.tx').textContent.slice(0, 40), l.className]), btn: (t.querySelector('.tlp-open') || {}).textContent,
    card: document.querySelector('#areaWrap .card.area').innerText} : null; });
  let p = await prev(); console.log(JSON.stringify(p && {...p, card: undefined}));
  ok('area card: one Timeline, drawn to scale, with dots and an Open timeline button', p && /^Timeline\s+\d+ moments · drawn to scale$/.test(p.head) && p.rib && p.dots > 5 && /^Open timeline · \d+ moments$/.test(p.btn));
  ok('…no "History in brief"', !/History in brief/.test(p.card));
  ok('…the first four moments, oldest first (the guide\'s Jōmon moment first)', p.li.length === 4 && /Middle Jomon/.test(p.li[0][0]));
  const n = +/(\d+) moments/.exec(p.head)[1]; console.log('moments', n);
  ok('…Wikipedia, Wikidata, the guide and old photos all in it, repeats merged (1954 once)', await pg.evaluate(() => { const s = TL.sets.get([...TL.sets.keys()].find(k => k.startsWith('a:'))).ev;
    const y54 = s.filter(e => e.y === 1954 && e.kind !== 'photo'); return y54.length === 1 && y54[0].srcs.includes('wiki') && y54[0].srcs.includes('ai') && y54[0].srcs.includes('wd')
      && s.some(e => e.kind === 'photo' && e.y === 1935) && !s.some(e => e.y === 2015 && e.kind === 'photo') && s.some(e => e.srcs.includes('wiki') && e.y === 2005); }));
  ok('…a guide timeline in the area card no longer shows as a separate list', !(await pg.evaluate(() => [...document.querySelectorAll('#areaWrap .gd h4')].some(h => h.textContent === 'Timeline'))));
  await pg.evaluate(() => document.querySelector('#areaWrap .tlp').scrollIntoView({block: 'center'})); await pg.waitForTimeout(200);
  await pg.screenshot({path: OUT + '/timeline-' + (process.env.WANDER_STYLE ? process.env.WANDER_STYLE + '-' : '') + 'card.png'});
  // a moment opens in place, and stays open through a redraw
  await pg.click('#areaWrap .tlp-list li:nth-child(2)'); await pg.waitForTimeout(150);
  await pg.evaluate(() => { state.photos.list = [...state.photos.list]; render(); }); await pg.waitForTimeout(150);
  p = await prev();
  ok('a moment in the card opens in place (sources show) and stays open after a redraw', /open/.test(p.li[1][2]) && await pg.evaluate(() => getComputedStyle(document.querySelector('#areaWrap .tlp-list li.open .src')).display === 'block'));

  // the full view
  await pg.click('#areaWrap .tlp-open'); await pg.waitForTimeout(600);
  const view = () => pg.evaluate(() => { const v = document.getElementById('tlv'), sc = v.querySelector('.tlv-scroll');
    return {shown: !v.hidden, title: v.querySelector('.tlv-title').textContent, count: !!v.querySelector('.tlv-count'), rows: v.querySelectorAll('.tlv-row').length, groups: v.querySelectorAll('.tlv-grp').length,
      folds: v.querySelectorAll('.tlv-fold').length, refolds: v.querySelectorAll('.tlv-refold').length, pers: [...v.querySelectorAll('.tlv-per span')].map(s => s.textContent), bands: [...v.querySelectorAll('.tlv-band b')].map(b => b.firstChild.textContent),
      deep: !!v.querySelector('.tlv-deep'), now: (v.querySelector('.tlv-now') || {}).textContent, sideways: sc.scrollWidth - sc.clientWidth, docSide: document.documentElement.scrollWidth - innerWidth,
      zoom: (v.querySelector('.tlv-zoom [aria-pressed="true"]') || {}).textContent, open: (v.querySelector('.tlv-row.open') || {}).innerText || '', eg: getComputedStyle(v.querySelector('.tlv-canvas')).getPropertyValue('--eg')}; });
  let v = await view(); console.log(JSON.stringify({...v, eg: v.eg.slice(0, 60)}));
  ok('Open timeline: the full view, named for the area (no moments count under it), at its own best zoom (Tokoname: Centuries)', v.shown && v.title === 'Tokoname' && !v.count && v.zoom === 'Centuries'
    && await pg.evaluate(() => tlAutoZoom(TL.V.ev) === 'cen'));
  ok('…Japan\'s own periods beside the line (Edo, Meiji, Shōwa…) and centuries ("1900s")', ['Edo', 'Shōwa'].every(x => v.pers.includes(x)) && v.bands.includes('1900s'));
  const ERA = process.env.WANDER_STYLE ? [/#FF9500/i, /#FFCC00/i] : [/#b37107/i, /#aaa812/i];   // iOS and Material: Apple's brighter hues (styles.css)
  ok('…the line coloured by era', ERA[0].test(v.eg) && ERA[1].test(v.eg));
  ok('…moments as rows and groups, long empty stretches folded, Now at the end', v.rows >= 5 && v.groups >= 1 && v.folds >= 1 && /^Now · \d{4}$/.test(v.now));
  ok('…nothing scrolls sideways', v.sideways <= 0);
  // 3.45.0: the bar at the top (no bar on the right): deep past squeezed, then recorded history to scale, with Japan's periods
  const bar = () => pg.evaluate(() => { const v = document.getElementById('tlv'); return {right: !!v.querySelector('.tlv-ov'), eras: v.querySelectorAll('.tlv-bar .eras i').length, deep: !!v.querySelector('.tlv-bar .eras .deep'),
    brk: !!v.querySelector('.tlv-bar .brk'), pers: v.querySelectorAll('.tlv-bar .pers i').length, on: (v.querySelector('.tlv-bar .pers i.on') || {}).dataset?.p || '', dots: v.querySelectorAll('.tlv-bar .dot').length, n: TL.V.ev.length,
    nm: v.querySelector('.tlv-nm').textContent, ticks: [...v.querySelectorAll('.tlv-ticks span')].map(s => s.textContent), fold: !!v.querySelector('.tlv-deepfold'), deepSec: !!v.querySelector('.tlv-deep'),
    win: v.querySelector('.tlv-bar .win').style.left, c: getComputedStyle(v).getPropertyValue('--c').trim()}; });
  let B = await bar(); console.log(JSON.stringify(B));
  const eraHex = await pg.evaluate(() => [3, 4].map(i => getComputedStyle(document.documentElement).getPropertyValue('--e' + i).trim())), getC = () => eraHex.includes(B.c) ? B.c : eraHex[0];
  ok('the bar on the right is gone; the bar at the top has the deep past squeezed (striped, a break), the eras, Japan\'s periods, a dot for each moment and years under it',
    !B.right && B.deep && B.brk && B.eras >= 4 && B.pers >= 5 && B.dots === B.n && B.ticks.includes('today') && B.ticks.some(t => / ago$/.test(t)));
  ok('…above it the era at the top of the view: the deep past, folded into one row', /^Deep past/.test(B.nm) && B.fold && !B.deepSec);
  await pg.evaluate(() => { const b = document.querySelector('.tlv-bar').getBoundingClientRect(); const ev = (t, x) => document.querySelector('.tlv-bar').dispatchEvent(new PointerEvent(t, {clientX: x, clientY: b.top + 10, bubbles: true, pointerId: 1}));
    ev('pointerdown', b.left + b.width * .985); ev('pointerup', b.left + b.width * .985); }); await pg.waitForTimeout(300);
  B = await bar(); console.log('tapped near today:', B.nm, B.on, B.c);
  ok('tapping the bar near today moves there: the label names the era and Japan\'s period with its years ("Living memory · Shōwa 1926–1989" or so), its stripe lit, the head in its colour',
    /^(Living memory|Modern)/.test(B.nm) && /· (Shōwa|Heisei|Reiwa|Taishō)/.test(B.nm) && B.on && B.c === getC(3, 4));
  await pg.evaluate(() => { const b = document.querySelector('.tlv-bar').getBoundingClientRect(); const ev = (t, x) => document.querySelector('.tlv-bar').dispatchEvent(new PointerEvent(t, {clientX: x, clientY: b.top + 10, bubbles: true, pointerId: 1}));
    ev('pointerdown', b.left + 4); ev('pointerup', b.left + 4); }); await pg.waitForTimeout(300);
  B = await bar();
  ok('…tapping the deep part opens the deep past there', B.deepSec && !B.fold && /^Deep past/.test(B.nm));
  await pg.evaluate(() => document.querySelector('.tlv-deepback').click()); await pg.waitForTimeout(300); B = await bar();
  ok('…and "fold ▴" folds it back into one row', B.fold && !B.deepSec);
  await pg.evaluate(() => { TL.parts.sc.scrollTop = 0; });
  await pg.screenshot({path: OUT + '/timeline-' + (process.env.WANDER_STYLE ? process.env.WANDER_STYLE + '-' : '') + 'view.png'});
  // a fold opens, and folds back
  const f0 = v.folds; await pg.evaluate(() => document.querySelector('.tlv-fold').click()); await pg.waitForTimeout(400); v = await view();
  ok('a fold opens (one fewer) with a "fold back" pill', v.folds === f0 - 1 && v.refolds === 1);
  await pg.evaluate(() => document.querySelector('.tlv-refold').click()); await pg.waitForTimeout(400); v = await view();
  ok('…and folds back', v.folds === f0 && v.refolds === 0);
  // a group opens in place
  const g0 = v.groups; await pg.evaluate(() => document.querySelector('.tlv-grp').click()); await pg.waitForTimeout(400); v = await view();
  ok('a group spreads out to read, with a close button', v.groups === g0 - 1 && await pg.evaluate(() => !!document.querySelector('.tlv-close')));
  await pg.evaluate(() => document.querySelector('.tlv-close').click()); await pg.waitForTimeout(400);
  // a moment opens in place, with its period and sources
  await pg.evaluate(() => { const g = [...document.querySelectorAll('.tlv-grp')].find(g => /1889/.test(g.textContent)); if(g) g.click(); });   // 1887 and 1889 sit in a group at Centuries
  await pg.waitForTimeout(400);
  await pg.evaluate(() => { const r = [...document.querySelectorAll('.tlv-row')].find(r => /1889/.test(r.querySelector('.d').textContent)); r.scrollIntoView({block: 'center'}); r.click(); });
  await pg.waitForTimeout(500); v = await view(); console.log('opened:', v.open.replace(/\n/g, ' | '));
  ok('a moment opens in place: whole text, its period ("Meiji period"), sources and close', /Meiji period/.test(v.open) && /Wikipedia ›/.test(v.open) && /close ▴/.test(v.open));
  await pg.screenshot({path: OUT + '/timeline-' + (process.env.WANDER_STYLE ? process.env.WANDER_STYLE + '-' : '') + 'open.png'});
  await pg.evaluate(() => document.querySelector('.tlv-row.open .cl').click()); await pg.waitForTimeout(400); v = await view();
  ok('…close ▴ closes it', !v.open);
  // a photo moment: large photo, full screen on tap
  await pg.evaluate(() => { const r = [...document.querySelectorAll('.tlv-row.k-photo')][0] || [...document.querySelectorAll('.tlv-grp')].find(g => /1935/.test(g.textContent)); r.click(); });
  await pg.waitForTimeout(400);
  await pg.evaluate(() => { const r = [...document.querySelectorAll('.tlv-row.k-photo')][0]; if(r && !r.classList.contains('open')) r.click(); }); await pg.waitForTimeout(400);
  const big = await pg.evaluate(() => { const i = document.querySelector('.tlv-row.open img.big'); return i ? i.getAttribute('src') : ''; });
  ok('a photo moment opens with a large photo (500px copy)', /500px-/.test(big));
  await pg.evaluate(() => document.querySelector('.tlv-row.open img.big').click()); await pg.waitForTimeout(200);
  ok('…tap the photo: full screen, with its credit', await pg.evaluate(() => { const p = document.querySelector('.tlv-photo'); return !p.hidden && /A\. Photographer/.test(p.textContent); }));
  await pg.evaluate(() => document.querySelector('.tlv-photo').click());
  // zooms
  await pg.click('.tlv-zoom [data-z="all"]'); await pg.waitForTimeout(400); v = await view();
  const allH = await pg.evaluate(() => document.querySelector('.tlv-canvas').offsetHeight);
  ok('All fits the timeline to the screen (about one screen tall)', v.zoom === 'All' && allH < 1400 && v.sideways <= 0);
  await pg.screenshot({path: OUT + '/timeline-' + (process.env.WANDER_STYLE ? process.env.WANDER_STYLE + '-' : '') + 'all.png'});
  await pg.click('.tlv-zoom [data-z="dec"]'); await pg.waitForTimeout(400); v = await view();
  ok('Decades: taller than All, for this view only (not remembered)', v.zoom === 'Decades' && await pg.evaluate(() => document.querySelector('.tlv-canvas').offsetHeight) > allH && await pg.evaluate(() => localStorage.getItem('wander.tlZoom')) === null);
  // Back closes it; so does ×
  await pg.goBack(); await pg.waitForTimeout(300);
  ok('the phone\'s Back closes the timeline and stays on the page', !(await view()).shown && /index\.html$/.test(pg.url()));
  await pg.click('#areaWrap .tlp-rib'); await pg.waitForTimeout(400);
  ok('tapping the bar opens it too, at its own best zoom again (Centuries)', (await view()).shown && (await view()).zoom === 'Centuries');
  // 3.41.0: the zoom fits the moments: few or spread out → Centuries, crowded → Decades (the deep past doesn't count)
  const az = await pg.evaluate(() => { const mk = ys => ys.map((y, i) => ({y, i}));
    return [tlAutoZoom(mk([1850, 1900, 1950, 2000])), tlAutoZoom(mk([1600, 1650, 1700, 1750, 1800, 1850, 1900, 1950, 2000])),
      tlAutoZoom(mk([1900, 1905, 1910, 1912, 1920, 1925, 1930, 1934, 1950, 1955, 1960, 1966])), tlAutoZoom(mk([-50000, -20000, -9000, -5000, -4000, 1900, 1905, 1910]))].join(); });
  ok('the zoom fits the moments: 4 moments or 9 spread over 400 years → Centuries; 12 crowded into the 1900s → Decades; deep-past moments not counted', az === 'cen,cen,dec,cen');
  await pg.click('.tlv-x'); await pg.waitForTimeout(200);
  ok('× closes it', !(await view()).shown);

  // a place card in the list: its guide timeline in a timeline preview
  const key = await pg.evaluate(() => { const it = [...state.items.values()].find(it => it.ai && it.ai.timeline && it.ai.timeline.length >= 2); return it && it.key; });
  if(key){
    await pg.evaluate(k => { const b = document.querySelector(`#listWrap article[data-key="${CSS.escape(k)}"] [data-act="more"]`); b.scrollIntoView({block: 'center'}); b.click(); }, key); await pg.waitForTimeout(2500);
    const pc = await pg.evaluate(k => { const a = document.querySelector(`#listWrap article[data-key="${CSS.escape(k)}"]`); const t = a.querySelector('.tlp');
      return {tlp: !!t, li: t ? t.querySelectorAll('.tlp-list li').length : 0, sep: [...a.querySelectorAll('.gd h4')].map(h => h.textContent), brief: /History in brief|Milestones/.test(a.innerText)}; }, key);
    console.log('place card:', JSON.stringify(pc));
    ok('a place card shows its moments as a timeline (not a separate guide list), with no "History in brief"', pc.tlp && pc.li >= 2 && !pc.sep.includes('Timeline') && !pc.brief);
    await pg.screenshot({path: OUT + '/timeline-' + (process.env.WANDER_STYLE ? process.env.WANDER_STYLE + '-' : '') + 'placecard.png'});
  } else ok('a guide place with a timeline exists', false);
  await pg.context().close();

  // dark mode: the era colours change
  pg = await open('dark');
  await pg.goto('file://' + ROOT + '/index.html'); await pg.waitForTimeout(300);
  ok('dark mode has its own era colours', await pg.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--e0').trim()) === '#5f59bb');
  await pg.context().close();

  // the place page: the horizontal strip is gone; the preview opens the same view
  pg = await open();
  await pg.goto('file://' + ROOT + '/index.html');
  await pg.evaluate(() => { localStorage.clear(); localStorage.setItem('wander.session', JSON.stringify({cc: 'gb', sub: 'GB-ENG'}));
    addGuide(normalizeGuide({mode: 'history', area: {name: 'X', lat: 51.5, lon: -0.1}, places: [{id: 'Q209683', name: 'Tokoname', lat: 51.5, lon: -0.1, summary: 'x',
      timeline: [{date: 'Tudor period', text: 'A manor house stands here.'}, {date: '1837', text: 'The railway arrives.'}, {date: '1901', text: 'The pier is built.'}]}]})); });
  await pg.goto('file://' + ROOT + '/place.html?id=Q209683&lang=en&t=Tokoname'); await pg.waitForTimeout(3500);
  const ph = await pg.evaluate(() => { const s = document.getElementById('history'); return {h2: (s.querySelector('h2') || {}).textContent, tlp: !!s.querySelector('.tlp'), old: !!document.querySelector('.tl, #ev'), li: [...s.querySelectorAll('.tlp-list li .yr')].map(x => x.textContent)}; });
  console.log('place page:', JSON.stringify(ph));
  ok('place page: History as a timeline preview, the old strip and sheet gone', ph.tlp && /^History\d+ moments$/.test(ph.h2) && !ph.old && ph.li.includes('Tudor period'));
  await pg.click('#history .tlp-open'); await pg.waitForTimeout(500);
  v = await view(); console.log('place view periods:', v.pers.join(', '));
  ok('…opens the full view with England\'s periods (from where you were exploring)', v.shown && v.pers.some(x => /Tudor|Victorian|Stuart|Georgian/.test(x)));
  await pg.screenshot({path: OUT + '/timeline-' + (process.env.WANDER_STYLE ? process.env.WANDER_STYLE + '-' : '') + 'place.png'});
  await pg.context().close();

  console.log(fails ? `${fails} FAILED` : 'all passed'); console.log('errors', errs); await b.close(); process.exit(fails ? 1 : 0);
})();
