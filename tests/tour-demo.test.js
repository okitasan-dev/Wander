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
 for(let i=0;i<7;i++){
   await p.waitForTimeout(250);
   console.log(width,await p.innerText('#tourTitle'));
   if(process.env.TOUR_IMAGES) await p.screenshot({path:process.env.TOUR_IMAGES+'/tour'+width+'-'+i+'.png'});
   assert.equal(await p.evaluate(()=>document.querySelector('#tourNext').getBoundingClientRect().bottom<=innerHeight),true);
   if(i===1)assert.equal(await p.evaluate(()=>state.pos.lat),51.3814);
   if(i===3)await p.click('[data-q="1"]');
   if(i===4)assert.match(await p.innerText('#tourBody'),/five-minute/);
   if(i===5)await p.click('#tourTarget');
   await p.click(width===360 && i===0?'[data-choice="sample"]':[2,3].includes(i)?'#tourTarget':'#tourNext');
 }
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
