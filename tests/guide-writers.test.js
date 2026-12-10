// Whose writing (3.42.0, the owner's request): two assistants' guides for the same area merge as before, but each one's summary is
// kept under its name, and a switch right under the summary picks whose to read, for every card, remembered. Since 3.42.1 only the
// summary switches: key points (all of them, no cap of 8), local finds, each "What to look for", timeline and sources meld. A guide that doesn't say who wrote it gets a question
// after import; a later part of the same reply takes the answer given for part 1. Prompts ask for "by". (Simulated services.)
const {chromium} = require('playwright');
const J = (r, body) => r.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)});
const C = {lat: 34.15248, lon: -118.26897};
const place = (name, lat, lon, o) => ({id: null, name, kind: 'Building', lat, lon, ...o});
const CLAUDE = {wander: 1, by: 'Claude', area: {name: 'Glendale', lat: C.lat, lon: C.lon, summary: 'Claude tells the area this way.', keyPoints: ['Claude area point']},
  places: [place('Shared Hall', 34.1530, -118.2690, {summary: 'Claude words about the hall.', seeToday: 'Claude: look at the cornice.', keyPoints: ['Claude point', 'Claude two', 'Claude three', 'Claude four', 'Claude five', 'Claude six'], trivia: ['Claude find'],
      timeline: [{date: '1912', text: 'The hall was built.'}], sources: [{title: 'Claude source', url: 'https://example.org/claude'}]}),
    place('Only Claude Pond', 34.1510, -118.2700, {summary: 'A pond only Claude wrote about.'})]};
const GPT = {wander: 1, area: {name: 'Glendale', lat: C.lat, lon: C.lon, summary: 'ChatGPT tells the area another way.', keyPoints: ['ChatGPT area point']},
  places: [place('Shared Hall', 34.1531, -118.2691, {summary: 'ChatGPT words about the hall.', seeToday: 'ChatGPT: see the clock tower.', keyPoints: ['ChatGPT point', 'GPT two', 'GPT three', 'GPT four', 'GPT five', 'Claude six'], trivia: ['ChatGPT find'],
      timeline: [{date: '1930', text: 'The hall was renamed.'}], sources: [{title: 'ChatGPT source', url: 'https://example.org/gpt'}]}),
    place('Only GPT Park', 34.1520, -118.2680, {summary: 'A park only ChatGPT wrote about.'})]};
