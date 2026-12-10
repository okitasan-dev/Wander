// AI guide "Reply as": Parts to paste (code blocks, as before) or File to download (one wander.json made with the assistant's
// code tool, opened with Import file). The choice is remembered and changes every prompt; Import file reads a real
// ChatGPT-made file (Tokoname, 24 places), several part files at once, and says so when a file isn't a guide.
const {chromium} = require('playwright'); const path = require('path'); const fs = require('fs');
const J = (r, body) => r.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)});
const FIX = path.join(__dirname, 'fixtures', 'tokoname-guide.json'), OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, {recursive: true});
const P = (name, i) => ({name, kind: 'Building', lat: 34.1817 + i * .0005, lon: -118.3089, summary: `${name} (stand-in).`, confidence: 'medium'});
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block'});
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/^https?:\/\//, r => { const h = new URL(r.request().url()).hostname;
    if(/cdnjs|fonts/.test(h)) return r.continue();
    if(h === 'nominatim.openstreetmap.org') return J(r, /search/.test(r.request().url()) ? [] : {name: 'Burbank', addresstype: 'city', address: {city: 'Burbank', country: 'United States', country_code: 'us'}, extratags: {}});
    if(h === 'query.wikidata.org') return J(r, {results: {bindings: []}});
    return r.abort(); });
  const URL0 = 'file://' + path.resolve(__dirname, '..') + '/index.html';
  await pg.goto(URL0); await pg.evaluate(() => localStorage.clear()); await pg.reload(); await pg.waitForTimeout(400);
  let fails = 0; const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; };
  await pg.evaluate(() => setManual(34.1808, -118.3090)); await pg.waitForTimeout(1500);
  await pg.evaluate(() => openGuide()); await pg.waitForTimeout(300);
  const prompt = () => pg.$eval('#gPrompt', t => t.value);

  // Parts to paste is the default, as before
  let t = await prompt();
  ok('Reply as starts on "Parts to paste"', await pg.$eval('input[name="gReply"][value="parts"]', r => r.checked) && /Send it in parts/.test(t) && !/wander\.json/.test(t));

  // File to download
  await pg.click('label:has(input[name="gReply"][value="file"])'); await pg.waitForTimeout(200); t = await prompt();
  console.log((t.match(/as one file to download[\s\S]*?The file has exactly this shape/) || [''])[0]);
  ok('File to download: the prompt asks for one wander.json with a download link, not code blocks', /use your code tool \(Python\) to write everything into one UTF-8 file named wander\.json, and give me its download link\. Do not paste the JSON into the chat/.test(t) && !/Send it in parts/.test(t));
  ok('…built in steps and checked with json.load', /several steps/.test(t) && /json\.load/.test(t));
  ok('…one object holding everything, with the full schema', /"part":1, "parts":1, the full area and every place/.test(t) && /\{"wander":1,"by":"…","part":1,"parts":1/.test(t));
  ok('…and falls back to parts of 8 where files can\'t be made', /If you cannot make files[^\n]*8 places per reply[^\n]*Send any message \(even just "\."\) for part N of M/.test(t));
  const others = await pg.evaluate(() => ({town: guidePrompt(false, 8047), far: farPrompt('springs', false, 40234), nat: (state.mode = 'nature', guidePrompt(false, 1609))}));
  await pg.evaluate(() => { state.mode = 'history'; });
  ok('every prompt follows the choice (town-wide, hot springs, Nature)', Object.values(others).every(x => /file named wander\.json/.test(x)) && /12 places per reply/.test(others.town));
  ok('the Open in ChatGPT link carries the file prompt', decodeURIComponent((await pg.$eval('#gOpenGpt', a => a.href)).split('?q=')[1]).includes('file named wander.json'));
  await pg.screenshot({path: OUT + '/guide-file-sheet.png', fullPage: false});
  await pg.locator('#gFileBtn').scrollIntoViewIfNeeded(); await pg.screenshot({path: OUT + '/guide-file-buttons.png'});

  // remembered
  await pg.reload(); await pg.waitForTimeout(600); await pg.evaluate(() => setManual(34.1808, -118.3090)); await pg.waitForTimeout(800);
  await pg.evaluate(() => openGuide()); await pg.waitForTimeout(200);
  ok('the choice is remembered after reopening', await pg.$eval('input[name="gReply"][value="file"]', r => r.checked) && /file named wander\.json/.test(await prompt()));

  // Import file: the real ChatGPT file
  const [chooser] = await Promise.all([pg.waitForEvent('filechooser'), pg.click('#gFileBtn')]);
  await chooser.setFiles(FIX); await pg.waitForTimeout(500);
  let msg = await pg.$eval('#gMsg', e => e.textContent), g = await pg.evaluate(() => loadGuides());
  console.log(' file:', msg);
  ok('Import file reads ChatGPT\'s Tokoname file: all 24 places, the area and its timeline', /^Added 24 places for Tokoname, Aichi, Japan\./.test(msg) && g.length === 1 && g[0].places.length === 24 && g[0].area.timeline.length === 8);
  ok('…and the guide is listed in the sheet', /Tokoname, Aichi, Japan/.test(await pg.$eval('#gList', e => e.textContent)));

  // several part files at once, and a file that isn't a guide
  await pg.evaluate(() => localStorage.removeItem('wander.guides'));
  const AREA = {name: 'Downtown Burbank', lat: 34.1808, lon: -118.3090, summary: 'The old town centre (stand-in).'};
  const f = (name, o) => ({name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(o))});
  await pg.setInputFiles('#gFile', [f('wander-1.json', {wander: 1, part: 1, parts: 2, area: AREA, places: [P('Old Town Hall', 0), P('Bank of Burbank', 1)]}),
                                     f('wander-2.json', {wander: 1, part: 2, parts: 2, area: {name: AREA.name, lat: AREA.lat, lon: AREA.lon}, places: [P('Fire Station 1', 2)]})]);
  await pg.waitForTimeout(500); msg = await pg.$eval('#gMsg', e => e.textContent); g = await pg.evaluate(() => loadGuides());
  console.log(' two files:', msg);
  ok('two part files picked together become one guide', /All 2 parts added: 3 places for Downtown Burbank\. \(2 files\)/.test(msg) && g.length === 1 && g[0].places.length === 3);
  await pg.setInputFiles('#gFile', [{name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('just some notes')}]);
  await pg.waitForTimeout(300); msg = await pg.$eval('#gMsg', e => e.textContent); console.log(' not a guide:', msg);
  ok('a file that isn\'t a guide says so', /^notes\.txt isn’t a Wander guide/.test(msg) && (await pg.evaluate(() => loadGuides())).length === 1);

  // back to parts
  await pg.click('label:has(input[name="gReply"][value="parts"])'); await pg.waitForTimeout(200);
  ok('switching back gives the parts prompt again', /Send it in parts/.test(await prompt()) && !/wander\.json/.test(await prompt()));
  console.log(fails ? 'FAIL' : 'PASS'); console.log('errors', errs); await b.close(); process.exit(fails ? 1 : 0);
})();
