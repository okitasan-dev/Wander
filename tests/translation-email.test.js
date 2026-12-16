const assert = require('node:assert/strict');
const {chromium} = require('playwright');
(async () => {
  const srv = await require('./serve.js')(8873);
  const browser = await chromium.launch();
  try {
    const page = await (await browser.newContext({serviceWorkers:'block', viewport:{width:375,height:812}})).newPage();
    const errors = [], requests = [];
    let limit = false;
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => Object.defineProperty(window,'Translator',{value:undefined}));
    await page.route(/^https?:/, r => {
      const url = new URL(r.request().url());
      if(url.host === 'api.mymemory.translated.net'){
        requests.push(url.searchParams.get('de'));
        if(limit) return r.fulfill({json:{responseStatus:429,responseData:{translatedText:'MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY. NEXT AVAILABLE IN  10 HOURS 28 MINUTES 15 SECONDS VISIT HTTPS://MYMEMORY.TRANSLATED.NET/DOC/USAGELIMITS.PHP TO TRANSLATE MORE'}}});
        return r.fulfill({json:{responseStatus:200,responseData:{translatedText:'Hello'}}});
      }
      return /localhost|cdnjs/.test(url.host) ? r.continue() : r.abort();
    });
    const translate = () => page.evaluate(() => machineTranslate('Bonjour','fr','en'));
    const email = 'test+trip@example.org';
    await page.goto('http://localhost:8873/');
    await translate();
    await page.click('#settingsBtn');
    await page.click('#setMain summary');
    const status = () => page.textContent('#translationEmailOk');
    await page.fill('#translationEmail','invalid');
    await page.waitForFunction(() => /Not an email/.test(document.querySelector('#translationEmailOk').textContent));
    await translate();
    await page.fill('#translationEmail',email);
    await page.waitForFunction(() => /Saved on this device/.test(document.querySelector('#translationEmailOk').textContent));
    await translate();
    assert.equal(await page.evaluate(() => JSON.stringify(backupData()).includes('test+trip')), false);
    await page.screenshot({path:'tests/out/translation-email.png', clip:await page.evaluate(() => {const r=document.querySelector('#translationEmail').closest('.row').getBoundingClientRect();return {x:0,y:r.top-10,width:375,height:r.height+20};})});
    await page.reload();
    assert.equal(await page.inputValue('#translationEmail'),email);
    await translate();
    await page.click('#settingsBtn');
    assert.match(await status(), /Saved on this device/);
    // typed and the app closed at once: kept; emptying the field and leaving it removes it
    await page.fill('#translationEmail','');
    await page.evaluate(() => dispatchEvent(new Event('pagehide')));
    assert.equal(await page.evaluate(() => translationEmail()), email);
    await page.locator('#translationEmail').blur();
    await page.waitForFunction(() => !translationEmail());
    assert.equal(await status(), '');
    await translate();
    assert.deepEqual(requests,[null,null,email,email,null]);
    // the daily limit: shown in the sources chip, no Retry, with the email hint; gone once a translation works
    await page.keyboard.press('Escape');
    limit = true;
    await assert.rejects(translate());
    await page.waitForSelector('#nearbyNotice:not([hidden])');
    assert.equal(await page.textContent('#nearbyNotice .nn-sum span'), 'Translation limit reached');
    await page.click('#nearbyNotice .nn-sum');
    const row = await page.textContent('#nnMore li');
    assert.match(row, /MyMemory translator · Today’s free translation limit is used up\. It resets in about 10 hours\. Adding a translation email in Settings/);
    assert.equal(await page.isVisible('#nearbyNotice .nn-retry'), false);
    assert.ok((await page.locator('#nearbyNotice .nn-sum').boundingBox()).height < 30);
    await page.locator('#nearbyNotice').screenshot({path:'tests/out/translation-limit.png'});
    limit = false;
    await translate();
    await page.waitForSelector('#nearbyNotice', {state:'hidden'});
    // with an email saved the hint about adding one is left out
    await page.evaluate(e => store.set('translationEmail', e), email);
    limit = true;
    await assert.rejects(translate());
    await page.waitForSelector('#nearbyNotice:not([hidden])');
    assert.doesNotMatch(await page.textContent('#nnMore li'), /Adding a translation email/);
    assert.deepEqual(errors,[]);
    console.log('PASS translation email consent, validation, backup exclusion, reload and removal; daily limit in the sources chip');
  } finally { await browser.close(); srv.close(); }
})().catch(e => {console.error(e); process.exit(1);});
