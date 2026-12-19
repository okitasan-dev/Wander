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
    await page.goto('http://localhost:8876/manifest.webmanifest');
    await page.evaluate(async()=>{
      localStorage.setItem('wander.furigana','true');
      const cache = await caches.open('wander-static-v1');
      await cache.put('data/kana/names-v1.bin',new Response('obsolete'));
      await cache.put('keep.txt',new Response('keep'));
    });
    await page.goto('http://localhost:8876/index.html');
    await page.waitForFunction(async()=>!(await caches.match('data/kana/names-v1.bin')));
    const result = await page.evaluate(async()=>{
      const ai = {localName:'浄楽寺',furigana:'じょうらくじ'};
      const it = {ai,versions:{ja:{title:'浄楽寺',extract:'浄楽寺（じょうらくじ）は…'}}};
      return [titleLink(it,'浄楽寺','ja'),localStorage.getItem('wander.furigana'),
        !!document.querySelector('#optFurigana'),await (await caches.match('keep.txt')).text()];
    });
    assert.deepEqual(result,['浄楽寺',null,false,'keep']);
    assert.equal(downloads,0);
    assert.deepEqual(errors,[]);
    console.log('PASS plain titles and cleanup');
  }finally{await browser.close();srv.close();}
})();