(async () => {
  const srv = await require('./serve.js')(8806);
  const b = await chromium.launch(); const pg = await (await b.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block'})).newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/^https?:\/\//, r => { const u = new URL(r.request().url()), h = u.hostname;
    if(h === 'localhost' || /cdnjs|fonts\.|tile\.openstreetmap/.test(h)) return r.continue();
    if(h === 'nominatim.openstreetmap.org') return J(r, u.pathname.includes('search') ? [] : {name: 'Glendale', addresstype: 'city', address: {city: 'Glendale', state: 'California', country_code: 'us'}, extratags: {}});
    if(h === 'query.wikidata.org') return J(r, {results: {bindings: []}});
    return r.abort(); });
  let fails = 0; const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; };
  await pg.goto('http://localhost:8806/index.html'); await pg.evaluate(() => localStorage.clear()); await pg.reload(); await pg.waitForTimeout(400);
  await pg.evaluate(c => setManual(c.lat, c.lon), C); await pg.waitForFunction(() => !state.loading && state.loads > 0, null, {timeout: 30000});

  // reading: "by" becomes a writer, and the words go under it
  const n = await pg.evaluate(j => normalizeGuide(j), CLAUDE);
  ok('a guide saying "by": "Claude" is Claude\'s, its words kept under that name', n.by === 'claude' && n.places[0].voices.claude.summary === 'Claude words about the hall.' && n.area.voices.claude.keyPoints[0] === 'Claude area point');
  ok('writer names read loosely ("GPT-5", "OpenAI ChatGPT", "Gemini 3")', await pg.evaluate(() => ['GPT-5', 'OpenAI ChatGPT', 'Gemini 3'].map(writerKey).join() === 'chatgpt,chatgpt,gemini'));

  // Claude's guide (says who wrote it) then ChatGPT's (doesn't), imported through the sheet
  await pg.evaluate(() => openGuide());
  await pg.fill('#gImport', JSON.stringify(CLAUDE)); await pg.click('#gImportBtn'); await pg.waitForTimeout(300);
  ok('a guide that names its writer asks nothing', await pg.isHidden('#gAsk'));
  await pg.fill('#gImport', JSON.stringify(GPT)); await pg.click('#gImportBtn'); await pg.waitForTimeout(300);
  const ask = await pg.evaluate(() => ({shown: !$('#gAsk').hidden, txt: $('#gAsk').innerText, msg: $('#gMsg').textContent}));
  console.log(JSON.stringify(ask));
  ok('a guide that doesn\'t gets "Who wrote it? Claude · ChatGPT · Gemini · Other AI" after the import message', ask.shown && /Who wrote it\?/.test(ask.txt) && /ChatGPT/.test(ask.txt) && /Merged into Glendale/.test(ask.msg));
  await pg.screenshot({path: require('./paths').OUT + '/guide-writers-ask.png'});
  await pg.click('#gAsk [data-by="chatgpt"]'); await pg.waitForTimeout(300);
  const after = await pg.evaluate(() => ({msg: $('#gMsg').textContent, list: $('#gList').innerText, guides: loadGuides().length, places: loadGuides()[0].places.length}));
  console.log(JSON.stringify(after));
  ok('answered: "Saved as written by ChatGPT", still one guide of 3 places (the hall once), listed "by Claude & ChatGPT"',
    /written by ChatGPT/.test(after.msg) && after.guides === 1 && after.places === 3 && /by Claude & ChatGPT/.test(after.list));
  await pg.evaluate(() => { $('#guide').open = false; });

  const card = name => pg.evaluate(name => { const it = [...state.items.values()].find(i => i.ai && i.ai.name === name); if(!it) return null;
    state.expanded.add(it.key); render(); const el = document.querySelector(`article[data-key="${CSS.escape(it.key)}"]`);
    const sw = el && el.querySelector('.gvoice'), prev = sw && sw.previousElementSibling;
    return {kp: el ? el.querySelectorAll('.kp li').length : 0, under: !!prev && prev.matches('p.text') && /about the hall|wrote about/.test(prev.textContent), txt: el ? el.innerText : '', btns: el ? [...el.querySelectorAll('[data-voice]')].map(x => x.textContent + (x.getAttribute('aria-pressed') === 'true' ? '*' : '')) : []}; }, name);
  let hall = await card('Shared Hall'); console.log(JSON.stringify(hall.btns), hall.txt.slice(0, 500));
  ok('the shared place: a switch Claude | ChatGPT, ChatGPT (written last) chosen', hall.btns.join() === 'Claude,ChatGPT*');
  ok('…ChatGPT\'s summary, not Claude\'s, with the switch right under it', /ChatGPT words about the hall/.test(hall.txt) && !/Claude words/.test(hall.txt) && hall.under);
  ok('…key points from both, all 11 distinct ones (no cap of 8; "Claude six" once), and both writers\' local finds', hall.kp === 11 && /ChatGPT point/.test(hall.txt) && /Claude point/.test(hall.txt) && /Claude find/.test(hall.txt) && /ChatGPT find/.test(hall.txt));
  ok('…both "What to look for" lines, the chosen writer\'s first', /ChatGPT: see the clock tower\. Claude: look at the cornice\./.test(hall.txt));
  ok('…facts shared: both timeline moments and both sources', /1912/.test(hall.txt) && /1930/.test(hall.txt) && /Claude source/.test(hall.txt) && /ChatGPT source/.test(hall.txt));
  await pg.evaluate(() => { const it = [...state.items.values()].find(i => i.ai && i.ai.name === 'Shared Hall'); document.querySelector(`article[data-key="${CSS.escape(it.key)}"] .gvoice`).scrollIntoView({block: 'center'}); });
  await pg.screenshot({path: require('./paths').OUT + '/guide-writers-card.png'});

  // switch to Claude: this card and every other follow; the switch stays where it was on screen
  const y0 = await pg.evaluate(() => document.querySelector('.gvoice [data-voice="claude"]').getBoundingClientRect().top);
  await pg.click('.gvoice [data-voice="claude"]'); await pg.waitForTimeout(250);
  const y1 = await pg.evaluate(() => document.querySelector('.gvoice [data-voice="claude"]').getBoundingClientRect().top);
  hall = await card('Shared Hall');
  ok('tapping Claude: Claude\'s summary, the switch now on Claude; key points still both writers\' 11', /Claude words about the hall/.test(hall.txt) && !/ChatGPT words/.test(hall.txt) && hall.btns.join() === 'Claude*,ChatGPT' && hall.kp === 11 && /Claude: look at the cornice\. ChatGPT: see/.test(hall.txt));
  ok('…the switch stayed put on screen (' + Math.round(y0) + ' → ' + Math.round(y1) + ')', Math.abs(y1 - y0) < 3);
  ok('…remembered as wander.guideVoice', await pg.evaluate(() => store.get('guideVoice') === 'claude'));
  const park = await card('Only GPT Park');
  ok('a place only ChatGPT covered: its words, "Summary by ChatGPT" under them, no switch', /A park only ChatGPT wrote about/.test(park.txt) && /Summary by ChatGPT/.test(park.txt) && park.under && !park.btns.length);

  // the area card's guide section switches too
  const areaTxt = () => pg.evaluate(() => { state.area = [{key: 'A1', qid: 'Q485716', versions: {en: {title: 'Glendale, California', extract: 'Glendale is a city.', url: '#'}}, details: {}}];
    state.expanded.add('A1'); render(); const c = document.querySelector('#areaWrap .card.area'); return c ? c.innerText : ''; });
  let at = await areaTxt();
  ok('area card: Claude\'s area summary with the switch, both writers\' area points', /Claude tells the area this way/.test(at) && /Claude area point/.test(at) && /ChatGPT area point/.test(at) && !/ChatGPT tells/.test(at));
  await pg.click('#areaWrap [data-voice="chatgpt"]'); await pg.waitForTimeout(250);
  at = await areaTxt(); hall = await card('Shared Hall');
  ok('…ChatGPT there switches the area and every card', /ChatGPT tells the area another way/.test(at) && /ChatGPT words about the hall/.test(hall.txt));

  // remembered after a reload
  await pg.evaluate(() => store.set('guideVoice', 'claude')); await pg.reload(); await pg.waitForTimeout(400);
  await pg.evaluate(c => setManual(c.lat, c.lon), C); await pg.waitForFunction(() => !state.loading && state.loads > 0, null, {timeout: 30000});
  hall = await card('Shared Hall');
  ok('after a reload Claude\'s words still show', /Claude words about the hall/.test(hall.txt) && hall.btns.join() === 'Claude*,ChatGPT');

  // a reply in parts with no writer: asked once, at part 1; part 2 takes the answer
  const far = {lat: 34.30, lon: -118.45};
  const part = (k, nm) => ({wander: 1, part: k, parts: 2, area: {name: 'Sylmar', lat: far.lat, lon: far.lon, ...(k === 1 ? {summary: 'Part one area.'} : {})},
    places: [place(nm, far.lat + k / 1000, far.lon, {summary: nm + ' summary.'})]});
  await pg.evaluate(() => openGuide());
  await pg.fill('#gImport', JSON.stringify(part(1, 'Olive View'))); await pg.click('#gImportBtn'); await pg.waitForTimeout(200);
  ok('part 1 with no writer: asked', await pg.isVisible('#gAsk'));
  await pg.click('#gAsk [data-by="claude"]'); await pg.waitForTimeout(200);
  await pg.fill('#gImport', JSON.stringify(part(2, 'Sylmar Square'))); await pg.click('#gImportBtn'); await pg.waitForTimeout(200);
  const pt = await pg.evaluate(() => { const g = loadGuides().find(x => x.area.name === 'Sylmar'); return {asked: !$('#gAsk').hidden, n: g.places.length, v: g.places.map(p => Object.keys(p.voices || {}).join()).join('|'), msg: $('#gMsg').textContent}; });
  console.log(JSON.stringify(pt));
  ok('part 2: not asked again, both parts Claude\'s, one guide of 2 places', !pt.asked && pt.n === 2 && pt.v === 'claude|claude' && /All 2 parts added/.test(pt.msg));

  // the place page's guide section (guideFor) is in the chosen writer's words
  ok('guideFor gives the chosen writer\'s words', await pg.evaluate(() => { const g = loadGuides()[0]; g.places[0].id = 'Q999001'; saveGuides([g, ...loadGuides().slice(1)]);
    store.set('guideVoice', 'chatgpt'); const a = guideFor('Q999001').summary; store.set('guideVoice', 'claude'); const c = guideFor('Q999001');
    return /ChatGPT words/.test(a) && /Claude words/.test(c.summary) && c._voices.length === 2 && /data-voice="claude" aria-pressed="true"/.test(voiceHTML(c)); }));

  // every prompt asks for the writer's name
  const pr = await pg.evaluate(() => { const h = guidePrompt(true, 1609); store.set('guideReply', 'file'); const f = guidePrompt(true, 1609); return {h, f}; });
  ok('prompts ask for "by" (parts and file)', [pr.h, pr.f].every(p => p.includes('"by":"…"') && /"by" is your own name as an assistant/.test(p)));
  console.log(fails ? 'FAIL' : 'PASS', 'errors', errs);
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
