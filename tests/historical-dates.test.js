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
    async function check(year, keys){
      const result = await page.evaluate(y => {
        state.thenYear = y; render();
        return [[...state.cards.keys()], [...M.pins.keys()], !!M.pins.get('old')?.options.icon.options.html.includes('vanished')];
      },year);
      assert.deepEqual(result,[keys,keys,keys.includes('old')]);
    }
    await check(1900,[]);
    await check(1949,['old']);
    await check(1950,['new']);
    await page.click('.then-panel [data-only="vanished"]');
    assert.equal(await page.locator('#listWrap article').count(),0);
    await check(1950,[]);
    await check(null,['old']);
    await check(1920,['old']);
    await page.click('.then-panel [data-only="standing"]');
    await check(1920,[]);
    await check(1950,['new']);
    await page.click('.then-panel [data-only="all"]');
    await check(1949,['old']);
    assert.deepEqual(errors,[]);
    console.log('PASS errors []');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exitCode=1; });
