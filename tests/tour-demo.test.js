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
   if([1,3,4,7,9,10,11].includes(i)){
     const clear=await p.evaluate(()=>{
       const a=document.querySelector('#tourTarget').getBoundingClientRect();
       const b=document.querySelector('#tourCard').getBoundingClientRect();
       return a.left>=0 && a.top>=0 && a.bottom<=innerHeight && (a.bottom<b.top || a.top>b.bottom || a.right<b.left || a.left>b.right);
     });
     if(!clear) console.log(await p.evaluate(()=>JSON.stringify([document.querySelector('#tourTarget').getBoundingClientRect(),document.querySelector('#tourCard').getBoundingClientRect()])));
     assert.ok(clear,'Visible highlight at step '+i+' and width '+width);
   }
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
 await p.waitForFunction(()=>/Tap the glowing|Meet place/.test(document.querySelector('#tourTitle').textContent));
 await shot(1);
 if(width===1440){
   await p.evaluate(()=>{
     state.items.set('late',{key:'late',lat:51.3819,lon:-2.3571,versions:{en:{title:'Closer place',extract:'Later result.',url:'https://example.org'}}});
     render();
   });
   await p.waitForTimeout(400);
   assert.equal(await p.innerText('#tourTitle'),'Tap the glowing 1');
   assert.equal(await p.locator('#map .pin').count(),1);
 }
 const key=width===360?'tour-bath':'demo';
 const live='#listWrap article[data-key="'+key+'"]';
 const expected=width===360?'Bath Abbey':'Abbey Green';
 console.log(width,await p.innerText('#tourTitle'));
 if((await p.innerText('#tourTitle')).startsWith('Tap the glowing')){
   // 3.81.2: no button taps it for you; a hint says it's your turn
   assert.equal(await p.isVisible('#tourNext'),false);
   assert.match(await p.innerText('#tourWait'),/Your turn: tap the glow/);
   await p.click('#map .pin');
   if(width<700){ assert.equal(await p.isVisible('#tourNext'),false); assert.match(await p.innerText('#tourWait'),/Your turn/); }
   if(width<700) await p.click('#map [data-goto]');
 }else await p.click('#tourNext');
 assert.match(await p.innerText('#listWrap article h3'),new RegExp(expected));
 assert.equal(await p.locator('#walkthrough article').count(),0);
 await shot(2);
 assert.equal(await p.innerText('#tourNext'),'Next');
 await p.click('#tourNext');
 await shot(3);
 const [distance]=await p.selectOption('#nearbyRadius',{index:3});
 assert.equal(await p.evaluate(()=>store.get('radius')),+distance);
 await p.click('#tourNext');
 await shot(4);
 assert.equal(await p.evaluate(()=>state.radius),+distance);
 assert.equal(await p.evaluate(()=>!!document.querySelector('#listWrap .seenbtn').closest('[inert]')),true);
 assert.equal(await p.isVisible('#tourNext'),false);
 assert.match(await p.innerText('#tourWait'),/Your turn/);
 await p.click(live+' [data-act="more"]');
 await shot(5);
 assert.match(await p.innerText(live+' .actions'),/Less/);
 assert.match(await p.innerText('#tourBody'),/Nice!/);
 // 3.81.3: a pause on the opened card before the buttons, with the card itself lit
 assert.equal(await p.innerText('#tourTitle'),'The full story');
 assert.equal(await p.innerText('#tourCount'),'6 of 12');
 assert.ok(await p.evaluate(k=>{const a=document.querySelector('#tourTarget').getBoundingClientRect(),c=document.querySelector(k).getBoundingClientRect();return Math.abs(a.left-c.left)<12 && a.top>=0 && a.height>60;},live));
 await p.click('#tourNext');
 assert.equal(await p.innerText('#tourTitle'),'Handy buttons');
 await p.click('#tourBack');
 assert.equal(await p.innerText('#tourTitle'),'The full story');
 await p.click('#tourNext');
 await p.click('#tourNext');
 await shot(7);
 assert.equal(await p.isVisible('#tourNext'),false);
 assert.match(await p.innerText('#tourWait'),/Your turn/);
 await p.click(live+' [data-ai="gpt"]');
 assert.equal(await p.isVisible('#tourWait'),false);
 await shot(8);
 assert.match(await p.innerText('#tourBody'),/quick look/);
 await p.dispatchEvent('.tour-try','pointerdown');
 assert.match(await p.getAttribute('.tour-try','href'),/^https:\/\/chatgpt\.com\/\?q=/);
 await p.click('#tourNext');
 await shot(9);
 assert.equal(await p.isVisible('#herePop'),true);
 await p.click('#tourNext');
 await shot(10);
 // 3.81.2: the AI guide branch. Show me how opens the sheet and walks through it; practice taps send and import nothing
 assert.match(await p.innerText('#tourBody'),/Or tap Next to finish/);
 await p.click('#tourBody [data-choice="guide"]');
 assert.equal(await p.evaluate(()=>document.querySelector('#guide').open),true);
 assert.match(await p.innerText('#tourTitle'),/1\. Pick what to research/);
 assert.equal(await p.innerText('#tourCount'),'AI guide · 1 of 4');
 await shot(20);
 await p.selectOption('#gFocus',{index:1});   // the Focus menu can be tried
 await p.click('#tourNext');
 assert.match(await p.innerText('#tourTitle'),/2\. Send it/);
 assert.equal(await p.isVisible('#tourNext'),false);
 await shot(21);
 await p.click('#gOpenGpt');
 assert.equal(p.context().pages().length,1);
 assert.match(await p.innerText('#tourTitle'),/3\. Bring the reply back/);
 assert.match(await p.innerText('#tourBody'),/Nice!/);
 await shot(22);
 await p.click('#gPaste');
 assert.match(await p.innerText('#tourTitle'),/4\. Or use a file/);
 await shot(23);
 await p.click('#tourBack');
 assert.match(await p.innerText('#tourTitle'),/3\./);
 await p.click('#gPaste');
 await p.click('#tourNext');
 assert.equal(await p.evaluate(()=>document.querySelector('#guide').open),false);
 assert.equal(await p.evaluate(()=>store.get('guides',[]).length),0);
 await shot(11);
 // Back from the end returns to 9; tapping the glowing sparkles there opens the branch too; Back from its first step returns to 9
 await p.click('#tourBack');
 assert.match(await p.innerText('#tourTitle'),/even more places/);
 await p.click('#guideBtn');
 assert.match(await p.innerText('#tourTitle'),/1\. Pick/);
 await p.click('#tourBack');
 assert.equal(await p.evaluate(()=>document.querySelector('#guide').open),false);
 await p.click('#tourNext');
 assert.match(await p.innerText('#tourTitle'),/ready to wander/);
 assert.equal(await p.evaluate(()=>state.introFocus),undefined);
 assert.ok(await p.locator('#tourBody svg').count()>=4);
 await p.click('#tourNext');
 // 3.81.0: finishing saves tourDone and earns the Tour complete badge, with its pop-up
 assert.ok(await p.evaluate(()=>store.get('tourDone')>0));
 assert.ok(await p.evaluate(()=>!!store.get('badges',{}).tour));
 await p.waitForFunction(()=>/Tour complete/.test(document.querySelector('#bToast')?.textContent||''));
 assert.equal(await p.evaluate(()=>!!document.querySelector('#settingsBtn').closest('[inert]')),false);
 assert.equal(p.context().pages().length,1);
 await p.evaluate(()=>{document.querySelector('#settings').open=true});
 // the replay link is a small one in the App row, not a big button
 assert.equal(await p.evaluate(()=>document.querySelector('#tourAgain').closest('.row')?.textContent.includes('Version')||!!document.querySelector('#tourAgain').closest('.row')),true);
 assert.ok(await p.evaluate(()=>parseFloat(getComputedStyle(document.querySelector('#tourAgain')).fontSize)<=14));
 await p.click('#tourAgain');
 await p.click('[data-choice="sample"]');
 await p.waitForFunction(()=>/Tap the glowing|Meet place/.test(document.querySelector('#tourTitle').textContent));
 if((await p.innerText('#tourTitle')).startsWith('Tap the glowing')){
   await p.click('#map .pin');
   if(width<700) await p.click('#map [data-goto]');
 }else await p.click('#tourNext');
 await p.click('#tourNext');
 const [changed]=await p.selectOption('#nearbyRadius',{index:0});
 await p.keyboard.press('Escape');
 await p.waitForTimeout(100);
 assert.equal(await p.evaluate(()=>document.querySelector('#settings').open),true);
 assert.equal(await p.evaluate(()=>state.radius),+changed);
 assert.equal(await p.evaluate(()=>store.get('radius')),+changed);
 assert.equal(await p.locator('[inert]').count(),0);
 assert.deepEqual(errors,[]);
 await p.context().close();
 }
 // First visit: ?firsttour opens the welcome by itself, once; Exit doesn't earn the badge; never again after
 {
   const p=await b.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
   const errors=[]; p.on('pageerror',e=>errors.push(e.message));
   await p.route(/^https?:/,r=>r.request().url().includes('cdnjs')?r.continue():r.abort());
   const url='file://'+require('path').resolve(__dirname,'../index.html');
   await p.goto(url);
   await p.waitForTimeout(300);
   assert.equal(await p.evaluate(()=>document.querySelector('#walkthrough').open),false,'no tour without ?firsttour under automation');
   await p.goto(url+'?firsttour');
   await p.waitForFunction(()=>/Welcome/.test(document.querySelector('#tourTitle')?.textContent||''));
   assert.equal(await p.evaluate(()=>store.get('tourSeen')),1);
   await p.click('#tourExit');
   assert.equal(await p.evaluate(()=>store.get('tourDone',0)),0);
   assert.equal(await p.evaluate(()=>!!store.get('badges',{}).tour),false);
   await p.reload(); await p.waitForTimeout(300);
   assert.equal(await p.evaluate(()=>document.querySelector('#walkthrough').open),false,'offered once only');
   assert.deepEqual(errors,[]);
   await p.context().close();
 }
 console.log('PASS');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
