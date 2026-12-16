// Controlled outages. Keep the real search, source parsers, cards, filters and map.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch();
  try{
    const p = await b.newPage({viewport:{width:390,height:844}}), errors = [];
    p.on('pageerror', e => errors.push(e.message));
    await p.route(/^https?:/, r => /cdnjs\.cloudflare\.com/.test(r.request().url()) ? r.continue() : r.abort());
    await p.goto('file://' + require('path').resolve(__dirname,'../index.html'));
    await p.evaluate(() => {
      const pos = {lat:34,lon:-118};
      Object.assign(state,{pos,mode:'history',langs:['en'],userLang:'en',useWd:true,useOsm:true});
      loadArea = async () => {};
      loadTrips = async () => {};
      loadPhotos = async () => [];
      const page = (qid,title,extract,dy) => ({pageprops:{wikibase_item:qid},title,extract,coordinates:[{...pos,lat:34+dy}]});
      const pages = [
        page('Q1','Example Annual Festival','An annual event.',0),
        page('Q2','Festival Hall','Festival Hall is a historic venue hosting an annual festival.',.001),
        page('Q3','Expo Center','Expo Center is a convention center.',.002),
        page('Q4','Market','Market is a weekly farmers market.',.003),
        page('Q5','Film Fest','Film Fest is an annual film festival held downtown.',.004)
      ];
      const good = x => new Response(JSON.stringify(x));
      window.sim = {mode:'empty',wiki:0,facts:0};
      window.fetch = async url => {
        const u = new URL(url), q = u.searchParams.get('query') || '';
        if(sim.mode === 'down') return new Response('',{status:429});
        if(u.hostname.endsWith('wikipedia.org')){
          sim.wiki++;
          if(sim.mode === 'brief' && sim.wiki === 1) return new Response('',{status:502});
          if(sim.mode === 'delay') return new Response('',{status:503,headers:{'Retry-After':'60'}});
          return good({query:{pages:['empty','brief'].includes(sim.mode) ? [] : pages}});
        }
        if(u.hostname.includes('overpass')) return good({elements:[]});
        if(u.hostname.includes('wikivoyage')) return good({query:{geosearch:[]}});
        if(q.includes('?archLabel')) sim.facts++;
        if(sim.mode === 'limited') return new Response('',{status:429});
        const rows = pages.map(({pageprops:{wikibase_item:id}}) => {
          const item = {value:'wd/'+id};
          if(q.includes('?archLabel')) return {item,archLabel:{value:'Ada'}};
          if(q.includes('?root')) return {item,t:{value:'wd/Q100'},...(['Q1','Q5'].includes(id) ? {root:{value:'wd/Q15275719'}} : {})};
          return null;
        });
        return good({results:{bindings:rows.filter(Boolean)}});
      };
    });
    const run = mode => p.evaluate(async mode => {
      sim.mode=mode; sim.wiki=0; await refresh(); await sleep(60);
      return {notice:!document.querySelector('#nearbyNotice').hidden, empty:!!document.querySelector('#listWrap .empty'),
        wiki:sim.wiki, facts:sim.facts, cards:state.nearby.map(r=>r.it.key).sort(),pins:[...M.pins.keys()].sort()};
    },mode);
    const down = await run('down');
    assert.ok(down.notice && !down.empty);
    const empty = await run('empty');
    assert.ok(!empty.notice && empty.empty);
    const brief = await run('brief');
    assert.ok(brief.wiki===2 && !brief.notice && brief.empty);
    const delay = await run('delay');
    assert.ok(delay.wiki===1 && delay.notice);
    const limited = await run('limited');
    console.log({down,empty,brief,delay,limited});
    assert.deepEqual(limited.cards,['Q2','Q3','Q4']);
    assert.deepEqual(limited.pins,limited.cards);
    assert.ok(limited.notice && limited.facts===1);
    assert.ok(await p.evaluate(()=>!sessionSnapshot().items.find(it=>it.key==='Q2').factsLoaded));
    await p.evaluate(()=>{sim.mode='ok';});
    // A small chip; tapped, it lists each source with its reason and a Retry.
    const chip = await p.evaluate(()=>{const r=document.querySelector('#nearbyNotice .nn-sum').getBoundingClientRect();
      return {h:r.height, text:document.querySelector('#nearbyNotice .nn-sum span').textContent, open:!document.querySelector('#nnMore').hidden};});
    console.log({chip});
    assert.ok(chip.h < 30 && /unavailable/.test(chip.text) && !chip.open);
    await p.click('#nearbyNotice .nn-sum');
    const rows = await p.$$eval('#nnMore li', els=>els.map(e=>e.textContent));
    console.log({rows});
    assert.ok(rows.length && rows.every(r=>/ · \S/.test(r)));
    await p.screenshot({path:'tests/out/nearby-notice.png', clip:await p.evaluate(()=>{const r=document.querySelector('#nearbyNotice').getBoundingClientRect();return {x:0,y:Math.max(0,r.top-60),width:innerWidth,height:r.height+120};})});
    await p.click('#nearbyNotice .nn-retry');
    await p.waitForFunction(()=>!state.loading && state.items.get('Q2')?.facts?.includes('Architect: Ada'),null,{timeout:4000});
    assert.ok(await p.evaluate(()=>sim.facts===2 && document.querySelector('#nearbyNotice').hidden && state.items.get('Q1').chain));
    const retained = await run('down');
    assert.deepEqual(retained.cards,limited.cards);
    const partial = await p.evaluate(async()=>{
      state.cc='gb'; state.sub='GB-ENG';
      let requests=0;
      window.fetch=async url=>{
        requests++;
        if(!url.includes('/0/query')) return new Response('',{status:503});
        return new Response(JSON.stringify({features:[{attributes:{Name:'Hall',ListEntry:123},geometry:{x:-118,y:34}}]}));
      };
      const list=await fetchRegisters(34,-118,searchController.signal);
      const snapshot=sessionSnapshot();
      missingSources.clear(); restoreFrom(snapshot);
      return {title:list[0]?.title, retry:requests-Object.keys(HE_LAYERS).length, warning:missingSources.has('Heritage register')};
    });
    assert.deepEqual(partial,{title:'Hall',retry:1,warning:true});
    const cancelled = await p.evaluate(async()=>{
      let calls=0;
      window.fetch=async()=>{calls++;return new Response('',{status:502});};
      state.useOsm=state.useWd=false; fetchVoyage=async()=>[];
      const pending=refresh(); await sleep(40); cancelSearch(); await pending;
      return calls===1 && document.querySelector('#nearbyNotice').hidden;
    });
    assert.ok(cancelled);
    assert.deepEqual(errors,[]);
    console.log('PASS errors []');
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
