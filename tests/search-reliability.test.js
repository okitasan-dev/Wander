// Deterministic slow and failed providers, with the real refresh and merge functions.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route(/^https?:/, r => /cdnjs/.test(r.request().url()) ? r.continue() : r.abort());
    await page.goto('file://' + require('path').resolve(__dirname, '../index.html'));
    const gaps = await page.evaluate(async () => {
      const times = [], original = window.fetch;
      window.fetch = async () => {
        times.push(performance.now());
        return new Response('{}',{status:times.length===2 ? 503 : 200});
      };
      await Promise.allSettled([1,2,3].map(lat => nominatim('reverse',{lat,lon:1})));
      window.fetch = original;
      return times.slice(1).map((t,i)=>Math.round(t-times[i]));
    });
    console.log('Start gaps in ms',gaps);
    assert.equal(gaps.length,2);
    assert.ok(gaps.every(ms => ms >= 1000));
    const result = await page.evaluate(async () => {
      const pos = {lat:34,lon:-118};
      Object.assign(state,{pos,mode:'history',cc:'jp',city:'Kyoto',place:'Kyoto',langs:['ja'],userLang:'en',useWd:false,useOsm:true});
      let finishOSM, failArea, trips = 0;
      const osm = new Promise(resolve => {finishOSM = resolve;});
      const area = new Promise(resolve => {failArea = resolve;});
      const calls = [];
      window.fetch = async (url, options) => {
        const host = new URL(url).hostname;
        calls.push(host);
        if(host.includes('nominatim')) return area;
        if(host.includes('overpass')) return osm;
        return new Response(JSON.stringify({query:{pages:[]},results:{bindings:[]}}));
      };
      loadTrips = async () => {trips++;};
      fetchVoyage = async () => [{...pos,kind:'see',title:'Town Hall',lang:'en',text:'Guide description'}];
      const complete = refresh();
      await sleep(30);
      const parallel = calls.some(h=>h.includes('overpass'));
      failArea(new Response('',{status:503}));
      for(let n=0;n<100 && !state.items.size;n++) await sleep(20);
      const early = state.loading && trips===1 && !!document.querySelector('#listWrap article[data-key^="voy"]');
      finishOSM(new Response(JSON.stringify({elements:[{...pos,id:1,type:'node',tags:{historic:'building',name:'Town Hall'}}]})));
      await complete;
      const row = state.items.get('osm:node/1');
      return {parallel,early,city:state.city,cc:state.cc,lang:state.langs, count:state.items.size,
        text:row?.voyText, wikipedia:calls.includes('en.wikipedia.org')};
    });
    console.log(result);
    assert.deepEqual(result,{parallel:true,early:true,city:'',cc:'',lang:['en'],count:1,text:'Guide description',wikipedia:true});
    const stopped = await page.evaluate(async () => {
      let requests=0, aborted=0;
      window.fetch = (url,{signal}) => new Promise((resolve,reject) => {
        requests++;
        signal.addEventListener('abort',()=>{aborted++; reject(new DOMException('aborted','AbortError'));});
      });
      const pending = refresh(true, true);   // explicitly request live OSM despite the complete cached circle
      await sleep(40); cancelSearch(); await pending;
      return requests>0 && requests===aborted && !state.loading;
    });
    assert.ok(stopped);
    assert.deepEqual(errors,[]);
    console.log('PASS errors []');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e); process.exitCode=1;});
