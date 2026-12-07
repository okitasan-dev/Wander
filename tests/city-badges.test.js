// City badges (3.32.0): Los Angeles, Orange County, San Diego, Lake Arrowhead and Houston. Ticks fetch what a place is from
// Wikidata in the background (types, listings, style, filming location, burials) and the badges recognise it; each city's
// group shows once something is seen there; secret ones only once earned; Marathon and Full house are now visible goals.
// Wikidata is live but fetched by curl (the test browser gets 429s with no CORS header from query.wikidata.org).
const {OUT} = require('./paths');
const {chromium} = require('playwright');
const {execFile} = require('child_process');
const J = (r, body) => r.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)});
const curl1 = url => new Promise((res, rej) => execFile('curl', ['-s', '--max-time', '40', url, '-H', 'Accept: application/sparql-results+json', '-A', 'wander-test/1.0'], {maxBuffer: 1 << 24}, (e, out) => e ? rej(e) : res(out)));
const wait = ms => new Promise(r => setTimeout(r, ms));
// Wikidata is sometimes busy (an HTML error page): try again a few times
async function curl(url){ for(let i = 0; i < 4; i++){ const out = await curl1(url).catch(() => ''); try{ JSON.parse(out); return out; }catch(e){ await wait(3000 * (i + 1)); } } throw new Error('Wikidata busy'); }
const sparql = q => curl('https://query.wikidata.org/sparql?query=' + encodeURIComponent(q)).then(JSON.parse);

