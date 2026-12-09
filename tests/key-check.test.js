// Settings: the eBird and National Park Service keys are checked as they are typed or pasted, and when Settings opens: a check
// mark when the service accepts the key, a cross when it says the key is wrong, "today's limit reached" for 429, "couldn't check"
// with no connection; each key goes only to its own service, answers are remembered for the visit. (Simulated services: no real keys.)
const {chromium} = require('playwright');
const J = (r, status, body) => r.fulfill({status, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)});
(async () => {
  const srv = await require('./serve.js')(8797);
  const b = await chromium.launch(); const pg = await (await b.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block'})).newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  const asked = [];
  await pg.route(/^https?:\/\//, r => { const u = new URL(r.request().url()), h = u.hostname, hd = r.request().headers();
    if(h === 'localhost' || /cdnjs|fonts\./.test(h)) return r.continue();
    if(h === 'api.ebird.org'){ const k = hd['x-ebirdapitoken']; asked.push('ebird:' + k + ':' + (hd['x-api-key'] || ''));
      return k === 'good-ebird' ? J(r, 200, []) : J(r, 403, {errors: [{title: 'Forbidden'}]}); }
    if(h === 'developer.nps.gov'){ const k = hd['x-api-key']; asked.push('nps:' + k + ':' + (hd['x-ebirdapitoken'] || ''));
      return k === 'good-nps' ? J(r, 200, {data: [{parkCode: 'jotr'}]}) : k === 'busy-nps' ? J(r, 429, {error: {code: 'OVER_RATE_LIMIT'}}) : k === 'offline-nps' ? r.abort() : J(r, 403, {error: {code: 'API_KEY_INVALID'}}); }
    return r.abort(); });
  let fails = 0; const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; };
  await pg.goto('http://localhost:8797/index.html'); await pg.evaluate(() => { localStorage.clear(); localStorage.setItem('wander.mode', '"nature"'); }); await pg.reload(); await pg.waitForTimeout(300);
  await pg.evaluate(() => { $('#settings').open = true; $('#setMain').open = true; }); await pg.waitForTimeout(300);
  const say = id => pg.evaluate(id => { const e = $(id); return {cls: e.className, text: e.textContent.trim(), icon: !!e.querySelector('svg'), shown: getComputedStyle(e).display !== 'none'}; }, id);
  ok('no key: nothing shown, nothing asked', !(await say('#ebirdKeyOk')).shown && !(await say('#npsKeyOk')).shown && asked.length === 0);

  await pg.fill('#ebirdKey', 'wrong-key'); await pg.waitForTimeout(1400);
  let e = await say('#ebirdKeyOk'); console.log(JSON.stringify(e));
  ok('a wrong eBird key: a cross, "Not accepted: check the key"', /bad/.test(e.cls) && e.icon && /Not accepted/.test(e.text));
  await pg.fill('#ebirdKey', 'good-ebird'); await pg.waitForTimeout(1400);
  e = await say('#ebirdKeyOk');
  ok('the right one: a check mark, "Key works" (checked as it is typed, before leaving the field)', /\bok\b/.test(e.cls) && e.icon && e.text === 'Key works');
  ok('the eBird key went only to eBird', asked.every(a => a.startsWith('ebird:') && a.endsWith(':')));

  await pg.fill('#npsKey', 'wrong-nps'); await pg.waitForTimeout(1400);
  ok('a wrong NPS key: a cross', /bad/.test((await say('#npsKeyOk')).cls));
  await pg.fill('#npsKey', 'busy-nps'); await pg.waitForTimeout(1400);
  e = await say('#npsKeyOk');
  ok('over the day\'s limit: still a check mark, "Key works (today\'s limit reached)"', /limit/.test(e.cls) && e.icon && /today's limit/.test(e.text));
  await pg.fill('#npsKey', 'offline-nps'); await pg.waitForTimeout(1400);
  e = await say('#npsKeyOk');
  ok('no connection: "Couldn\'t check it now", neither mark', /unknown/.test(e.cls) && !e.icon && /Couldn't check/.test(e.text));
  await pg.fill('#npsKey', 'good-nps'); await pg.locator('#npsKey').press('Tab'); await pg.waitForTimeout(1400);
  ok('the right NPS key: a check mark, and it is saved', /\bok\b/.test((await say('#npsKeyOk')).cls) && await pg.evaluate(() => localStorage.getItem('wander.npsKey') === '"good-nps"'));
  ok('the NPS keys went only to the Park Service', asked.filter(a => a.startsWith('nps:')).every(a => a.endsWith(':')));
  await pg.screenshot({path: require('./paths').OUT + '/key-check.png', clip: await pg.evaluate(() => { const r = $('#ebirdKey').closest('.row').getBoundingClientRect(); return {x: 0, y: r.top - 10, width: 390, height: 230}; })});

  // the saved keys are checked when Settings opens again (once per visit)
  await pg.evaluate(() => { $('#ebirdKey').value = 'good-ebird'; $('#ebirdKey').dispatchEvent(new Event('change')); }); await pg.waitForTimeout(400);
  await pg.reload(); await pg.waitForTimeout(400); asked.length = 0;
  await pg.evaluate(() => { $('#settings').open = true; $('#setMain').open = true; }); await pg.waitForTimeout(1200);
  ok('after a reload, opening Settings checks both saved keys', /\bok\b/.test((await say('#ebirdKeyOk')).cls) && /\bok\b/.test((await say('#npsKeyOk')).cls) && asked.length === 2);
  await pg.evaluate(() => { $('#settings').open = false; }); await pg.waitForTimeout(200);
  await pg.evaluate(() => { $('#settings').open = true; $('#setMain').open = true; }); await pg.waitForTimeout(600);
  ok('opening it again asks nothing more', asked.length === 2);
  await pg.fill('#npsKey', ''); await pg.waitForTimeout(1200);
  ok('clearing a key clears its mark', !(await say('#npsKeyOk')).shown);
  console.log(fails ? 'FAIL' : 'PASS', 'errors', errs);
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
