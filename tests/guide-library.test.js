// Synthetic replies, including a guide generated before switching focus and location.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
    const errors = [];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route(/^https?:/,r=>/cdnjs/.test(r.request().url()) ? r.continue() : r.abort());
    await page.goto('file://'+require('path').resolve(__dirname,'../index.html'));
    const info = await page.evaluate(async ()=>{
      const pos = {lat:34,lon:-118};
      Object.assign(state,{pos,manual:true,city:'Example City',region:'California',cc:'us',mode:'history',langs:['en']});
      store.set('guideFocus.history','vanished');
      openGuide();
      const metadata = () => JSON.parse($('#gPrompt').value.match(/"research":(\{[^}]+\})/)[1]);
      const original = metadata();
      const guide = (name,lat,research,site,part=1,parts=1) => JSON.stringify({wander:1,area:{name,lat,lon:-118},
        by:'Claude',research,part,parts,places:[{name:site,lat,lon:-118,themes:['film'],summary:'A local landmark.'}]});
      store.set('guideFocus.history','film'); updateGuideSheet();
      const second = {...metadata(),depth:'deep'};
      await importGuide(guide('North End',34,original,'Hall',1,2)+'\n'+guide('North End',34,original,'Library',2,2));
      await importGuide(guide('North End',34,second,'Hall'));
      await importGuide(guide('South End',33.96,{...second,lat:33.96},'Arcade'));
      await importGuide(guide('Older guide',37,undefined,'Mill'));
      updateGuideSheet();
      const g = loadGuides().find(x=>x.area.name==='North End');
      return [g.count,g.places.length,g.imports.map(r=>[r.focus,r.depth,r.by,r.added,r.updated]),backupData().data.guides.length];
    });
    assert.deepEqual(info,[2,2,[['vanished','quick','claude',2,0],['film','deep','claude',0,1]],3]);
    assert.match(await page.textContent('#gNearby'),/Vanished places/);
    assert.match(await page.textContent('#gNearby'),/Film & TV/);
    // 3.87.0: a small dot on a focus already researched here (which AI is in the list below); the phone's own checkmark is only for the picked one
    const dots = () => page.evaluate(()=>[...document.querySelectorAll('#gFocus option')].map(o=>o.textContent).filter(t=>/[^\x00-\x7f]/.test(t)));
    assert.deepEqual((await dots()).map(t=>t.replace(/^.* /,'')),['•','•']);
    assert.match(await page.textContent('#gNearby'),/Claude · /);
    const kept = await page.evaluate(()=>localStorage['wander.guides']);
    await page.evaluate(()=>{ const l = loadGuides(), g = l.find(x=>x.area.name==='North End'), f = g.imports.find(r=>r.focus==='film');
      g.imports.push({...f, by:'chatgpt', at: f.at-1}); nearbyResearch(l,'land',800); });
    assert.ok((await dots()).includes('Film & TV locations •'), (await dots()).join('|'));
    assert.match(await page.textContent('#gNearby'),/Claude & ChatGPT · /);
    assert.equal(await page.evaluate(()=>localStorage['wander.guides']),kept);
    await page.evaluate(()=>{ document.querySelector('#gNearby').open = true; }); await page.locator('#gNearby').screenshot({path: __dirname+'/out/focus-nearby.png'});
    await page.locator('#gFocusRow').screenshot({path: __dirname+'/out/focus-row.png'});
    await page.evaluate(()=>{state.pos.lat=34.01; updateGuideSheet();});
    assert.match(await page.textContent('#gNearby'),/Partial overlap/);
    await page.evaluate(()=>{state.pos.lat=34; updateGuideSheet();});
    await page.click('#gSavedBtn');
    assert.equal(await page.locator('.gcity').count(),2);
    assert.equal(await page.locator('.gcity').first().locator('.gentry').count(),2);
    await page.fill('#gSearch','vanished');
    assert.equal(await page.locator('.gentry').count(),1);
    await page.click('.gentry summary');
    assert.match(await page.innerText('#gList'),/Deep dive/);
    assert.equal(await page.evaluate(()=>$('#guide .sheet-body').scrollWidth <= $('#guide .sheet-body').clientWidth),true);
    const download = page.waitForEvent('download');
    await page.click('[data-guide-export]');
    const data = JSON.parse(require('node:fs').readFileSync(await (await download).path(),'utf8'));
    assert.deepEqual(Object.keys(data.data),['guides']);
    assert.equal(data.data.guides[0].imports.length,2);
    await page.click('[data-fresh]');
    assert.equal(await page.evaluate(()=>loadGuides().find(g=>g.area.name==='North End').imports.length),1);
    await page.click('#gUndo');
    assert.equal(await page.locator('.gentry').count(),1);
    await page.fill('#gSearch','Mill');
    assert.match(await page.textContent('#gList'),/Focus unknown/);
    assert.match(await page.textContent('#gList'),/Includes Film/);
    await page.fill('#gSearch','');
    await page.selectOption('#gOrder','az');
    assert.equal(await page.locator('.gcity').count(),2);
    await page.evaluate(()=>{
      const pin = {id:'pin',area:{name:'Dropped pin'},imports:[{added:1}],places:[
        {name:'Hill Temple',localName:'山寺',kind:'Buddhist temple',summary:'A hillside sanctuary.'}]};
      guideLibrary([pin]);
    });
    assert.match(await page.textContent('.gcity > summary'),/1 place · Hill Temple/);
    assert.match(await page.textContent('.gentry summary'),/Hill Temple.*山寺 · Buddhist temple/);
    assert.match(await page.textContent('.gentry'),/A hillside sanctuary/);
    assert.doesNotMatch(await page.textContent('#gList'),/Focus unknown|1 places/);
    await page.evaluate(()=>guideLibrary());
    await page.setViewportSize({width:1024,height:768});
    await page.fill('#gSearch','Older guide');
    await page.click('.gentry summary');
    await page.evaluate(()=>{ window.requests=[]; refresh=async()=>requests.push(Math.round(discoveryPoint().lat)); });
    await page.click('[data-guide-map]');
    assert.deepEqual(await page.evaluate(()=>[state.pos.lat,requests,$('#guide').open]),[34,[37],false]);
    const restored = await page.evaluate(async data=>{
      await saveGuides([]);
      const {out} = backupMerge(data);
      await saveGuides(out.guides);
      return loadGuides()[0].imports.map(r=>r.focus);
    },data);
    assert.deepEqual(restored,['vanished','film']);
    assert.deepEqual(errors,[]);
    console.log('PASS errors []');
  } finally { await browser.close(); }
})();
