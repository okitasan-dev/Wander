// Settings: "Search & display" (search radius down to Show) folds away so Your journal leads. Closed at first, its heading
// sums up the main choices; opening it shows the rows, and the choice is remembered; a change updates the summary.
const {chromium} = require('playwright');
(async () => {
  const srv = await require('./serve.js')(8798);
  const b = await chromium.launch(); const pg = await (await b.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block'})).newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/^https?:\/\//, r => /localhost|cdnjs|fonts\./.test(r.request().url()) ? r.continue() : r.abort());
  let fails = 0; const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; };
  await pg.goto('http://localhost:8798/index.html'); await pg.evaluate(() => localStorage.clear()); await pg.reload(); await pg.waitForTimeout(300);
  await pg.click('#settingsBtn'); await pg.waitForTimeout(400);
  const look = () => pg.evaluate(() => { const j = [...document.querySelectorAll('#settings h4')].find(h => /Your journal/.test(h.textContent)), body = document.querySelector('#settings .sheet-body');
    return {open: $('#setMain').open, radiusShown: $('#radius').checkVisibility(), sum: $('#setSum').textContent, head: $('#setMain summary .sg-t').textContent,
      journalTop: Math.round(j.getBoundingClientRect().top - body.getBoundingClientRect().top), tilesShown: $('#jTabsA').getBoundingClientRect().bottom < innerHeight}; });
  let s = await look(); console.log(JSON.stringify(s));
  ok('closed at first: "Search & display" with a summary (2 mi · 500 ft sight · iOS style), the rows hidden', !s.open && !s.radiusShown && s.head === 'Search & display' && s.sum === '2 mi · 500 ft sight · iOS style');
  ok('Your journal comes right after it, its tiles on screen', s.journalTop < 200 && s.tilesShown);
  await pg.screenshot({path: require('./paths').OUT + '/settings-fold.png'});
  await pg.click('#setMain summary'); await pg.waitForTimeout(300);
  s = await look();
  ok('tapping it opens the rows', s.open && s.radiusShown);
  await pg.selectOption('#gptDepth', 'quick');
  await pg.selectOption('#radius', '1609'); await pg.waitForTimeout(200);
  ok('a change updates the summary', /^1 mi · /.test(await pg.$eval('#setSum', e => e.textContent)));
  await pg.reload(); await pg.waitForTimeout(300); await pg.click('#settingsBtn'); await pg.waitForTimeout(400);
  ok('ChatGPT depth survives reload', await pg.inputValue('#gptDepth') === 'quick');
  ok('remembered open after a reload', (await look()).open);
  await pg.click('#setMain summary'); await pg.waitForTimeout(200); await pg.reload(); await pg.waitForTimeout(300);
  ok('and closed again after closing it', await pg.evaluate(() => !$('#setMain').open));
  await pg.evaluate(() => localStorage.setItem('wander.gptDepth', JSON.stringify('investigate')));
  await pg.reload();
  ok('retired Investigate defaults to Explore in Settings and on cards', await pg.evaluate(() =>
    [...$('#gptDepth').options].map(o => o.value).join() === 'quick,explore,audio' &&
    $('#gptDepth').value === 'explore' && savedDepth() === 'explore'));
  console.log(fails ? 'FAIL' : 'PASS', 'errors', errs);
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
