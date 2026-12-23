// Controlled provider responses. Count only nearby discovery requests, not photos or card enrichment.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch();
  const server = await require('./serve.js')(8896);
  try {
    const page = await browser.newPage({serviceWorkers:'block'});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route(/^http/, r => /^http:\/\/localhost:8896\/|cdnjs/.test(r.request().url()) ? r.continue() : r.abort());
    await page.goto('http://localhost:8896/index.html');
    const report = await page.evaluate(async () => {
      const pos = {lat:34,lon:-118};
      Object.assign(state,{mode:'history',pos,langs:['en'],userLang:'en',radius:800});
      const result = {};
      const point = (i,lat=34) => ({title:'Union Hall '+i,coordinates:[{lat,lon:-118}]});
      const pages = (start,n) => Array.from({length:n},(_,i)=>point(start+i));
      let calls=0, release;
      const blocked = new Promise(done => {release=done;});
      nearbyJSON = async (source,url) => {
        calls++;
        if(new URL(url).searchParams.has('ggscontinue')){
          await blocked;
          return {query:{pages:pages(19,20)}};
        }
        return {query:{pages:pages(0,20)},continue:{ggscontinue:'page2'}};
      };
      const start = performance.now();
      const pending = loadNearby(34,-118);
      while(calls < 2 && performance.now()-start < 3000) await sleep(10);
      result.firstMs = Math.round(performance.now()-start);
      result.first = state.cards.size;
      release();
      await pending;
      result.dense = [calls,state.items.size,state.cards.size];
      await geosearch('en',34,-118,800);
      result.retrace = calls;

      footprints.clear(); calls=0;
      nearbyJSON = async source => {
        calls++;
        if(source==='Wikidata') return {results:{bindings:[]}};
        return {query:{pages:[point(1),point(2,34.0085)]}};
      };
      fetchJSON = async () => {calls++;return {elements:[]};};
      const walk = async lat => {
        const [wiki] = await Promise.all([geosearch('en',lat,-118,800),fetchOSM(lat,-118),fetchWDAround(lat,-118)]);
        return [calls,wiki.length];
      };
      result.walk = [];
      for(const lat of [34,34.002,34.005,34]) result.walk.push(await walk(lat));
      await geosearch('fr',34,-118,800);
      state.mode='nature'; await geosearch('fr',34,-118,800);
      state.userLang='fr'; await geosearch('fr',34,-118,800);
      for(const entry of footprints.keys()) entry.time -= 610000;
      await geosearch('fr',34,-118,800);
      result.isolation = calls;
      state.mode='history'; footprints.clear(); calls=0;
      nearbyJSON = async () => {
        if(++calls===1) throw new Error('provider unavailable');
        return {query:{pages:[]}};
      };
      for(let i=0;i<3;i++) await geosearch('en',34,-118,800).catch(()=>{});
      result.failureThenEmpty = calls;
      calls=0;
      fetchJSON = async url => {
        calls++;
        const count = decodeURIComponent(url).includes('tags 240;') ? 148 : 120;
        return {elements:Array.from({length:count},(_,id)=>({type:'node',id,...pos}))};
      };
      const jobs = [];
      const first = await fetchOSM(34,-118,null,jobs);
      const extra = await jobs[0]();
      const cached = await fetchOSM(34,-118);
      result.osm = [calls,first.length,extra.length,cached.length];

      // A response with an Overpass warning is usable but cannot prove coverage.
      await osmWrites;
      await caches.delete(OSM_CACHE);
      footprints.clear(); calls=0;
      fetchJSON = async () => ++calls===1 ? {remark:'timeout',elements:first.slice(0,1)} : {elements:[]};
      for(let i=0;i<3;i++) await fetchOSM(34,-118);
      result.partial = calls;
      footprints.clear(); calls=0;
      const cancelled = new AbortController();
      nearbyJSON = async () => { calls++; cancelled.abort(); return {query:{pages:[]}}; };
      await geosearch('en',34,-118,800,cancelled.signal);
      await geosearch('en',34,-118,800);
      result.cancelled = calls;

      // No cursor: widen once. A capped list cannot satisfy a shifted search.
      footprints.clear();
      const limits=[];
      nearbyJSON = async (_,url) => {
        const n = Number(new URL(url).searchParams.get('ggslimit'));
        limits.push(n);
        return {query:{pages:pages(0,n)}};
      };
      const more=[];
      await geosearch('en',34,-118,800,null,more);
      const widened = await more[0]();
      await geosearch('en',34.001,-118,800);
      result.noCursor = [limits,widened.pages.length];
      const original = samePlaceCard;
      let comparisons=0;
      samePlaceCard = (...args) => {comparisons++;return original(...args);};
      result.timing = [];
      for(const size of [250,1000,2000]){
        state.items.clear();
        for(let i=0;i<size;i++) state.items.set(String(i),{key:String(i),lat:34+i*.0004,lon:-118,
          versions:{en:{title:'Union Hall '+i}},facts:[]});
        const start=performance.now();
        mergeDupes();
        const cold=performance.now();
        comparisons=0;
        mergeDupes();
        result.timing.push([size,Math.round(cold-start),Math.round(performance.now()-cold),comparisons]);
      }
      state.items.get('1').versions.en.title='Union Hall 0';
      mergeDupes();
      result.changed=[state.items.size,comparisons];
      return result;
    });
    console.log(report);
    assert.equal(report.first,20);
    assert.deepEqual(report.dense,[3,39,39]);   // two Wikipedia pages, then the best-known places further out
    assert.equal(report.retrace,3);
    assert.deepEqual(report.walk,[[5,1],[5,2],[10,2],[10,1]]);
    assert.equal(report.isolation,14);
    assert.equal(report.failureThenEmpty,2);
    assert.deepEqual(report.osm,[2,120,28,148]);
    assert.equal(report.partial,2);
    assert.equal(report.cancelled,2);
    assert.deepEqual(report.noCursor,[[20,40,20],20]);
    assert.ok(report.timing.every(row=>row[3]===0));
    assert.equal(report.changed[0],1999);
    assert.ok(report.changed[1]>0 && report.changed[1]<2000);
    assert.deepEqual(errors,[]);
    console.log('PASS errors []');
  } finally {await browser.close(); server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
