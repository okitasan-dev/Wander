const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch();
 try{
 for(const [width,height] of [[390,844],[1440,900],[360,640]]){
 const p=await b.newPage({viewport:{width,height},geolocation:{latitude:51.3814,longitude:-2.3587},serviceWorkers:'block'});
 const errors=[];
 p.on('pageerror',e=>{console.log(e.message);errors.push(e.message)});
 p.setDefaultTimeout(3000);
 await p.route(/^https?:/,r=>r.request().url().includes('cdnjs')?r.continue():r.abort());
 await p.goto('file://'+require('path').resolve(__dirname,'../index.html'));
 await p.click('#tourStart');
 if(width===360){
   await p.context().grantPermissions([]);
   await p.click('#tourNext');
   await p.waitForFunction(()=>document.querySelector('#tourMsg').textContent.includes('unavailable'));
 }else await p.context().grantPermissions(['geolocation']);
 const shot=async i=>{
   await p.waitForTimeout(90);
   if(process.env.TOUR_IMAGES) await p.screenshot({path:process.env.TOUR_IMAGES+'/tour'+width+'-'+i+'.png'});
   assert.equal(await p.evaluate(()=>document.querySelector('#tourNext').getBoundingClientRect().bottom<=innerHeight),true);
 };
 await p.evaluate(()=>{
   refresh=async()=>{};
   if(innerWidth!==360){
     const it={key:'demo',lat:51.382,lon:-2.357,versions:{en:{title:'Abbey Green',extract:'A tree stands in the middle of this square. '.repeat(10),url:'https://example.org'}}};
     const set=setManual;
     setManual=(lat,lon)=>{set(lat,lon);state.items.set(it.key,it)};
   }
 });
 await p.click(width===360?'[data-choice="sample"]':'#tourNext');
 await p.waitForFunction(()=>document.querySelector('#tourTitle').textContent.startsWith('Tap a number'));
 await shot(1);
 const old=await p.evaluate(()=>state.radius);
 const fallback=await p.locator('[data-practice="pin"]').count();
 console.log(width,'practice pin',fallback);
 await p.click(fallback?'[data-practice="pin"]':'#tourTarget');
 if(width<700) await p.click('[data-practice="details"]');
 const expected=width===360?'Bath Abbey':'Abbey Green';
 assert.match(await p.innerText('.practice h3'),new RegExp(expected));
 await shot(2);
 await p.selectOption('.range-demo select',{index:2});
 assert.equal(await p.evaluate(()=>state.radius),old);
 await p.click('#tourNext');
 await shot(3);
 await p.click('[data-practice="more"]');
 await shot(4);
 assert.match(await p.innerText('.practice .actions'),/Less/);
 await p.click('#tourNext');
 await shot(5);
 await p.click('[data-practice="chat"]');
 await shot(6);
 assert.match(await p.innerText('#tourBody'),new RegExp(expected));
 await p.click('#tourNext');
 await p.click('#tourTarget');
 assert.equal(await p.locator('#tourBody details').evaluate(d=>d.open),true);
 await p.click('#tourNext');
 await p.click('#tourNext');
 assert.equal(p.context().pages().length,1);
 await p.evaluate(()=>{document.querySelector('#settings').open=true});
 await p.click('#tourAgain');
 await p.click('[data-choice="sample"]');
 await p.keyboard.press('Escape');
 await p.waitForTimeout(100);
 assert.equal(await p.evaluate(()=>document.querySelector('#settings').open),true);
 assert.deepEqual(errors,[]);
 await p.context().close();
 }
 console.log('PASS');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
