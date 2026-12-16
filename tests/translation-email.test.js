const assert = require('node:assert/strict');
const {chromium} = require('playwright');
(async () => {
  const srv = await require('./serve.js')(8873);
  const browser = await chromium.launch();
  try {
    const page = await (await browser.newContext({serviceWorkers:'block', viewport:{width:375,height:812}})).newPage();
    const errors = [], requests = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => Object.defineProperty(window,'Translator',{value:undefined}));
    await page.route(/^https?:/, r => {
      const url = new URL(r.request().url());
      if(url.host === 'api.mymemory.translated.net'){
        requests.push(url.searchParams.get('de'));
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
    assert.deepEqual(errors,[]);
    console.log('PASS translation email consent, validation, backup exclusion, reload and removal');
  } finally { await browser.close(); srv.close(); }
})().catch(e => {console.error(e); process.exit(1);});
