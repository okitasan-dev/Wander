// Keep providers pending until the test has seen the other sections on screen.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const root = 'http://localhost:8895/';
(async () => {
  const browser = await chromium.launch();
  const server = await require('./serve.js')(8895);
  const errors = [];
  try {
    const page = await browser.newPage({serviceWorkers:'block', viewport:{width:390,height:844}});
    page.setDefaultTimeout(5000);
    page.on('pageerror', e => errors.push(e.message));
    await page.route(/^https?:/, r => r.request().url().startsWith(root) || /cdnjs/.test(r.request().url()) ? r.continue() : r.abort());
    await page.goto(root+'index.html');
    await page.evaluate(() => {
      Object.assign(state, {mode:'nature', cc:'', useOsm:false});
      state.expanded.add('nature');
      const defer = () => {
        const d = {};
        d.promise = new Promise((resolve,reject) => Object.assign(d,{resolve,reject}));
        return d;
      };
      window.startSpot = lat => {
        state.pos = {lat,lon:1};
        const d = {life:defer(),gbif:defer(),water:defer(),elev:defer(),geo:defer(),soil:defer(),climate:defer()};
        loadSoil = () => d.soil.promise;
        loadClimate = () => d.climate.promise;
        loadWatershed = () => d.water.promise;
        loadQuakes = loadSkyline = groupCounts = loadSeason = loadPlants = async () => null;
        gbifSpecies = async (a,b,c,group) => group ? {species:new Map()} : d.gbif.promise;
        enrichTaxa = async () => {};
        inatJSON = () => d.life.promise;
        fetchJSON = url => url.includes('elevation') ? d.elev.promise : d.geo.promise;
        d.done = loadNature(lat,1);
        return d;
      };
      window.observations = {total_results:1,results:[{count:3,taxon:{id:1,name:'Quercus alba'}}]};
      window.records = {species:new Map([['Quercus alba',8],['Acer rubrum',5]])};
      window.first = startSpot(10);
      first.elev.resolve({elevation:[32]});
      first.life.resolve(observations);
    });
    const shown = text => page.locator('#areaWrap').getByText(text,{exact:false}).first().waitFor();
    await shown('above sea level');
    await shown('Quercus alba');
    await page.evaluate(() => {
      first.geo.resolve({success:{data:[{name:'Fixture formation'}]}});
      first.soil.resolve({name:'Fixture soil'});
      first.climate.reject(new Error('offline'));
      first.gbif.resolve(records);
    });
    await shown('Fixture formation');
    await shown('Fixture soil');
    await shown('Acer rubrum');
    assert.deepEqual(await page.evaluate(() => [state.nature.loading,state.nature.species.map(s=>s.count)]),[true,[8,5]]);
    await page.evaluate(async () => {
      window.second = startSpot(20);
      first.water.resolve({watershed:'Obsolete'});
      await first.done;
      second.gbif.resolve(records);
      second.water.resolve({watershed:'New creek'});
      second.geo.reject(new Error('no map'));
    });
    await shown('New creek');
    await shown('2 species recorded within');
    assert.doesNotMatch(await page.locator('#areaWrap').innerText(),/Obsolete|0 species recorded/);
    await page.evaluate(async () => {
      second.life.resolve(observations);
      second.elev.reject(new Error('no elevation'));
      await second.done;
    });
    assert.deepEqual(await page.evaluate(() => [state.nature.loading,state.nature.species.map(s=>s.count)]),[false,[8,5]]);
    assert.equal(await page.evaluate(async () => {
      state.mode='history';
      second.soil.resolve({name:'Obsolete'});
      await new Promise(resolve => setTimeout(resolve,0));
      return !!state.nature.soil;
    }),false);
    console.log('ok   independent sections, both species orders, failures, location and mode changes');

    // Hold all Wikidata queries and, for the primary-photo case, the gallery too.
    for(const fallback of [false,true]){
      const claim = value => [{mainsnak:{datavalue:{value}}}];
      const held = [];
      await page.route('https://**/*', r => {
        const u = new URL(r.request().url());
        const json = data => r.fulfill({headers:{'access-control-allow-origin':'*'},json:data});
        if(u.hostname==='www.wikidata.org') return json({entities:{Q1:{labels:{en:{value:'Test hall'}},
          claims:{P18:claim('Hall.jpg'),P373:claim('Halls')}}}});
        if(u.hostname==='query.wikidata.org'){ held.push(r); return; }
        if(u.hostname!=='commons.wikimedia.org') return r.abort();
        const category = u.searchParams.has('generator');
        if(category && !fallback){ held.push(r); return; }
        if(!category && fallback) return r.abort();
        return json({query:{pages:[{title:category?'File:Alternate.jpg':'File:Hall.jpg',
          imageinfo:[{mime:'image/jpeg',width:900,height:500,url:root+'icons/icon-512.png',descriptionurl:'https://example.org/credit'}]}]}});
      });
      await page.goto(root+'place.html?id=Q1&lang=en',{waitUntil:'domcontentloaded'});
      await page.locator('#hero:not([hidden])').waitFor();
      await page.locator('#heroImg').evaluate(img => img.decode());
      assert.equal(await page.locator('#heroImg').getAttribute('alt'),fallback?'Alternate':'Hall');
      assert.ok(held.length);
      await Promise.all(held.map(r=>r.abort()));
      await page.unroute('https://**/*');
    }
    assert.deepEqual(errors,[]);
    console.log('PASS primary and fallback photos before history, errors []');
  } finally { await browser.close(); server.close(); }
})().catch(e=>{ console.error(e); process.exitCode=1; });
