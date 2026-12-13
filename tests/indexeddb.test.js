// Synthetic profile. No live search or account required.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const server = await require('./serve')(8923);
  const browser = await chromium.launch();
  try{
    const ctx = await browser.newContext({serviceWorkers:'block'}), errors = [];
    const open = async url => {
      const p = await ctx.newPage();
      p.on('pageerror', e => errors.push(e.stack));
      await p.route(/^https?:/, r => /localhost|cdnjs/.test(r.request().url()) ? r.continue() : r.abort());
      await p.goto('http://localhost:8923/' + url);
      await p.waitForFunction(() => typeof seenCommit === 'function' && !document.getElementById('wanderPage'));
      return p;
    };
    const a = await open('index.html');
    await a.evaluate(() => {
      saveGuides([{id:'old', area:{name:'Town',lat:34,lon:-118}, places:[]}]);
      seenCommit(list => list.push({id:'original', name:'Original', at:10}));
    });
    const stale = await open('index.html');
    assert.equal(await a.evaluate(async () => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function(k,v){ if(k === 'wander.guides') throw new DOMException('full','QuotaExceededError'); set.call(this,k,v); };
      try{ await moveCollection('guides',true); }catch(e){ return JSON.parse(largeLocal('guides'))[0].id; }
      finally{ Storage.prototype.setItem = set; }
    }), 'old');
    await a.reload();
    await a.evaluate(async () => { for(let i=0;i<2;i++) for(const k of largeKeys) await moveCollection(k,true); });
    assert.equal(await stale.evaluate(() => saveGuides([])), false);
    await stale.close();
    const b = await open('place.html?id=Q700&lang=en');
    assert.deepEqual(await b.evaluate(() => [loadGuides()[0].id,SEEN[0].id]), ['old','original']);
    const tick = (p,id) => p.evaluate(id => seenCommit(list => list.push({id,name:id,at:20})),id);
    assert.deepEqual(await Promise.all([tick(a,'map'), tick(b,'place')]), [true,true]);
    await a.waitForFunction(() => SEEN.length === 3);
    await b.waitForFunction(() => SEEN.length === 3);
    console.log('PASS interruption, retry, stale tab, direct place and concurrent ticks');
    const fail = await a.evaluate(async () => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function(...args){
        const req = put.apply(this,args);
        if(args[1] === "restore") return req;
        req.onsuccess = () => this.transaction.abort();
        return req;
      };
      try{
        const before = largeLocal('radius');
        const result = await backupWrite({guides:[],seen:[],radius:999});
        return [result.ok,result.back,before === largeLocal('radius'),await saveGuides([])];
      }finally{ IDBObjectStore.prototype.put = put; }
    });
    assert.deepEqual(fail,[false,true,true,false]);
    await b.close();
    // Simulate a tab closing after settings were applied, before the IDB commit.
    await a.evaluate(async () => {
      await largeTransaction('readwrite', s => s.put([['radius','1609','555']], 'restore'));
      localStorage.setItem('wander.radius','555');
    });
    const c = await open('index.html');
    assert.equal(await c.evaluate(() => largeLocal('radius')), '1609');
    assert.deepEqual(await c.evaluate(() => [loadGuides().length, SEEN.length]), [1,3]);
    assert.equal(await c.evaluate(async () => {
      const g = loadGuides()[0];
      return saveGuides([{...g, extra:'x'.repeat(6*1024*1024)}]);
    }),true);
    const d = await open('index.html');
    assert.deepEqual(await d.evaluate(async () => {
      const backup = backupData();
      let failed = false;
      try{ await moveCollection('guides',false); }catch(e){ failed = true; }
      return [backup.data.guides[0].extra.length,backup.data.seen.length,failed,largeCache.has('guides')];
    }), [6291456,3,true,true]);
    assert.equal(await d.evaluate(async () => {
      const {out} = backupMerge({data:{guides:[{id:'other',area:{name:'Other'},places:[]}],seen:[{id:'new',name:'New',at:99,k:'place'}]}});
      return (await backupWrite(out)).ok;
    }),true);
    assert.deepEqual(await d.evaluate(async () => {
      const list = loadGuides(); delete list[0].extra;
      await saveGuides(list);
      for(const k of largeKeys) await moveCollection(k,false);
      return largeKeys.map(k => JSON.parse(largeLocal(k)).length);
    }),[2,4]);
    await d.close(); await a.close(); await c.close();
    const ui = await open('index.html');
    ui.on('dialog', dialog => dialog.accept());
    await Promise.all([ui.waitForEvent('load'),ui.evaluate(() => $('#moveLists').click())]);
    await ui.waitForFunction(() => typeof openGuide === 'function' && largeCache.size === 2);
    const text = JSON.stringify({wander:1,mode:'history',area:{name:'River',lat:44,lon:7},
      places:[{name:'River House',lat:44,lon:7,summary:'An old house.'}]});
    await ui.evaluate(t => {
      openGuide();
      window.originalPut = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = () => { throw new DOMException('full','QuotaExceededError'); };
      $('#gImport').value = t; $('#gImportBtn').click();
    },text);
    await ui.waitForFunction(() => /full/.test($('#gMsg').textContent));
    assert.equal(await ui.inputValue('#gImport'),text);
    await ui.evaluate(() => { IDBObjectStore.prototype.put = originalPut; $('#gImportBtn').click(); });
    await ui.waitForFunction(() => !$('#gAsk').hidden);
    await ui.evaluate(() => {
      IDBObjectStore.prototype.put = () => { throw new DOMException('blocked','SecurityError'); };
      $('#gAsk [data-by]').click();
    });
    await ui.waitForFunction(() => /browser/.test($('#gMsg').textContent));
    assert.equal(await ui.evaluate(() => loadGuides().length),3);
    await ui.evaluate(() => { IDBObjectStore.prototype.put = originalPut; $('#gAsk [data-by]').click(); });
    await ui.waitForFunction(() => $('#gAsk').hidden);
    console.log('PASS Settings migration, interrupted restore recovery, failed guide import and writer retry');
    const concurrent = await open('index.html');
    const change = (p,name) => p.evaluate(name => {
      const list = loadGuides();
      list.push({id:name,area:{name},places:[]});
      return saveGuides(list);
    }, name);
    const writes = await Promise.all([change(ui,'east'),change(concurrent,'west')]);
    const check = await open('index.html');
    assert.equal(await check.evaluate(() => loadGuides().length),3 + writes.filter(Boolean).length);
    assert.ok(writes.some(Boolean));
    const denied = await ctx.newPage();
    await denied.addInitScript(() => { IDBFactory.prototype.open = () => { throw new DOMException('blocked','SecurityError'); }; });
    await denied.goto('http://localhost:8923/index.html');
    await denied.getByText('Saved collections unavailable', {exact:false}).waitFor({timeout:5000});
    assert.equal(await denied.evaluate(() => !!largePointer(largeLocal('guides'))),true);
    console.log('PASS competing guide writes and blocked database startup');
    assert.deepEqual(errors,[]);
    console.log('PASS aborted restore, large backup, rollback quota, legacy restore and return to standard storage');
  }finally{ await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
