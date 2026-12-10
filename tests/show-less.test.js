// Open area cards have a "Show less" right under the heading; closing from the bottom one scrolls back up to the card.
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
      return {open: c.classList.contains('open'), labels: t.map(x => x.textContent), topFirst: t[0] && t[0].closest('.actions.top') && t[0].getBoundingClientRect().top - c.getBoundingClientRect().top}; }, sel);
    console.log(name, 'open:', JSON.stringify(open));
    ok(`${name}: Show less at the top and the bottom`, open.open && open.labels.join('|') === 'Show less|Show less' && open.topFirst < 150);
    if(key === 'nature') await pg.screenshot({path: OUT + '/show-less.png', clip: await pg.$eval(sel, e => { const r = e.getBoundingClientRect(); return {x: 0, y: r.y + scrollY - 40, width: 390, height: 320}; }), fullPage: true});
    await pg.click(`${sel} .actions.top [data-act="areatoggle"]`); await pg.waitForTimeout(200);
    ok(`${name}: top Show less closes it`, await pg.evaluate(s => !document.querySelector(s).classList.contains('open'), sel));
    await pg.click(`${sel} [data-act="areatoggle"]`); await pg.waitForTimeout(200);
    const bottom = `${sel} .actions:not(.top) [data-act="areatoggle"]`;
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
    for(let i = 0; i < 8; i++){ const k = 'Q90000' + i; state.items.set(k, {key: k, qid: k, lat: 34.18172 + i * .0004, lon: -118.31143, addedAt: 0, factsLoaded: true, chainChecked: true,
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
  // with the year panel pinned at the top, the card comes back just under it
  await pg.evaluate(() => { state.thenYear = 2020; state.thenShow.add('unk'); render(); }); await pg.waitForTimeout(300);   // the stand-in places have no year: open that fold
  r = await lessAt('bottom');
  const panel = await pg.evaluate(() => Math.round(document.querySelector('.then-panel').getBoundingClientRect().bottom)); console.log('with the year panel:', JSON.stringify(r), 'panel bottom', panel);
  ok('…with What stood here on, it stops just under the pinned year panel', r.top >= panel && r.top < panel + 40);
  await pg.evaluate(() => { state.thenYear = null; render(); });
  console.log(fails ? 'FAIL' : 'PASS'); console.log('errors', errs); await b.close(); process.exit(fails ? 1 : 0);
})();
