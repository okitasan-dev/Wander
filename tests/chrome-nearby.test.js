// An installed Chrome window and a shorter browser tab share a failed search.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
(async()=>{
  const server=await require('./serve')(8878);
  const browser=await chromium.launch();
  try{
    const ctx=await browser.newContext({viewport:{width:1180,height:680},serviceWorkers:'block'});
    const errors=[], hosts=[];
    ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
    await ctx.route(/^https?:/,r=>{
      const {hostname}=new URL(r.request().url());
      if(/localhost|cdnjs/.test(hostname)) return r.continue();
      const send=body=>r.fulfill({status:200,headers:{'access-control-allow-origin':'*'},body});
      if(hostname.includes('openhistoricalmap')) return send('{"elements":[]}');
      if(hostname.includes('overpass')){
        hosts.push(hostname);
        return send(hosts.length===1 ? '<?xml version="1.0"?><html><body>Busy</body></html>' :
          '<?xml version="1.0"?><osm><node id="1" lat="34.001" lon="-118"><tag k="name" v="Old Hall"/><tag k="historic" v="building"/></node><way id="2"><center lat="34.002" lon="-118"/><tag k="name" v="Town Museum"/><tag k="tourism" v="museum"/></way></osm>');
      }
      if(hostname.includes('nominatim')) return send('{"address":{"country_code":"us","city":"Example"}}');
      return send('{"query":{"pages":[]},"results":{"bindings":[]},"features":[]}');
    });
    const app=await ctx.newPage(), url='http://localhost:8878/index.html';
    const cdp=await ctx.newCDPSession(app);
    await cdp.send('Emulation.setEmulatedMedia',{features:[{name:'display-mode',value:'standalone'}]});
    await app.goto(url);
    const radius = p=>p.evaluate(()=>[state.radius,$('#radius').value,$('#nearbyRadius').value]);
    assert.deepEqual(await radius(app),[3219,'3219','3219']);
    await app.evaluate(()=>localStorage.setItem('wander.session',JSON.stringify({
      v:1,manual:true,pos:{lat:34,lon:-118},savedAt:Date.now(),items:[],missingSources:['OpenStreetMap']
    })));
    await app.reload();
    await app.waitForFunction(()=>!state.loading && M.pins.size>=2,null,{timeout:10000});
    assert.equal(new Set(hosts).size,2);
    assert.match(await app.innerText('main'),/Old Hall/);
    assert.match(await app.innerText('main'),/Town Museum/);
    assert.equal(await app.locator('#nearbyNotice').isVisible(),false);
    await app.evaluate(()=>saveSession());
    const tab=await ctx.newPage();
    await tab.setViewportSize({width:1180,height:540});
    await tab.goto(url);
    for(const p of [app,tab]){
      assert.equal(await p.evaluate(()=>document.documentElement.matches('html.wide.has-map') && M.pins.size>=2),true);
    }
    await tab.selectOption('#nearbyRadius','805');
    await tab.reload();
    assert.deepEqual(await radius(tab),[805,'805','805']);
    assert.deepEqual(errors,[]);
    console.log('PASS shared search recovery, XML pins and short Chrome tab');
  }finally{await browser.close();server.close();}
})().catch(e=>{ console.error(e); process.exitCode=1; });
