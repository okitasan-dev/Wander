// Settings → Appearance → Style: Wander, iOS style, Material style (styles.css). Wander by default; a choice applies at once
// (colours, fonts, category colours, status bar), is remembered and drawn right from the first frame after a reload, follows
// Appearance's dark mode and Nature mode, reaches the place page, and Wander again takes it all back.
const {chromium} = require('playwright');
const J = (r, body) => r.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)});
(async () => {
  const srv = await require('./serve.js')(8795);
  const b = await chromium.launch(); const ctx = await b.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block', colorScheme: 'light'});
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/^https?:\/\//, r => { const h = new URL(r.request().url()).hostname;
    if(h === 'localhost' || /cdnjs|tile\.openstreetmap|fonts\./.test(h)) return r.continue();
    if(h === 'nominatim.openstreetmap.org') return J(r, {name: 'Glendale', addresstype: 'city', address: {city: 'Glendale', country_code: 'us'}, extratags: {}});
    if(h === 'query.wikidata.org') return J(r, {results: {bindings: []}});
    return r.abort(); });
  const sel = (id, v) => pg.evaluate(([id, v]) => { const e = document.querySelector(id); e.value = v; e.dispatchEvent(new Event('change', {bubbles: true})); }, [id, v]);
  let fails = 0; const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; };
  const look = () => pg.evaluate(() => { const cs = getComputedStyle(document.documentElement), pin = document.querySelector('.leaflet-marker-pane .pin.c-relig');
    return {cls: document.documentElement.className, ground: cs.getPropertyValue('--ground').trim(), accent: cs.getPropertyValue('--brass').trim(), font: getComputedStyle(document.body).fontFamily,
      bar: document.querySelector('meta[name="theme-color"][data-scheme="light"]').content, pin: pin && getComputedStyle(pin).backgroundColor, gsf: !!document.getElementById('gsf'),
      card: document.querySelector('#listWrap article.card:not(.area)') && getComputedStyle(document.querySelector('#listWrap article.card:not(.area)')).borderRadius}; });
  await pg.goto('http://localhost:8795/index.html'); await pg.evaluate(() => localStorage.clear()); await pg.reload(); await pg.waitForTimeout(300);
  await pg.evaluate(() => setManual(34.1425, -118.2551)); await pg.waitForFunction(() => !state.loading && state.loads > 0, null, {timeout: 30000});
  await pg.evaluate(() => { state.items.clear(); state.items.set('Q1', {key: 'Q1', qid: 'Q1', lat: 34.1428, lon: -118.2551, versions: {en: {title: 'Church of St. Mark', extract: 'A church.', url: '#'}},
    facts: ['Church building'], factsLoaded: true, chainChecked: true}); render(); }); await pg.waitForTimeout(400);
  const w = await look(); console.log(JSON.stringify(w));
  ok('Wander by default: no style class, its own colours and status bar', !/st-/.test(w.cls) && w.ground === '#E6E9E4' && w.accent === '#8A672B' && w.bar === '#E6E9E4');
  ok('…a religious site\'s pin in Wander\'s purple', w.pin === 'rgb(122, 78, 140)');
  ok('the Style choice sits in Settings, set to Wander', await pg.evaluate(() => { const s = document.querySelector('#uiStyle'); return s && s.value === 'wander' && [...s.options].map(o => o.text).join() === 'Wander,iOS style,Material style'; }));

  await sel('#uiStyle', 'ios'); await pg.waitForTimeout(300);
  const i = await look(); console.log(JSON.stringify(i));
  ok('iOS style at once: grey ground, indigo, the system font, a grey status bar', /st-ios/.test(i.cls) && i.ground === '#F2F2F7' && i.accent === '#5856D6' && /-apple-system|SF Pro/.test(i.font) && i.bar === '#F2F2F7');
  ok('…cards are rounded', parseFloat(i.card) >= 20);
  ok('…the pin keeps its category, in Apple\'s purple', i.pin === 'rgb(137, 68, 171)');
  ok('…remembered', await pg.evaluate(() => localStorage.getItem('wander.style') === '"ios"'));
  ok('…the timeline\'s eras in Apple\'s brighter hues (indigo to yellow)', await pg.evaluate(() => { const cs = getComputedStyle(document.documentElement);
    return ['--e0', '--e1', '--e2', '--e3', '--e4'].map(v => cs.getPropertyValue(v).trim()).join() === '#5856D6,#AF52DE,#FF2D55,#FF9500,#FFCC00'; }));
  ok('…the map ring takes the new accent', await pg.evaluate(() => M.ring && M.ring.options.color.trim() === '#5856D6'));

  // a reload draws iOS from the first frame (the class is set in <head>, before the body)
  await pg.addInitScript(() => { document.addEventListener('readystatechange', () => { if(document.readyState === 'interactive') window.__first = document.documentElement.className; }, {once: true}); });
  await pg.reload(); await pg.waitForTimeout(500);
  ok('after a reload it is iOS before anything is drawn', await pg.evaluate(() => /st-ios/.test(window.__first) && getComputedStyle(document.body).backgroundColor === 'rgb(242, 242, 247)'));
  ok('Settings shows iOS style', await pg.evaluate(() => document.querySelector('#uiStyle').value === 'ios'));

  // dark: Appearance → Dark gives iOS's black and the brighter indigo
  await sel('#appearance', 'dark'); await pg.waitForTimeout(200);
  const d = await pg.evaluate(() => ({g: getComputedStyle(document.documentElement).getPropertyValue('--ground').trim(), a: getComputedStyle(document.documentElement).getPropertyValue('--brass').trim(), e0: getComputedStyle(document.documentElement).getPropertyValue('--e0').trim()}));
  ok('iOS dark: black ground, brighter indigo, the night eras', d.g === '#000000' && d.a === '#7D7AFF' && d.e0 === '#5E5CE6');
  await sel('#appearance', 'auto');
  // Nature: Apple's green
  await pg.evaluate(() => setMode('nature')); await pg.waitForTimeout(400);
  ok('iOS Nature: Apple\'s green, the same grey', await pg.evaluate(() => { const cs = getComputedStyle(document.documentElement); return cs.getPropertyValue('--brass').trim() === '#248A3D' && cs.getPropertyValue('--ground').trim() === '#F2F2F7'
    && document.querySelector('meta[name="theme-color"][data-scheme="light"]').content === '#F2F2F7'; }));
  await pg.evaluate(() => setMode('history')); await pg.waitForTimeout(400);
  const addPlace = () => pg.evaluate(() => { state.items.set('Q1', {key: 'Q1', qid: 'Q1', lat: 34.1428, lon: -118.2551, versions: {en: {title: 'Church of St. Mark', extract: 'A church.', url: '#'}},
    facts: ['Church building'], factsLoaded: true, chainChecked: true}); render(); });
  await pg.waitForFunction(() => !state.loading, null, {timeout: 30000}); await addPlace(); await pg.waitForTimeout(300);

  // Material: the same colours on neutral grey, Google Sans Flex loaded only now
  await sel('#uiStyle', 'material'); await pg.waitForTimeout(1500);
  const m = await look(); console.log(JSON.stringify(m));
  ok('Material style: indigo on a neutral grey, Google Sans Flex', /st-material/.test(m.cls) && !/st-ios/.test(m.cls) && m.ground === '#F9F9FB' && m.accent === '#5856D6' && /Google Sans Flex/.test(m.font) && m.gsf);
  ok('…its font has loaded', await pg.evaluate(async () => { await document.fonts.ready; return document.fonts.check('16px "Google Sans Flex"'); }));
  ok('…cards are not tinted (neutral grey)', await pg.evaluate(() => getComputedStyle(document.querySelector('#listWrap article.card:not(.area)')).backgroundColor === 'rgb(238, 238, 240)'));

  // the place page follows
  await pg.goto('http://localhost:8795/place.html?id=Q1&lang=en&t=Church'); await pg.waitForTimeout(800);
  ok('the place page is Material too (class, colours, status bar)', await pg.evaluate(() => /st-material/.test(document.documentElement.className)
    && getComputedStyle(document.documentElement).getPropertyValue('--brass').trim() === '#5856D6' && document.querySelector('meta[name="theme-color"][data-scheme="light"]').content === '#F9F9FB'));
  await pg.goto('http://localhost:8795/index.html'); await pg.waitForTimeout(500);

  // back to Wander
  await sel('#uiStyle', 'wander'); await pg.waitForTimeout(300);
  const w2 = await look();
  ok('Wander again: everything back (class, colours, status bar, its own eras)', !/st-/.test(w2.cls) && w2.ground === '#E6E9E4' && w2.accent === '#8A672B' && w2.bar === '#E6E9E4'
    && await pg.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--e0').trim() === '#24076b'));
  console.log(fails ? 'FAIL' : 'PASS', 'errors', errs);
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
