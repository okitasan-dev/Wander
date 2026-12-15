const {chromium} = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
    const errors = [];
    page.setDefaultTimeout(4500);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='warning' && m.text().startsWith('map ')) errors.push(m.text());});
    await page.route(/^https?:/,r=>/cdnjs/.test(r.request().url()) ? r.continue() : r.abort());
    await page.goto('file://'+require('path').resolve(__dirname,'../index.html'));
    const counts = () => page.evaluate(()=>[M.pins.size,state.nearby.length,savedMarkers.size]);
    await page.evaluate(async ()=>{
      const pos={lat:34,lon:-118};
      Object.assign(state,{pos,manual:true,mode:'history',langs:['en'],radius:402});
      window.searches=0;
      refresh=async()=>{window.searches++;render();};
      const sites=[
        {...pos,name:'Bandstand',lat:34.001},
        {...pos,name:'Former Arcade',lat:34.006,lost:true,built:'1910',gone:'1950',located:'Street frontage',
          confidence:'medium',sources:[{title:'Archive',url:'https://example.org'}],summary:'A row of shops.'},
        {...pos,name:'Market',lat:34.015}
      ];
      await importGuide(JSON.stringify({wander:1,by:'ChatGPT',area:{name:'Example',...pos},places:sites}));
      M.map.fire("dragstart");
      M.map.setView([34.006,-118],17,{animate:false});
    });
    assert.deepEqual(await counts(),[1,1,2]);
    await page.locator('.saved-marker[title="Former Arcade"]').click({timeout:4000});
    assert.match(await page.locator('.saved-preview').innerText(),/1910–1950/);
    await page.waitForFunction(()=>document.querySelector('.saved-preview').getBoundingClientRect().top > document.querySelector('#areaSearch').getBoundingClientRect().bottom);
    await page.getByRole('button',{name:'View details',exact:true}).click();
    assert.match(await page.locator('.saved-details').innerText(),/A row of shops/);
    await page.locator('.saved-details form button').click();
    await page.locator('.saved-preview').waitFor({state:'detached'});
    assert.equal(await page.evaluate(()=>searches),0);
    await page.evaluate(()=>{M.map.closePopup();setHist({status:'vanished'});});
    assert.deepEqual(await counts(),[0,0,1]);
    await page.evaluate(()=>{setHist({status:'both'});state.radius=805;render();});
    assert.deepEqual(await counts(),[2,2,1]);
    await page.evaluate(()=>{state.radius=402;render();});
    await page.click('#layerBtn');
    await page.click('#savedDiscoveries');
    assert.deepEqual(await counts(),[1,1,0]);
    await page.click('#layerBtn');
    await page.click('#savedDiscoveries');
    await page.locator('.saved-marker[title="Former Arcade"]').click();
    await page.locator('.saved-preview').getByText('Explore here').click();
    assert.deepEqual(await page.evaluate(()=>[state.pos.lat,searches,state.nearby[0].it.ai.name]),[34.006,1,'Former Arcade']);
    await page.evaluate(()=>{
      const places=Array.from({length:400},(_,i)=>({lat:35+Math.floor(i/20)*.001,lon:-118+(i%20)*.001,name:'Site'+i,sources:[]}));
      loadGuides=()=>[{id:'dense',places}];
      render();
      M.map.fire("dragstart");
      M.map.setView([35.01,-117.99],11,{animate:false});
    });
    assert.deepEqual(await counts(),[0,0,400]);
    await page.waitForFunction(()=>document.querySelector('.saved-group span')?.getAttribute('aria-label')?.endsWith('saved places'),null,{timeout:4000});
    assert.equal(await page.evaluate(()=>searches),1);
    await page.evaluate(()=>{loadGuides=()=>[];render();});
    assert.deepEqual(await counts(),[0,0,0]);
    await page.evaluate(()=>document.querySelector('#savedDiscoveries').click());
    await page.reload();
    assert.equal(await page.getAttribute('#savedDiscoveries','aria-pressed'),'false');
    assert.deepEqual(errors,[]);
    console.log('PASS errors []');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e); process.exitCode=1;});
