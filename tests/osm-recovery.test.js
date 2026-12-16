// Simulate Overpass on both hosts. Use real browser storage across a reload.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch();
  const server = await require('./serve.js')(8897);
  try {
    const page = await browser.newPage({serviceWorkers:'block'});
    const errors = [];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route(/^http/, r=>/^http:\/\/localhost:8897\/|cdnjs\.cloudflare\.com/.test(r.request().url()) ? r.continue() : r.abort());
    await page.goto('http://localhost:8897/index.html');
    await page.evaluate(async () => {
      state.mode='history';
      fetchJSON = async () => ({elements:[{type:'node',id:1,lat:34,lon:-118},{type:'node',id:2,lat:34.006,lon:-118}]});
      await fetchOSM(34,-118,new AbortController().signal,[],800);
      await osmWrites;
    });
    await page.reload();
    const results = await page.evaluate(async () => {
      const signal = new AbortController().signal;
      const out = {};
      const notice = () => {
        showNearbyNotice();
        return $('#nearbyNotice').hidden ? '' : $('#nearbyNotice span').textContent;
      };
      let calls = 0;
      const reset = (force=false) => {
        footprints.clear();
        missingSources.clear();
        osmProgress={sections:0,force};
        calls=0;
      };
      const down = async () => {calls++; throw Error('timeout');};
      fetchJSON=down;
      state.mode='history';
      reset();
      out.reuse = [(await fetchOSM(34,-118,signal,[],400)).length,calls,notice()];
      reset(true);
      out.saved = [(await fetchOSM(34,-118,signal,[],800)).length,calls,notice()];
      reset();
      out.wider = [(await fetchOSM(34,-118,signal,[],1400)).length,calls,notice()];
      state.mode='nature';
      reset();
      out.nature = [(await fetchOSMNature(34,-118,signal,[],400)).length,calls,notice()];
      state.mode='history';
      reset();
      const rows = Array.from({length:120},(_,id)=>({type:'node',lat:35,lon:-118,id}));
      fetchJSON=async ()=>({elements:rows});
      const jobs=[];
      const first=await fetchOSM(35,-118,signal,jobs,400);
      fetchJSON=down;
      await jobs[0]();
      out.followup=[first.length,notice()];
      reset();
      fetchJSON=async url=>decodeURIComponent(url).includes(',35,-118)') ? {elements:rows.slice(0,1)} : down();
      const sections=[35,36].map(lat=>({centre:{lat,lon:-118},radius:400}));
      out.split=[(await mapOSM({sections},fetchOSM,signal,[])).length,notice()];
      await osmWrites;
      reset();
      fetchJSON=down;
      const now=Date.now();
      Date.now=()=>now+2*OSM_DAY;
      out.stale=[(await fetchOSM(34,-118,signal,[],400)).length,notice()];
      reset();
      Date.now=()=>now+8*OSM_DAY;
      out.expired=[(await fetchOSM(34,-118,signal,[],400)).length,notice()];
      return out;
    });
    const saved='Showing saved OpenStreetMap results', partial='Partial OpenStreetMap results', unavailable='OpenStreetMap unavailable';
    assert.deepEqual(results,{reuse:[1,0,''],saved:[2,2,saved],wider:[0,2,unavailable],nature:[0,2,unavailable],
      followup:[120,partial],split:[1,partial],stale:[1,saved],expired:[0,unavailable]});
    assert.deepEqual(errors,[]);
    console.log('PASS errors []');
  } finally { await browser.close(); server.close(); }
})().catch(e=>{console.error(e); process.exitCode=1;});
