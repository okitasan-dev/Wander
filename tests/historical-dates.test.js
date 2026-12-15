// Phase 5. Compare the cards with the actual map markers at year boundaries.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
(async () => {
  const server = await require('./serve.js')(8894);
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({viewport:{width:390,height:844}, serviceWorkers:'block'});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route(/^https?:/, r => /localhost|cdnjs/.test(r.request().url()) ? r.continue() : r.abort());
    await page.goto('http://localhost:8894/index.html');
    await page.route('https://query.wikidata.org/**', r => {
      const bindings = [['Est.',1880,9],['Opened',1950,9],['Closed',1980,9],['Closed or demolished',1990,8]]
        .map(([kind,y,p]) => ({item:{value:'http://www.wikidata.org/entity/Q1'}, dateKind:{value:kind},
          t:{value:y+'-01-01T00:00:00Z'}, p:{value:String(p)}}));
      return r.fulfill({headers:{'access-control-allow-origin':'*'},json:{results:{bindings}}});
    });
    const structured = await page.evaluate(async () => {
      const it = {qid:'Q1',facts:[]};
      await factsFor([it]);
      const h = historyOf(it);
      it.facts[1] = 'Opened 1955';
      return [h.start.y,h.end.y,h.end.approximate,historyOf(it).start.y];
    });
    assert.deepEqual(structured,[1950,1990,true,1955]);
    const evidence = await page.evaluate(() => {
      const dates = (facts, lead='', guide) => placeDates(facts, [], lead, 'US', guide);
      const h = dates(['Built 1950'], 'The society was founded in 1880. Its current hall was built in 1950.');
      const disputed = dates(['Built 1910'], 'Built in 1905.', {built:'1907'});
      const old = dates(['Built 1910','Closed 1940','Demolished 1950']);
      return [h.start.y, h.events.some(e => e.kind === 'Founded' && e.y === 1880),
        dates(['Founded 1880']).start?.y ?? null, dates(['Founded 1880','Moved here 1920']).start.y,
        dates(['Built 1900','Rebuilt 1960']).start.y, old.end.y,
        dates(['Built 1900','Closed 1940']).end?.y ?? null, dates(['Opened 1900','Closed 1940']).end.y,
        disputed.start.y, disputed.conflict, dates(['Built circa 1920']).start.approximate,
        dates(['Built 1500 seats']).start?.y ?? null,
        tlMoments({guide:{built:'1910', gone:'1950'}}).map(e => e.y).sort()];
    });
    assert.deepEqual(evidence,[1950,true,null,1920,1960,1950,null,1940,1910,true,true,null,[1910,1950]]);
    await page.evaluate(() => {
      state.pos = {lat:34.1,lon:-118.2}; state.mode = 'history'; state.items.clear();
      for(const [key,facts,extract] of [
        ['old',['Built 1910','Closed 1940','Demolished 1950'],''],
        ['new',['Built 1950'],'The society was founded in 1880. Its current hall was built in 1950.']
      ]) state.items.set(key, {key, lat:34.101, lon:-118.2, facts, factsLoaded:true, chainChecked:2,
        versions:{en:{title:'Society Hall',extract,url:'#'}}});
    });
    // 3.76.0 Then and now: Still here · Vanished · Both, vanished places by when they first existed (50 years ago by default)
    await page.evaluate(() => {
      const P = (key, facts, extra = {}) => state.items.set(key, {key, lat:34.101, lon:-118.2, facts, factsLoaded:true, chainChecked:CHAIN_V,
        versions:{en:{title:extra.title || 'Society Hall', extract:'', url:'#'}}, ...extra});
      P('theatre', ['Built 1912','Demolished 1968'], {title:'Grand Theatre'});
      P('theatre71', ['Built 1971'], {title:'Grand Theatre', lat:34.10102});
      P('only37', ['Closed 1937'], {title:'Palms Club'});
      P('chain', ['Opened 2004','Closed 2019'], {title:'Burrito Shop'});
      P('nodate', ['Demolished'], {title:'Old Mill', lostSite:true});
      P('bank', ['Built 1931','Previous use: bank'], {title:'First National Bank'});
      state.hist = {status:'both', before:50, undated:true}; render();
    });
    const shown = () => page.evaluate(() => [[...state.cards.keys()].sort(), [...M.pins.keys()].sort()]);
    async function check(hist, keys){
      await page.evaluate(h => setHist(h), hist);
      const [cards, pins] = await shown();
      assert.deepEqual(cards, [...keys].sort(), JSON.stringify(hist)); assert.deepEqual(pins, [...keys].sort());
    }
    // Both, from before 1976: the 2004 burrito shop is the only one left out; the 1912 theatre and its 1971 replacement both show
    await check({}, ['new','old','theatre','theatre71','only37','nodate','bank']);
    assert.ok(await page.evaluate(() => M.pins.get('theatre').options.icon.options.html.includes('vanished')));
    assert.deepEqual(await page.evaluate(() => ['bank','theatre71'].map(k =>
      M.pins.get(k).options.icon.options.html.includes('vanished'))), [true,false]);
    await check({status:'vanished'}, ['old','theatre','only37','nodate','bank']);
    await check({status:'standing'}, ['new','theatre71']);
    await check({status:'vanished', before:0}, ['old','theatre','only37','nodate','bank','chain']);
    // from before 1926: the 1937-only club may be older, so it counts as undated rather than out
    await check({status:'vanished', before:100}, ['old','theatre','only37','nodate']);
    const tags = await page.evaluate(() => ['nodate','only37','old'].map(k => document.querySelector(`#listWrap article[data-key="${k}"] .undated`)?.textContent || ''));
    assert.deepEqual(tags, ['date unknown','opening date unknown','']);
    await check({status:'vanished', before:100, undated:false}, ['old','theatre']);
    // grouped by when they went, the unknown last, and the pins numbered to match
    await check({status:'vanished', before:0, undated:true}, ['old','theatre','only37','nodate','bank','chain']);
    const groups = await page.evaluate(() => [[...document.querySelectorAll('#listWrap .gone-head')].map(h => h.firstChild.textContent.trim()),
      [...document.querySelectorAll('#listWrap article.card')].map(a => a.dataset.key), [...M.pins.keys()]]);
    assert.deepEqual(groups[0], ['Gone in the 1930s','Gone in the 1950s','Gone in the 1960s','Gone in the 2010s','When it went isn’t known']);
    assert.deepEqual(groups[1].slice(0,2), ['only37','old']);
    // the line over the list and the sheet
    const line = await page.evaluate(() => document.querySelector('.hist-line')?.innerText.replace(/\s+/g,' '));
    assert.match(line, /Vanished only.*Vanished any time.*6 places.*Reset/);
    await page.click('[data-tool="then"]');
    const sheet = await page.evaluate(() => [$('#histSheet').open, [...document.querySelectorAll('#histBody button[aria-pressed="true"]')].map(b => b.dataset.v), $('#histNote').textContent]);
    assert.deepEqual(sheet.slice(0,2), [true, ['vanished','0']]);
    const undated = page.locator('#histBody [data-hist="undated"]');
    await undated.uncheck();
    const dated = ['bank','chain','old','only37','theatre'];
    assert.deepEqual(await shown(), [dated,dated]);
    assert.match(await page.textContent('#histNote'), /5 of 6 vanished/);
    await undated.check();
    assert.match(await page.textContent('#histNote'), /6 of 6 vanished/);
    await page.click('#histBody [data-hist="before"][data-v="50"]');
    assert.equal(await page.evaluate(() => state.hist.before), 50);
    await page.click('#histDone');
    // zero results says so and offers a way out
    await page.evaluate(() => { for(const k of ['old','theatre','only37','nodate','bank','chain']) state.items.delete(k); setHist({status:'vanished', before:50}); });
    assert.match(await page.evaluate(() => document.querySelector('#listWrap .empty')?.innerText), /No vanished places from before \d{4} found here yet/);
    await page.click('#listWrap .empty [data-tool="then"]');
    assert.ok(await page.evaluate(() => $('#histSheet').open));
    // remembered after a reload; an older saved Show only Still standing / Vanished carries over once
    await page.reload();
    assert.deepEqual(await page.evaluate(() => state.hist), {status:'vanished', before:50, undated:true, uncertain:false});
    await page.evaluate(() => { localStorage.removeItem('wander.hist'); localStorage.setItem('wander.only', JSON.stringify(['standing','photo'])); });
    await page.reload();
    assert.deepEqual(await page.evaluate(() => [state.hist.status, [...state.only], JSON.parse(localStorage.getItem('wander.only'))]), ['standing',['photo'],['photo']]);
    assert.deepEqual(errors,[]);
    console.log('PASS errors []');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exitCode=1; });
