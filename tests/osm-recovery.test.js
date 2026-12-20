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
        osmHealth.clear();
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
      Date.now=()=>now+15*OSM_DAY;
      out.stale=[(await fetchOSM(34,-118,signal,[],400)).length,notice()];
      reset();
      Date.now=()=>now+31*OSM_DAY;
      out.expired=[(await fetchOSM(34,-118,signal,[],400)).length,notice()];
      return out;
    });
    const saved='Showing saved OpenStreetMap results', partial='Partial OpenStreetMap results', unavailable='OpenStreetMap unavailable';
    assert.deepEqual(results,{reuse:[1,0,''],saved:[2,3,saved],wider:[0,3,unavailable],nature:[0,3,unavailable],
      followup:[120,partial],split:[1,partial],stale:[1,saved],expired:[0,unavailable]});
    await page.setViewportSize({width:390,height:844});
    await page.evaluate(async ()=>{
      osmProgress={sections:0,force:true};
      osmHealth.clear();
      window.probes=[];
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>window.copied=text}});
      fetchJSON=async url=>{
        const query=new URL(url).searchParams.get('data');
        if(query.includes('node(1)')){
          if(url.includes('maps.mail.ru') && !window.manualTest) throw Error('timeout');
          window.probes.push(query);
          return {elements:[]};
        }
        if(url.includes('api.de')) throw Error('HTTP 429');
        if(query.includes('35.123')) throw new DOMException('Timed out','AbortError');
        return {remark:'private 36.123',elements:[]};
      };
      const signal=new AbortController().signal;
      await Promise.all([35.123,36.123].map(lat=>fetchOSM(lat,-118,signal,[],400)));
      showNearbyNotice();
    });
    await page.click('.nn-sum',{timeout:3000});
    assert.equal(await page.isVisible('#osmTest'),false);
    await page.click('#osmDiag summary',{timeout:3000});
    const report=await page.textContent('#osmReport');
    assert.match(report,/Area 1 · No saved results[\s\S]+Rate limited[\s\S]+Timed out[\s\S]+Area 2[\s\S]+Server warning/);
    assert.doesNotMatch(report,/private 36|\.123|-118/);
    assert.deepEqual(await page.evaluate(()=>window.probes),[]);
    await page.evaluate(()=>window.manualTest=true);
    await page.click('#osmTest');
    await page.click('#osmCopy');
    assert.deepEqual(await page.evaluate(()=>window.probes),Array(3).fill('[out:json][timeout:5];node(1);out ids;'));
    const copied=await page.evaluate(()=>window.copied);
    assert.equal(copied,await page.textContent('#osmReport'));
    assert.match(copied,/Server test[\s\S]+overpass-api.de · \d+ ms · OK[\s\S]+overpass.private.coffee · \d+ ms · OK/);
    await page.evaluate(()=>{missingSources.delete('OpenStreetMap'); missingSources.add('Wikipedia'); showNearbyNotice();});
    assert.equal(await page.isVisible('#osmDiag'),false);
    await page.reload();
    const details=await page.evaluate(async ()=>{
      restoreFrom({pos:{lat:35,lon:139},missingSources:['OpenStreetMap']});
      const saved=$('#osmReport').textContent;
      const log=[];
      const run=async (body,status,type,probe=true)=>{
        window.fetch=async ()=>new Response(body,{status,headers:{'Content-Type':type}});
        await osmAttempt(OVERPASS[0],'node(1);out ids;',null,log,1000,probe);
      };
      const xml='<?xml version="1.0"?><osm><node id="1"/></osm>';
      await run(xml,200,'application/xml');
      await run(xml,200,'application/xml',false);
      await run('<html><body>Access denied 35.123 secret</body></html>',403,'text/html');
      await run('<osm><node id="1">private',200,'text/xml');
      await run('{"elements":[]}',200,'application/json');
      return {saved,log};
    });
    assert.match(details.saved,/Saved search without request details/);
    assert.match(details.log[0],/OK .*HTTP 200 .*XML/);
    assert.match(details.log[1],/Invalid response .*HTTP 200 .*XML/);
    assert.match(details.log[2],/HTTP 403 .*HTML .*<html> <body> access denied/);
    assert.match(details.log[3],/Invalid response .*<osm> <node>/);
    assert.match(details.log[4],/OK .*HTTP 200 .*JSON/);
    assert.doesNotMatch(details.log.join(' '),/secret|35\.123|>private/);
    await page.reload();
    const routing = await page.evaluate(async ()=>{
      const calls=[];
      let fail=true, clock=Date.now();
      Date.now=()=>clock;
      window.fetch=async url=>{
        const u=new URL(url), test=u.searchParams.get('data').includes('node(1)');
        calls.push(u.hostname+(test ? ' test':''));
        if(u.hostname==='overpass-api.de' && fail) return new Response('timeout',{status:502});
        if(u.hostname==='overpass.private.coffee') return new Response('<html><body><p>Busy</p></body></html>');
        return Response.json({elements:[]});
      };
      const run=async (force=false)=>{
        calls.length=0;
        const attempt={log:[],force};
        const data=await nearbyOSM('nearby',new AbortController().signal,attempt);
        return {calls:[...calls],ok:!!data,log:attempt.log.join(' ')};
      };
      const first=await run(), preferred=await run();
      markOSM(osmBackup,false);
      const paused=await run();
      fail=false;
      const forced=await run(true);
      markOSM(OVERPASS[0],false);
      clock+=61000;
      return {first,preferred,paused,forced,recovered:await run()};
    });
    assert.deepEqual(routing.first.calls,['overpass-api.de','overpass.private.coffee','maps.mail.ru test','maps.mail.ru']);
    assert.match(routing.first.log,/HTTP 502.*timeout.*Invalid response.*HTML.*Server test/);
    assert.ok(routing.first.ok);
    assert.deepEqual(routing.preferred.calls,['maps.mail.ru']);
    assert.deepEqual(routing.paused.calls,[]);
    assert.match(routing.paused.log,/Paused/);
    assert.deepEqual(routing.forced.calls,['overpass-api.de']);
    assert.deepEqual(routing.recovered.calls,['overpass-api.de']);
    assert.deepEqual(errors,[]);
    console.log('PASS errors []');
  } finally { await browser.close(); server.close(); }
})().catch(e=>{console.error(e); process.exitCode=1;});
