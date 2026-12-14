// Pan while Wikipedia is pending, then search an overlapping phone viewport.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route(/^https?:/, r => /cdnjs/.test(r.request().url()) ? r.continue() : r.abort());
    await page.goto('file://' + require('path').resolve(__dirname, '../index.html'));
    await page.evaluate(() => {
      Object.assign(state,{pos:{lat:34,lon:-118},watchId:42,manual:false,mode:'history',
        radius:100,useWd:false,useOsm:false,langs:['en'],userLang:'en'});
      loadArea = async () => { state.place = 'Test'; };
      loadTrips = async () => {};
      loadPhotos = fetchVoyage = async () => [];
      render();
      M.follow = false;
      M.map.setView([34.005,-118],16,{animate:false});
      const size = M.map.getSize();
      function place(title,x,y){
        const p = M.map.containerPointToLatLng([x,y]);
        return {title,coordinates:[{lat:p.lat,lon:p.lng}],extract:'A historic building.'};
      }
      const pages = [place('Old Hall',size.x-2,2),place('Outside',-5,size.y/2)];
      window.calls = [];
      nearbyJSON = async (source,url) => {
        calls.push(new URL(url).searchParams.get('ggscoord'));
        if(calls.length === 1) await new Promise(resolve => {window.finish = resolve;});
        return {query:{pages}};
      };
    });
    assert.equal(await page.evaluate(() => calls.length),0);
    await page.click('#areaSearch',{timeout:3000});
    await page.waitForFunction(() => window.finish);
    await page.evaluate(() => {
      M.map.panBy([80,0],{animate:false});
      onFix(34.0001,-118,5);
      finish();
    });
    const settled = () => page.waitForFunction(() => !state.loading);
    await settled();
    const results = () => page.evaluate(() => [[...state.cards.keys()],[...M.pins.keys()]]);
    assert.deepEqual(await results(),[['en:Old Hall'],['en:Old Hall']]);
    assert.equal(await page.evaluate(() => calls.length === 1 && Math.abs(mapScan.centre.lat-34.005)<.00002),true);
    await page.click('#areaSearch',{timeout:3000});
    await settled();
    assert.deepEqual(await results(),[['en:Old Hall'],['en:Old Hall']]);
    await page.click('#recenterBtn',{timeout:3000});
    await settled();
    assert.deepEqual(await page.evaluate(() => [mapScan,state.pos.lat,state.watchId,state.radius,M.follow,state.lastLoad.lat]),
      [null,34.0001,42,100,true,34.0001]);
    await page.evaluate(() => {
      window.sections = [];
      state.useOsm = true;
      fetchOSM = async (lat,lon,signal,more,radius) => {
        sections.push(radius);
        return [{type:'node',id:1,lat:34,lon:-118,tags:{historic:'building',name:'Old Museum'}}];
      };
      M.map.setZoom(14,{animate:false});
    });
    await page.click('#areaSearch',{timeout:3000});
    await settled();
    assert.equal(await page.evaluate(() => sections.length === 4 && sections.every(r => r <= 1500)),true);
    assert.equal(await page.locator('#listWrap article[data-key="osm:node/1"]').count(),1);
    await page.evaluate(() => M.map.setZoom(10,{animate:false}));
    assert.match(await page.textContent('#areaSearch'),/Zoom in/);
    assert.deepEqual(errors,[]);
    console.log('PASS errors []');
  } finally { await browser.close(); }
})();
