const assert = require('node:assert/strict');
const {chromium} = require('playwright');
(async()=>{
  const server = await require('./serve.js')(8878);
  const browser = await chromium.launch();
  try{
    const page = await browser.newPage({viewport:{width:375,height:812},serviceWorkers:'block'});
    page.setDefaultTimeout(5000);
    const errors=[], calls=[];
    let deny=false;
    page.on('pageerror',e=>errors.push(e.message));
    // Silent PCM for real playback controls without credentials or billable calls.
    const wav=Buffer.alloc(160044,128);
    Buffer.from('524946462471020057415645666d74201000000001000100401f0000401f0000010008006461746100710200','hex').copy(wav);
    await page.route(/^https?:/,r=>{
      const req=r.request(), host=new URL(req.url()).hostname;
      if(host==='australiaeast.tts.speech.microsoft.com'){
        calls.push(req);
        return r.fulfill({status:deny?401:200,contentType:'audio/wav',body:wav});
      }
      return /localhost|cdnjs/.test(host)?r.continue():r.abort();
    });
    await page.goto('http://localhost:8878/');
    await page.evaluate(()=>{
      const extract='京都駅 & <test> '+ 'A long description. '.repeat(20)+'End.';
      const versions={[state.userLang]:{title:'Kyoto',extract,url:'https://example.org'}};
      document.body.insertAdjacentHTML('beforeend','<div id="trial">'+cardHTML({key:'trial',versions})+'</div>');
    });
    // A foreign summary's Listen is named for its language and sits above the translation controls.
    const foreign=await page.evaluate(()=>{
      state.langs=[state.userLang,'ja'];
      const html=cardHTML({key:'ja1',versions:{ja:{title:'清水寺',extract:'清水寺は寺院。',url:'https://ja.wikipedia.org/'}}});
      return {label:/Listen<span class="listen-lang">· Japanese/.test(html), before:html.indexOf('class="listen"')<html.indexOf('class="xl"'), one:(html.match(/class="listen"/g)||[]).length};
    });
    assert.deepEqual(foreign,{label:true,before:true,one:1});
    const btn=page.locator('#trial .listen');
    assert.equal(await btn.count(),1);
    assert.equal(await btn.isVisible(),false);
    await page.click('#settingsBtn');
    await page.click('#setMain summary');
    await page.click('#speechSettings summary');
    assert.ok(await page.evaluate(()=>!!document.querySelector('#setMain #speechSettings')));
    await page.fill('#speechKey','test-only-value');
    await page.selectOption('#speechSpeed','1.15');
    await page.click('#speechPreview');
    const action=label=>page.locator('.speech-player').getByRole('button',{name:label,exact:true});
    await action('Pause').click();
    assert.match(calls[0].postData(),/en-AU-WilliamMultilingualNeural.*京都駅/);
    assert.equal(calls[0].headers()['ocp-apim-subscription-key'],'test-only-value');
    assert.ok(!await page.evaluate(()=>JSON.stringify(backupData()).includes('test-only-value')));
    await action('Resume').click();
    // Starting a card while previewing must replace the preview.
    assert.ok(await btn.isVisible());
    const listen=()=>btn.evaluate(el=>el.click());
    await listen();
    await action('Pause').waitFor();
    assert.equal(await page.locator('.speech-player').count(),1);
    assert.match(calls[1].postData(),/京都駅 &amp; &lt;test&gt; .*End\./);
    await page.waitForFunction(async()=> (await (await caches.open('azure-speech-v1')).keys()).length===1);
    const usage=await page.textContent('#speechUsage');
    await listen();
    await action('Pause').waitFor();
    assert.equal(calls.length,2);
    assert.equal(await page.textContent('#speechUsage'),usage);
    await action('Stop').click();
    assert.equal(await page.inputValue('#speechLimit'),'500000');
    await page.fill('#speechLimit','10000');
    await page.check('#speechCap');
    await page.click('#speechSave');
    const setUsage = (characters,previous=false)=>page.evaluate(({characters,previous})=>{
      const month=previous?'2000-01':new Date().toISOString().slice(0,7);
      localStorage.setItem('azureSpeech.usage',JSON.stringify({month,characters}));
      window.dispatchEvent(new StorageEvent('storage',{key:'azureSpeech.usage'}));
    },{characters,previous});
    await setUsage(8000);
    assert.match(await page.textContent('#speechLeft'),/20%/);
    assert.match(await page.textContent('#speechEstimate'),/about 4 cards left/);
    assert.match(await page.textContent('#speechWarning'),/80%/);
    await setUsage(9500);
    assert.match(await page.textContent('#speechWarning'),/95%/);
    await setUsage(9999);
    await page.click('#speechPreview');
    await page.getByText(/This would exceed/).waitFor();
    await action('Close').click();
    await setUsage(10000);
    await listen();
    await action('Pause').waitFor();
    await action('Stop').click();
    assert.equal(calls.length,2);
    await page.click('#speechClear');
    await page.waitForFunction(()=>document.querySelector('#speechStatus').textContent.includes('cleared'));
    await listen();
    await page.getByText(/This would exceed/).waitFor();
    await action('Close').click();
    assert.equal(calls.length,2);
    await setUsage(10000,true);
    assert.match(await page.textContent('#speechLeft'),/100%/);
    assert.equal(await page.textContent('#speechWarning'),'');
    await page.selectOption('#speechVoice','ja-JP-NanamiNeural');
    await page.click('#speechSave');
    deny=true;
    await listen();
    await page.getByText('Check your Speech key and region.').waitFor();
    assert.match(calls[2].postData(),/ja-JP-NanamiNeural/);
    await action('Close').click();
    await page.click('#speechForget');
    assert.equal(await btn.isVisible(),false);
    assert.equal(await page.evaluate(()=>localStorage.getItem('azureSpeech.settings')),null);
    assert.deepEqual(errors,[]);
    console.log('PASS Azure narration, controls, caching, usage, backup, authentication and removal');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1)});
