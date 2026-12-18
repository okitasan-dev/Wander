// Load the real compressed dictionary, discard all in-memory results, then
// repeat in the same origin with browser networking disabled.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
(async()=>{
  const srv = await require('./serve')(8876);
  const browser = await chromium.launch();
  try{
    const page = await browser.newPage({viewport:{width:390,height:844}});
    const errors = [];
    let downloads = 0;
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{ if(r.url().endsWith('names-v1.bin')) downloads++; });
    await page.context().route(/^https?:/,r=>/localhost|cdnjs/.test(r.request().url()) ? r.continue() : r.abort());
    await page.goto('http://localhost:8876/index.html');
    await page.evaluate(()=>{
      Object.assign(state,{langs:['zh'],cc:'cn'});
      mapNameHTML({},'北京');
      state.langs=['ja']; state.cc='jp';
      mapNameHTML({versions:{ja:{extract:'浄楽寺（じょうらくじ）は…'}}},'浄楽寺');
      store.set('furigana',false);
      mapNameHTML({},'前島密翁の墓');
      store.set('furigana',true);
      if(kanaLoading) throw Error('unnecessary load');
    });
    const check = async()=>page.evaluate(async()=>{
      const it={versions:{ja:{title:'前島密翁の墓'}}};
      titleLink(it,it.versions.ja.title,'ja');
      await kanaLoading;
      const el=document.createElement('h3');
      el.innerHTML=titleLink(it,it.versions.ja.title,'ja');
      const readings = [...el.querySelectorAll('ruby.estimated rt')].map(rt=>rt.textContent);
      const exact=mapNameHTML({versions:{ja:{extract:'大楠（おおぐす）は…'}}},'大楠');
      const guide=placeNameHTML('正行院',{localName:'正行院',furigana:'しょうぎょういん'});
      const escaped=mapNameHTML(it,'<img>東京駅');
      return {readings, exact, guide, safe:escaped.includes('&lt;img&gt;'),saved:$('#kanaStatus').textContent};
    });
    const first=await check();
    assert.deepEqual(first.readings,['まえじまひそか']); // lone kanji (翁, 墓) get no guess
    assert.match(first.exact,/大楠<rt>おおぐす/);
    assert.match(first.guide,/正行院<rt>しょうぎょういん/);
    assert.equal(first.safe,true);
    assert.equal(first.saved,'');
    await page.waitForFunction(()=>navigator.serviceWorker.controller !== null,null,{timeout:15000});
    await page.context().setOffline(true);
    await page.reload();
    assert.equal(await page.evaluate(()=>!!navigator.serviceWorker.controller),true);
    assert.deepEqual(await check(),first);
    assert.equal(downloads,1);
    assert.deepEqual(errors,[]);
    console.log('PASS offline dictionary, single download, supplied readings and opt-out');
  }finally{await browser.close();srv.close();}
})();