// Real places, with the badge each should help earn
const REAL = {
  Q16683162: 'la-studios', Q16668873: 'la-studios', Q6682355: 'la-palace', Q495106: 'la-hcm', Q1624932: 'la-curtain', Q1147168: 'la-tar',
  Q7161584: 'la-ktown', Q4996997: 'la-ktown', Q1590419: 'la-jtown', Q6435145: 'la-jtown', Q368489: 'la-dtla', Q198019: 'la-dtla',
  Q1939057: 'oc-capistrano', Q5945277: 'oc-surf', Q7084751: 'sd-lights', Q1581178: 'sd-ships', Q907779: 'sd-ships', Q7990553: 'sd-whaley',
  Q208371: 'hou-space', Q1111991: 'hou-sanjac', Q4879943: 'hou-weird', Q7755259: 'hou-weird',
};
(async () => {
  const rows = (await sparql(`SELECT ?i ?iL ?c WHERE { VALUES ?i { ${Object.keys(REAL).map(q => 'wd:' + q).join(' ')} } ?i wdt:P625 ?c; rdfs:label ?iL FILTER(lang(?iL)='en') }`)).results.bindings;
  const POS = {}; for(const b of rows){ const q = b.i.value.split('/').pop(), m = b.c.value.match(/Point\(([-\d.]+) ([-\d.]+)\)/); if(m && !POS[q]) POS[q] = {name: b.iL.value, lat: +m[2], lon: +m[1]}; }
  console.log('coordinates for', Object.keys(POS).length, 'of', Object.keys(REAL).length);

  const srv = await require('./serve.js')(8772);
  const b = await chromium.launch(); const ctx = await b.newContext({viewport: {width: 390, height: 844}, deviceScaleFactor: 2, serviceWorkers: 'block'});
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  let wdAsks = 0;
  const route = async r => { const u = new URL(r.request().url()), h = u.hostname;
    if(/cdnjs|fonts|localhost/.test(h)) return r.continue();
    if(h === 'query.wikidata.org'){ const q = u.searchParams.get('query') || '';
      if(/GROUP_CONCAT\(DISTINCT \?t\)/.test(q)){ wdAsks++; try{ return r.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: await curl(u.href)}); }catch(e){ return r.abort(); } }
      return J(r, {results: {bindings: []}}); }
    if(h === 'www.wikidata.org'){ const q = u.searchParams.get('ids'), p = POS[q]; if(!p) return r.abort();
      return J(r, {entities: {[q]: {id: q, labels: {en: {value: p.name}}, descriptions: {en: {value: 'film studio'}}, claims: {P625: [{mainsnak: {datavalue: {value: {latitude: p.lat, longitude: p.lon}}}}]}, sitelinks: {}}}}); }
    if(h === 'nominatim.openstreetmap.org') return J(r, {name: 'Los Angeles', addresstype: 'city', address: {city: 'Los Angeles', state: 'California', 'ISO3166-2-lvl4': 'US-CA', country: 'United States', country_code: 'us'}, extratags: {}});
    return r.abort(); };
  await ctx.route(/^https?:\/\//, route);
  await pg.goto('http://localhost:8772/index.html'); await pg.evaluate(() => localStorage.clear()); await pg.reload(); await pg.waitForTimeout(400);
  let fails = 0; const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; };

  // Nothing seen: no city groups; the note names where city badges wait. Marathon and Full house are visible goals now.
  let st = await pg.evaluate(() => { const bs = badgeState(); return {groups: [...new Set(bs.shown.map(x => x.b.group))], left: bs.localLeft,
    marathon: bs.shown.some(x => x.b.id === 'marathon' && x.b.group === 'Getting started'), full: bs.shown.some(x => x.b.id === 'fullhouse' && x.b.group === 'History')}; });
  ok('no city groups before anything is seen there; all five wait', !st.groups.some(g => ['Los Angeles', 'Orange County', 'San Diego', 'Lake Arrowhead', 'Houston'].includes(g)) && st.left.length === 5);
  ok('Marathon (Getting started) and Full house (History) are shown before they are earned', st.marathon && st.full);

  // Ticks at real places, as cards save them (qid, position, mode, category), with no Wikidata details yet
  const day = Date.now() - 86400e3;
  await pg.evaluate(([P, day]) => {
    let n = 0; for(const [q, p] of Object.entries(P)) SEEN.push({id: 'wd:' + q, k: 'place', name: p.name, qid: q, lat: p.lat, lon: p.lon, at: day + n++ * 60e3, mode: 'history', cat: 'bldg', cc: 'us', sub: p.lat < 31 ? 'US-TX' : 'US-CA'});
    // places found by name or area only (OpenStreetMap or AI guide, no Wikidata item)
    const add = (name, lat, lon, more) => SEEN.push({id: 'x:' + name, k: 'place', name, lat, lon, at: day + n++ * 60e3, mode: 'history', cat: 'bldg', cc: 'us', sub: 'US-CA', ...more});
    for(let i = 0; i < 5; i++) add('Disney ride ' + i, 33.8121 + i * .0005, -117.9190, {});
    add('Strawberry Peak', 34.2329, -117.2353, {mode: 'nature', cat: 'peak'}); add('Heaps Peak', 34.2386, -117.1561, {mode: 'nature', cat: 'peak'}); add('The Pinnacles', 34.2808, -117.2264, {mode: 'nature', cat: 'peak'});
    add('Daley Canyon', 34.25, -117.21, {mode: 'nature', cat: 'peak'});   // a canyon is a landform but not a peak
    add('Emerald Bay', 34.262, -117.183, {mode: 'nature', cat: 'water'}); add('Paradise Bay', 34.255, -117.195, {mode: 'nature', cat: 'water'}); add('Tavern Bay', 34.258, -117.18, {mode: 'nature', cat: 'water'});
    // species
    const sp = (sci, name, lat, lon) => SEEN.push({id: 'sp:' + sci.toLowerCase(), k: 'sp', name, sci, grp: 'Birds', lat, lon, at: day + n++ * 60e3, mode: 'nature', cc: 'us', sub: 'US-CA'});
    for(const [s, c] of [['Pinus jeffreyi', 'Jeffrey pine'], ['Calocedrus decurrens', 'Incense cedar'], ['Abies concolor', 'White fir']]) sp(s, c, 34.25, -117.19);
    sp('Cyanocitta stelleri', "Steller's Jay", 34.25, -117.19); sp('Haliaeetus leucocephalus washingtoniensis', 'Bald eagle', 34.26, -117.19);
    sp('Pinus jeffreyi', 'Jeffrey pine (Kyoto?)', 35.0, 135.7);   // outside the area: doesn't count
    sp('Zalophus californianus', 'California sea lion', 32.85, -117.27); sp('Hypsypops rubicundus', 'Garibaldi', 32.85, -117.27);
    sp('Tadarida brasiliensis', 'Mexican free-tailed bat', 29.7627, -95.3900);
    seenSave();
  }, [POS, day]);
  await pg.evaluate(() => badgeCheck(true));
  const before = await pg.evaluate(() => Object.keys(badgeRec()));
  ok('without what the places are, badges that need it are not yet earned (Cultural monument); named lots already count (Studio lot hopper)', !before.includes('la-hcm') && before.includes('la-studios'));

  // The lookup fills in what each place is (live Wikidata), then the badges count it
  await pg.evaluate(() => seenEnrich(true)); await pg.waitForFunction(() => SEEN.filter(e => e.qid).every(e => e.wd), null, {timeout: 60000}).catch(() => {});
  const wd = await pg.evaluate(() => Object.fromEntries(SEEN.filter(e => e.qid).map(e => [e.qid, e.wd])));
  console.log('Warner:', JSON.stringify(wd.Q16683162), '| Bradbury:', JSON.stringify(wd.Q495106), '| Hollywood Forever:', JSON.stringify(wd.Q1624932), '| Wiltern:', JSON.stringify(wd.Q7161584));
  ok('every tick with a Wikidata item got its details in one request', Object.values(wd).every(Boolean) && wdAsks === 1);
  ok('Warner Bros. is a film studio; Hollywood Forever has famous burials; the Bradbury is a Historic-Cultural Monument', (wd.Q16683162.t || []).includes('Q375336') && wd.Q1624932.b === 1 && (wd.Q495106.h || []).includes('Q5335134'));
  const rec = await pg.evaluate(() => Object.fromEntries(Object.entries(badgeRec()).map(([k, v]) => [k, v.t])));
  console.log('earned:', JSON.stringify(rec));
  const want = ['la-studios', 'la-palace', 'la-hcm', 'la-curtain', 'la-tar', 'la-ktown', 'la-jtown', 'la-dtla', 'oc-capistrano', 'oc-surf', 'oc-eticket',
    'sd-lights', 'sd-ships', 'sd-whaley', 'hou-space', 'hou-sanjac', 'hou-weird', 'ar-rim', 'ar-bays', 'ar-conifers', 'ar-eagle', 'sd-lajolla', 'hou-bats'];
  const missing = want.filter(k => !rec[k]); ok('every city badge with a matching tick is earned' + (missing.length ? ' (missing: ' + missing.join(', ') + ')' : ''), !missing.length);
  ok('steps follow the counts: E-ticket bronze from 5 rides, Rim of the World bronze from 3 peaks (not the canyon), conifers bronze from 3', rec['oc-eticket'] === 1 && rec['ar-rim'] === 1 && rec['ar-conifers'] === 1);
  const v = await pg.evaluate(() => Object.fromEntries(badgeState().list.filter(x => x.b.local).map(x => [x.b.id, x.v])));
  ok('a Jeffrey pine in Kyoto doesn\'t count for Lake Arrowhead; a subspecies name does (bald eagle)', v['ar-conifers'] === 3 && v['ar-eagle'] === 1);
  ok('Mountain regulars has one of two (Steller\'s jay)', v['ar-regulars'] === 1 && !rec['ar-regulars']);

  // Groups and secrets in the journal sheet
  await pg.evaluate(() => jOpenSheet('badges')); await pg.waitForTimeout(400);
  const sh = await pg.evaluate(() => ({groups: [...document.querySelectorAll('#jBadgesB .bsec')].map(x => x.textContent), cells: [...document.querySelectorAll('#jBadgesB .bcell b')].map(x => x.textContent),
    secret: (document.querySelector('#jBadgesB .secret') || {}).textContent || ''}));
  console.log('groups:', sh.groups.join(', '), '| note:', sh.secret.trim());
  ok('a group for each city, in order before Souvenirs', ['Los Angeles', 'Orange County', 'San Diego', 'Lake Arrowhead', 'Houston'].every(g => sh.groups.includes(g)) && sh.groups.indexOf('Houston') < sh.groups.indexOf('Souvenirs'));
  ok('earned secrets show (Final curtain, Tar pit, Most haunted, Bat bridge); unearned ones don\'t (Snow plant, Swallows return)', ['Final curtain', 'Tar pit', 'Most haunted', 'Bat bridge'].every(n => sh.cells.includes(n)) && !sh.cells.includes('Snow plant') && !sh.cells.includes('Swallows return'));
  ok('no "City badges wait" note once all five are visited', !/City badges wait/.test(sh.secret));
  await pg.evaluate(() => document.querySelector('#jBadgesB [data-badge="la-studios"]').scrollIntoView({block: 'center'})); await pg.waitForTimeout(150);
  await pg.click('#jBadgesB [data-badge="la-studios"]'); await pg.waitForTimeout(250);
  const pop = await pg.$eval('#bPop', e => e.innerText.replace(/\n/g, ' | '));
  console.log('pop-up:', pop);
  ok('a city badge\'s window: its steps and what it counts', /Studio lot hopper/.test(pop) && /Bronze · 2/.test(pop) && /Gold · 10/.test(pop) && /film and TV studio lots/.test(pop));
  await pg.screenshot({path: OUT + '/city-badges-sheet.png'});
  await pg.mouse.click(30, 30);
  await pg.evaluate(() => { const s = [...document.querySelectorAll('#jBadgesB .bsec')].find(x => x.textContent === 'Lake Arrowhead'); s && s.scrollIntoView({block: 'start'}); }); await pg.waitForTimeout(200);
  await pg.screenshot({path: OUT + '/city-badges-arrowhead.png'});

  // Only Houston seen: Houston's group, the others named as waiting
  await pg.evaluate(() => { SEEN = SEEN.filter(e => e.lat < 31); seenSave(); });
  st = await pg.evaluate(() => { const bs = badgeState(); return {groups: [...new Set(bs.shown.map(x => x.b.group))], left: bs.localLeft}; });
  await pg.evaluate(() => renderJournal()); const note = await pg.$eval('#jBadgesB .secret', e => e.textContent).catch(() => '');
  console.log('Houston only:', note.trim());
  ok('only Houston\'s group when only Houston is seen; the note names the other four', st.groups.includes('Houston') && !st.groups.includes('Los Angeles') && /City badges wait in Los Angeles, Orange County, San Diego and Lake Arrowhead/.test(note));
  await pg.evaluate(() => { document.querySelectorAll('details.sheet').forEach(x => x.open = false); });

  // On the place page: one studio already seen, tick Warner Bros. → the lookup arrives → Studio lot hopper pops up there
  await pg.evaluate(p => { localStorage.removeItem('wander.badges'); SEEN = [{id: 'wd:Q16668873', k: 'place', name: 'Paramount Pictures Studios', qid: 'Q16668873', lat: p.lat, lon: p.lon, at: Date.now() - 3600e3, mode: 'history', cat: 'bldg', cc: 'us', sub: 'US-CA', wd: {t: ['Q375336']}}]; seenSave(); badgeCheck(true);
    localStorage.setItem('wander.session', JSON.stringify({v: 1, pos: {lat: p.lat, lon: p.lon}, cc: 'us', sub: 'US-CA', region: 'California', city: 'Los Angeles'})); }, POS.Q16668873);
  const pp = await ctx.newPage(); pp.on('pageerror', e => errs.push('place: ' + e.message));
  await pp.goto('http://localhost:8772/place.html?id=Q16683162&lang=en'); await pp.waitForSelector('#seenBtn', {timeout: 15000}); await pp.waitForTimeout(500);
  wdAsks = 0; await pp.click('#seenBtn');
  const toast = await pp.waitForFunction(() => { const t = document.querySelector('#bToast'); return t && !t.hidden && /Studio lot hopper/.test(t.textContent) && t.innerText; }, null, {timeout: 30000}).then(h => h.jsonValue()).catch(() => '');
  console.log('place page toast:', String(toast).replace(/\n/g, ' | '));
  ok('ticking Warner Bros. on its page: the details arrive and Studio lot hopper (bronze) pops up there', /Studio lot hopper/.test(toast) && /Bronze/i.test(toast) && wdAsks === 1);
  await pp.screenshot({path: OUT + '/city-badges-place.png'});
  ok('the main page has the details too', await pg.waitForFunction(() => SEEN.some(e => e.qid === 'Q16683162' && e.wd && e.wd.t), null, {timeout: 5000}).then(() => true).catch(() => false));

  console.log(fails ? `${fails} FAILED` : 'all passed'); console.log('errors', errs);
  await b.close(); srv.close && srv.close(); process.exit(fails ? 1 : 0);
})();
