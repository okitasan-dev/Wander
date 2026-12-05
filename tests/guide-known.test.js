// The AI guide prompts list the places already in your AI guides (of the same kind, near enough) in their own section,
// "ALREADY IN MY AI GUIDE", asking the assistant not to repeat them; the "already knows" list of 30 keeps its slots for
// other sources' places. History with ChatGPT's Tokoname guide; Nature; hot springs vs fishing; too far away.
const {chromium} = require('playwright'); const fs = require('fs'); const path = require('path');
const J = (r, body) => r.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)});
const C = {lat: 34.88832, lon: 136.84567}, MI = 1609.34 / 111195;
(async () => {
  const b = await chromium.launch(); const pg = await (await b.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block'})).newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/^https?:\/\//, r => { const h = new URL(r.request().url()).hostname; if(/cdnjs|fonts/.test(h)) return r.continue();
    if(h === 'nominatim.openstreetmap.org') return J(r, /search/.test(r.request().url()) ? [] : {name: 'Tokoname', addresstype: 'city', address: {city: 'Tokoname', country_code: 'jp'}, extratags: {}});
    if(h === 'query.wikidata.org') return J(r, {results: {bindings: []}}); return r.abort(); });
  await pg.goto('file://' + path.resolve(__dirname, '..') + '/index.html'); await pg.evaluate(() => localStorage.clear()); await pg.reload(); await pg.waitForTimeout(400);
  let fails = 0; const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; };
  const sec = t => { const m = t.match(/ALREADY IN MY AI GUIDE[^\n]*\n([\s\S]*?)\n\n/); return m ? m[1].split('\n') : null; };
  const knows = t => t.split(/PLACES MY APP ALREADY KNOWS[^\n]*\n|Places \(id \| name \| lat, lon\)[^\n]*\n/)[1].split('\n\n')[0].split('\n');

  // before any guide: no section
  await pg.evaluate(c => setManual(c.lat, c.lon), C); await pg.waitForTimeout(2000);
  ok('no guides yet: no "already in my AI guide" section', !/ALREADY IN MY AI GUIDE/.test(await pg.evaluate(() => guidePrompt(false, 1609))));

  // the Tokoname guide, plus one Wikipedia place nearby
  await pg.evaluate(t => importGuide(t), fs.readFileSync(path.join(__dirname, 'fixtures', 'tokoname-guide.json'), 'utf8'));
  await pg.evaluate(c => { state.items.set('Q999', {key: 'Q999', qid: 'Q999', lat: c.lat + .001, lon: c.lon, src: 'wiki', facts: [], addedAt: 0, versions: {en: {title: 'Tokoname Station', extract: 'A station.'}}}); render(); }, C);
  await pg.waitForTimeout(300);
  let t = await pg.evaluate(() => guidePrompt(false, 1609)), list = sec(t);
  console.log((t.match(/ALREADY IN MY AI GUIDE[^\n]*/) || [''])[0]); console.log(list && list.slice(0, 3).join('\n'));
  ok('History: every Tokoname guide place listed once (24), with ids and Japanese names', list && list.length === 24 && list.includes('- | Segi Sea-Turtle Graves (瀬木の亀墓)') && list.includes('Q117220443 | Tokoname Tounomori Museum (とこなめ陶の森資料館)'));
  ok('…asks not to repeat them and to spend places on new ones', /Don't repeat these unless you have a correction or an important new fact \(then keep the same name\); spend your places on ones not listed here/.test(t));
  const k = knows(t); console.log('already knows:', k.join(' / '));
  ok('…and the 30-place list keeps its slots for other places (the station, not the guide\'s)', k.some(l => /Tokoname Station/.test(l)) && !k.some(l => /Segi Sea-Turtle|Tounomori/.test(l)));
  ok('the section sits before REPLY', t.indexOf('ALREADY IN MY AI GUIDE') < t.indexOf('\nREPLY'));

  // a second import of the same guide: still 24, not 48
  await pg.evaluate(t => importGuide(t), fs.readFileSync(path.join(__dirname, 'fixtures', 'tokoname-guide.json'), 'utf8'));
  ok('importing the same guide again: still 24 listed', sec(await pg.evaluate(() => guidePrompt(false, 1609))).length === 24);

  // far away (radius 1 mi, 8 mi off): none
  await pg.evaluate(c => setManual(c.lat + 8 * c.MI, c.lon), {...C, MI}); await pg.waitForTimeout(1500);
  ok('8 mi away with a 1 mi guide: no section', !/ALREADY IN MY AI GUIDE/.test(await pg.evaluate(() => guidePrompt(false, 1609))));
  ok('…but a Town guide from 4 mi away lists them', await pg.evaluate(c => { state.pos = {lat: c.lat + 4 * c.MI, lon: c.lon}; return /ALREADY IN MY AI GUIDE[^\n]*24 places/.test(guidePrompt(false, 8047)); }, {...C, MI}));

  // kinds stay apart: Nature land, hot springs, fishing
  await pg.evaluate(c => setManual(c.lat, c.lon), C); await pg.waitForTimeout(1500);
  const r = await pg.evaluate(c => {
    addGuide({wander: 1, mode: 'nature', area: {name: 'Tokoname land', lat: c.lat, lon: c.lon}, places: [{name: 'Sandstone cut', kind: 'Outcrop', lat: c.lat + .002, lon: c.lon, summary: 'x', confidence: 'medium'}]});
    addGuide({wander: 1, mode: 'nature', topic: 'springs', area: {name: 'Chita springs', lat: c.lat, lon: c.lon}, places: [{name: 'Hidden onsen', kind: 'Wild hot spring', lat: c.lat + .1, lon: c.lon, summary: 'x', confidence: 'medium'}]});
    const hist = guidePrompt(false, 1609); state.mode = 'nature';
    const out = {hist, nat: guidePrompt(false, 1609), spr: farPrompt('springs', false, 40234), fish: farPrompt('fishing', false, 40234)}; state.mode = 'history'; return out; }, C);
  ok('History lists none of the Nature guides\' places', !/Sandstone cut|Hidden onsen/.test(r.hist));
  ok('Nature lists its own guide\'s place, not History\'s or the springs\'', /ALREADY IN MY AI GUIDE[^\n]*\n- \| Sandstone cut\n/.test(r.nat) && !/Segi Sea-Turtle|Hidden onsen/.test(r.nat));
  ok('Hot springs lists the springs guide\'s place (7 mi off, inside 25 mi)', /ALREADY IN MY AI GUIDE[^\n]*\n- \| Hidden onsen\n/.test(r.spr));
  ok('Fishing lists none of them', !/ALREADY IN MY AI GUIDE/.test(r.fish));
  console.log(fails ? 'FAIL' : 'PASS'); console.log('errors', errs); await b.close(); process.exit(fails ? 1 : 0);
})();
