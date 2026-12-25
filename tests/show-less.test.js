// Open cards close with a tap on their heading (3.87.0; area cards had a "Show less" there before); closing from the bottom button scrolls back up to the card.
// Place cards too (3.42.2): Less at the bottom of an open card brings you back to its top; closing one whose top is on screen doesn't scroll.
const {OUT} = require('./paths');
const {chromium} = require('playwright');
const J = (r, body) => r.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)});
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({viewport: {width: 390, height: 844}, deviceScaleFactor: 2, serviceWorkers: 'block'});
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/^https?:\/\//, r => { const h = new URL(r.request().url()).hostname;
    if(/cdnjs|fonts/.test(h)) return r.continue();
    if(h === 'nominatim.openstreetmap.org') return J(r, {name: 'Magnolia Park', addresstype: 'suburb', address: {suburb: 'Magnolia Park', city: 'Burbank', country: 'United States', country_code: 'us'}, extratags: {}});
    if(h === 'query.wikidata.org') return J(r, {results: {bindings: []}});
    return r.abort(); });
  await pg.goto('file://' + require('path').resolve(__dirname, '..') + '/index.html'); await pg.evaluate(() => localStorage.clear()); await pg.reload(); await pg.waitForTimeout(400);
  let fails = 0; const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; };
  await pg.evaluate(() => setManual(34.18172, -118.31143)); await pg.waitForTimeout(2500);
  const long = 'A long stand-in paragraph about this place. '.repeat(60);
  const check = async (name, key, setup) => {
    await pg.evaluate(setup, long); await pg.waitForTimeout(200);
    const sel = `#areaWrap article[data-key="${key}"]`;
    await pg.click(`${sel} [data-act="areatoggle"]`); await pg.waitForTimeout(200);
    const open = await pg.evaluate(s => { const c = document.querySelector(s); const t = [...c.querySelectorAll('[data-act="areatoggle"]')];
      return {open: c.classList.contains('open'), labels: t.map(x => x.textContent), title: c.querySelector('h3 .ttl-btn')?.getAttribute('aria-expanded'), page: [...c.querySelectorAll('.actions a')].some(a => a.textContent === 'Full page' && /place\.html/.test(a.href))}; }, sel);
    console.log(name, 'open:', JSON.stringify(open));
    ok(`${name}: one Show less, at the bottom; the title is a button; its own page among the buttons`, open.open && open.labels.join('|') === 'Show less' && open.title === 'true' && open.page === (key !== 'nature'));
    if(key === 'nature') await pg.screenshot({path: OUT + '/show-less.png', clip: await pg.$eval(sel, e => { const r = e.getBoundingClientRect(); return {x: 0, y: r.y + scrollY - 40, width: 390, height: 320}; }), fullPage: true});
    await pg.click(`${sel} .ttl-btn`); await pg.waitForTimeout(200);
    ok(`${name}: a tap on the title closes it`, await pg.evaluate(s => !document.querySelector(s).classList.contains('open'), sel));
    await pg.click(`${sel} .ttl-btn`); await pg.waitForTimeout(200);
    ok(`${name}: a tap on the closed card's name opens it`, await pg.evaluate(s => document.querySelector(s).classList.contains('open'), sel));
    const bottom = `${sel} .actions [data-act="areatoggle"]`;
    await pg.$eval(bottom, e => e.scrollIntoView({block: 'center'})); await pg.waitForTimeout(100);
    await pg.click(bottom); await pg.waitForTimeout(900);
    const after = await pg.evaluate(s => { const c = document.querySelector(s), r = c.getBoundingClientRect(); return {open: c.classList.contains('open'), top: Math.round(r.top), inView: r.top >= -2 && r.top < innerHeight}; }, sel);
    console.log(name, 'closed from bottom:', JSON.stringify(after));
    ok(`${name}: bottom Show less closes and scrolls back to the card`, !after.open && after.inView);
  };
  await check('Nature', 'nature', long => { state.mode = 'nature'; applyModeUI(); state.nature = {elev: 180, speciesTotal: 612, intro: long}; state.areaGuide = {name: 'Burbank', summary: long, ground: {}}; render(); });
  await check('History', 'area:Q39561', long => { state.mode = 'history'; applyModeUI(); state.areaGuide = null;
    state.area = [{key: 'area:Q39561', qid: 'Q39561', versions: {en: {title: 'Burbank, California', extract: long, url: '#'}}, details: {facts: [['Founded', '1887']]}}]; render(); });
  // place cards in the list
  await pg.evaluate(long => { state.area = []; state.areaGuide = null; state.items.clear();
    for(let i = 0; i < 8; i++){ const k = 'Q90000' + i; state.items.set(k, {key: k, qid: k, lat: 34.18172 + i * .0004, lon: -118.31143, addedAt: 0, factsLoaded: true, chainChecked: 2,
      versions: {en: {title: 'Test place ' + i, extract: long, url: '#'}}, more: {facts: [], hist: [], events: [], factoids: []}}); }
    render(); }, long); await pg.waitForTimeout(300);
  const card = '#listWrap article[data-key="Q900003"]';
  const lessAt = async where => { await pg.click(`${card} [data-act="more"]`); await pg.waitForTimeout(250);
    const opened = await pg.$eval(card, e => e.getBoundingClientRect().height);
    if(where === 'bottom') await pg.$eval(`${card} [data-act="more"]`, e => e.scrollIntoView({block: 'center'}));
    else await pg.$eval(card, e => window.scrollBy(0, e.getBoundingClientRect().top - 120));
    await pg.waitForTimeout(150); const y0 = await pg.evaluate(() => scrollY);
    await pg.$eval(`${card} [data-act="more"]`, e => e.click()); await pg.waitForTimeout(900);   // a tap where it is (Playwright's click would scroll to it first)
    return pg.evaluate(([s, y0, opened]) => { const r = document.querySelector(s).getBoundingClientRect(); return {opened: Math.round(opened), top: Math.round(r.top), moved: Math.round(scrollY - y0), open: document.querySelector(s).classList.contains('open')}; }, [card, y0, opened]); };
  let r = await lessAt('bottom'); console.log('place card closed from the bottom:', JSON.stringify(r));
  ok('place card: closing from the bottom brings its top back on screen, near the top', r.opened > 1500 && !r.open && r.top >= 0 && r.top < 40);
  r = await lessAt('top'); console.log('place card closed with its top on screen:', JSON.stringify(r));
  ok('place card: closing with its top already on screen doesn\'t scroll', !r.open && r.moved === 0 && r.top === 120);
  // 3.87.0: a tap on the heading
  const st = s => pg.evaluate(s => { const c = document.querySelector(s); return {less: c.querySelector('.ttl-btn').getAttribute('aria-expanded') === 'true', more: c.querySelector('[data-act="more"]').textContent, page: [...c.querySelectorAll('.actions a')].some(a => a.textContent === 'Full page'), y: scrollY, on: document.activeElement?.className === 'ttl-btn' && c.contains(document.activeElement)}; }, s);
  const c0 = await st(card);
  ok('closed place card: no Full page link', !c0.less && !c0.page);
  await pg.click(`${card} .ttl-btn`); await pg.waitForTimeout(250); const c1 = await st(card);
  ok('a tap on the title opens a place card, Full page among the buttons', c1.less && c1.page && c1.more === 'Less');
  await pg.$eval(card, e => window.scrollBy(0, e.getBoundingClientRect().top - 120)); const y1 = await pg.evaluate(() => scrollY);
  await pg.screenshot({path: OUT + '/title-close.png'});
  await pg.click(`${card} .ttl-btn`); await pg.waitForTimeout(400); const c2 = await st(card);
  console.log('title tap:', y1, JSON.stringify(c2), pg.url());
  ok('a tap on the title closes it, without moving the list or leaving the page', !c2.less && c2.more === 'More' && Math.abs(c2.y - y1) < 2 && /index\.html/.test(pg.url()));
  await pg.click(`${card} .head-tap .meta`, {position: {x: 5, y: 5}}); await pg.waitForTimeout(250);
  ok('a tap on the distance line opens it too', (await st(card)).less);
  await pg.click(`${card} .ttl-btn`); await pg.waitForTimeout(250);
  await pg.click(`${card} [data-act="more"]`); await pg.waitForTimeout(250);
  await pg.focus(`${card} .ttl-btn`); await pg.keyboard.press('Enter'); await pg.waitForTimeout(250); const c3 = await st(card);
  ok('Enter on the title closes it and stays on the card', !c3.less && c3.on);
  // a day trip card
  const far = await pg.evaluate(async long => { state.farRadius = 80467; await importGuide(JSON.stringify({wander: 1, by: 'Claude', mode: 'history', topic: 'trips', area: {name: 'Trips', lat: 34.18172, lon: -118.31143}, places: [
    {name: 'Old Fort', type: 'building', lat: 34.4, lon: -118.31143, why: 'A fort.', summary: long}]})); render();
    return [...document.querySelectorAll('#listWrap .card.far')].find(a => /Old Fort/.test(a.textContent))?.dataset.key; }, long);
  const fc = `#listWrap article[data-key="${far}"]`;
  if(far){ await pg.click(`${fc} .ttl-btn`); await pg.waitForTimeout(200); const a = await st(fc); await pg.click(`${fc} .ttl-btn`); await pg.waitForTimeout(300); const z = await st(fc);
    ok('a day trip opens and closes from its title too', a.less && a.more === 'Less' && !z.less && z.more === 'More'); }
  else ok('the day trip card is shown', false);
  console.log(fails ? 'FAIL' : 'PASS'); console.log('errors', errs); await b.close(); process.exit(fails ? 1 : 0);
})();
