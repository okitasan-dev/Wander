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
    await page.fill('#translationEmail','invalid');
    await page.click('#translationSave');
    await translate();
    await page.fill('#translationEmail',email);
    await translate();
    await page.click('#translationSave');
    assert.equal(await page.evaluate(() => JSON.stringify(backupData()).includes('test+trip')), false);
    await page.reload();
    assert.equal(await page.inputValue('#translationEmail'),email);
    await translate();
    await page.click('#settingsBtn');
    await page.click('#translationRemove');
    await translate();
    assert.deepEqual(requests,[null,null,null,email,null]);
    assert.deepEqual(errors,[]);
    console.log('PASS translation email consent, validation, backup exclusion, reload and removal');
  } finally { await browser.close(); srv.close(); }
})().catch(e => {console.error(e); process.exit(1);});
