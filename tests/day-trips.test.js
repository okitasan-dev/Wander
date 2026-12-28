// Day trips (3.60.0): Excursions became Day trips in both modes; Worth the drive from Wikidata (simulated), grouped by drive time,
// kinds and themes, Filter, range chips, the AI guide's Day trips prompt and guide, Seen
const {ROOT, OUT} = require('./paths');
const {chromium} = require('playwright');
const P = {lat: 34.1016, lon: -118.3387};
// stand-in Wikidata rows: [qid, name, description, km from P (due east), sitelinks, types]
const ROWS = [
  ['Q1', 'Getty Center', 'art museum campus in Los Angeles', 13, 43, 'museum|architectural ensemble'],
  ['Q2', 'Kia Forum', 'arena in Inglewood', 16, 23, 'arena'],
  ['Q3', 'Westwood Village Memorial Park Cemetery', 'cemetery in Los Angeles', 11, 25, 'cemetery'],
  ['Q4', 'Mission San Gabriel Arcángel', 'Spanish mission in California', 21, 8, 'mission station'],
  ['Q5', 'The Huntington Library', 'library, museum and gardens', 22, 22, 'library|art museum|botanical garden'],
  ['Q6', 'RMS Queen Mary', 'ocean liner in Long Beach', 41, 35, 'ocean liner'],
  ['Q7', 'Llano del Rio', 'ruins of a socialist colony', 75, 6, 'ghost town|ruins'],
  ['Q8', 'Point Hueneme Light', 'lighthouse in California', 95, 5, 'lighthouse'],
  ['Q9', 'Union Bank Plaza', 'skyscraper', 9, 7, 'skyscraper|office building']
];
const at = km => ({lat: P.lat, lon: P.lon + km / (111.32 * Math.cos(P.lat * Math.PI / 180))});
function answer(url){
  const q = decodeURIComponent(url), lo = +(/FILTER\(\?dist > ([\d.]+)\)/.exec(q) || [])[1], hi = +(/wikibase:radius "([\d.]+)"/.exec(q) || [])[1];
  const rows = ROWS.filter(r => r[3] > lo && r[3] <= hi).map(([id, name, d, km, links, types]) => { const c = at(km);
    return {item: {value: 'http://www.wikidata.org/entity/' + id}, itemLabel: {value: name}, itemDescription: {value: d}, coord: {value: `Point(${c.lon} ${c.lat})`}, links: {value: String(links)},
      art: {value: 'https://en.wikipedia.org/wiki/' + encodeURIComponent(name)}, types: {value: types}}; });
  return {results: {bindings: rows}};
}
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({viewport: {width: 390, height: 844}, deviceScaleFactor: 1});
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  const asked = [];
  await pg.route(/^https?:\/\//, r => { const u = r.request().url();
    if(/cdnjs|tile\.openstreetmap/.test(u)) return r.continue();
    if(/query\.wikidata\.org/.test(u) && /wikibase:sitelinks \?links/.test(decodeURIComponent(u))){ asked.push(decodeURIComponent(u)); return r.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(answer(u))}); }
    return r.abort(); });
  await pg.goto('file://' + ROOT + '/index.html'); await pg.waitForTimeout(400);
  let fails = 0; const ok = (what, cond) => { if(!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + what); };
  await pg.evaluate(async P => { localStorage.clear(); state.pos = P; state.manual = true; state.langs = ['en']; state.place = 'Hollywood'; state.loading = false;
    state.farRadius = 160934; await loadTrips(P.lat, P.lon); }, P);
  await pg.waitForTimeout(300);
  ok('one query per distance ring (4 for 100 mi), each asking heritage or the day-trip types, ranked by sitelinks', asked.length === 4 && asked.every(q => /P1435/.test(q) && /Q1564373/.test(q) && /ORDER BY DESC\(\?links\)/.test(q)));
  const look = await pg.evaluate(() => ({band: (document.querySelector('[data-key="daytrips"]') || {}).innerText, range: [...document.querySelectorAll('[data-farr]')].map(x => x.textContent + (x.getAttribute('aria-pressed') === 'true' ? '*' : '')).join(' '),
    order: [...document.querySelectorAll('.tripgrp, .card.trip h3')].map(e => e.innerText.replace(/\s+/g, ' ').trim()), kinds: [...document.querySelectorAll('.card.trip')].map(a => a.querySelector('.fi').className + ' / ' + (a.querySelector('.kind')?.innerText || '').replace(/\s+/g, ' ')),
    excursions: /Excursions/.test(document.querySelector('#listWrap').innerText), pins: M.far ? [...M.far.values()].map(p => (/class="fpin ([^"]+)"/.exec(p.options.icon.options.html) || [])[1]) : []}));
  console.log(JSON.stringify(look, null, 1));
  ok('History has Day trips (no Excursions) with the range chips, 100 mi picked', /Day trips/.test(look.band) && /within 100 mi/.test(look.band) && /100 mi\*/.test(look.range) && !look.excursions);
  ok('grouped by drive time, nearest first in each group', look.order.join('|').startsWith('Under 30 min 2|Westwood Village Memorial Park Cemetery|Getty Center') && look.order.join('|').includes('Under an hour 2|Mission San Gabriel Arcángel|The Huntington Library') && /A long drive 1\|Point Hueneme Light/.test(look.order.join('|')));
  ok('an arena and an office tower are left out', !look.order.some(x => /Kia Forum|Union Bank/.test(x)));
  ok('cards carry the kind (colour and label) and themes', look.kinds.some(k => /c-museum/.test(k) && /Museums/.test(k)) && look.kinds.some(k => /c-grave/.test(k)) && look.kinds.some(k => /c-ruin/.test(k) && /Ruins & lost places/.test(k) && !/Lost places/.test(k)) && look.kinds.some(k => /c-relig/.test(k)));
  ok('pins in the kind\'s colour', look.pins.length === 7 && look.pins.some(c => /trip c-museum/.test(c)));
  await pg.evaluate(() => document.querySelector('[data-key="daytrips"]').scrollIntoView({block: 'start'})); await pg.waitForTimeout(150);
  await pg.screenshot({path: OUT + '/day-trips.png'});
  // Filter: Worth the drive under Day trips; a kind hides its day trips; a theme lens reaches them
  const flt = await pg.evaluate(() => { render(); const b = document.querySelector('#filter .g-far[data-src="trip"]'); return {shown: b && !b.hidden, n: b && b.querySelector('.lg-n').textContent, head: document.querySelector('.lg-farh').textContent}; });
  ok('Filter lists Worth the drive under Day trips, with its count', flt.shown && flt.n === '7' && flt.head === 'Day trips');
  await pg.evaluate(() => { state.hiddenCat = new Set(['museum']); render(); });
  ok('hiding Museums hides museum day trips', await pg.evaluate(() => ![...document.querySelectorAll('.card.trip h3')].some(h => /Getty|Huntington/.test(h.innerText)) && /Mission San Gabriel/.test(document.querySelector('#listWrap').innerText)));
  await pg.evaluate(() => { state.hiddenCat = new Set(); setLens(new Set(['lost'])); });
  ok('the Lost places theme shows only Llano del Rio among the day trips', await pg.evaluate(() => [...document.querySelectorAll('.card.trip h3')].map(h => h.innerText.trim()).join() === 'Llano del Rio'));
  await pg.evaluate(() => setLens(new Set()));
  // the range chips: 25 mi asks again for two rings
  asked.length = 0;
  await pg.click('[data-farr="40234"]'); await pg.waitForTimeout(400);
  ok('25 mi: the setting follows, two rings asked, only places within reach', await pg.evaluate(() => state.farRadius === 40234 && $('#farRadius').value === '40234') && asked.length === 2
    && await pg.evaluate(() => !/Queen Mary|Hueneme/.test(document.querySelector('#listWrap').innerText) && /Huntington/.test(document.querySelector('#listWrap').innerText)));
  // Seen: a day trip counts as a place of its mode
  await pg.evaluate(() => { const a = [...document.querySelectorAll('.card.trip')].find(a => /Mission San Gabriel/.test(a.innerText)); a.querySelector('[data-seen]').click(); });
  await pg.waitForTimeout(200);
  const seen = await pg.evaluate(() => SEEN.find(e => /Mission San Gabriel/.test(e.name)));
  ok('a ticked day trip is saved as a History place with its kind', seen && seen.k === 'place' && seen.mode === 'history' && seen.cat === 'relig' && seen.qid === 'Q4');
  // the AI guide: Day trips in History's Guide row, its prompt, its guide merging with the live places
  await pg.evaluate(() => openGuide());
  const sheet = await pg.evaluate(() => { const r = document.querySelector('input[name="gTopic"][value="trips"]'); const vis = el => el.offsetParent !== null;
    return {trips: vis(r.closest('label')), springs: vis(document.querySelector('input[name="gTopic"][value="springs"]').closest('label')), around: document.querySelector('input[name="gTopic"][value="land"]').closest('label').innerText.trim()}; });
  ok('History\'s Guide row: Around me and Day trips (no hot springs)', sheet.trips && !sheet.springs && sheet.around === 'Around me');
  await pg.click('input[name="gTopic"][value="trips"]'); await pg.waitForTimeout(150);
  const prompt = await pg.evaluate(() => $('#gPrompt').value);
  ok('the Day trips prompt: worth a day trip, ghost towns and missions, guidebooks, food rules, why/time/season/access, type and themes, topic trips', /worth a day trip within about 25 miles/.test(prompt) && /ghost towns, missions/.test(prompt) && /Lonely Planet/.test(prompt)
    && /food is only for shops/.test(prompt) && /"why":"…","time":"…"/.test(prompt) && /"topic":"trips"/.test(prompt) && /"mode":"history"/.test(prompt) && /type is one word/.test(prompt) && /Q4 \| Mission San Gabriel/.test(prompt));
  const c = await pg.evaluate(() => { const at = km => ({lat: 34.1016, lon: -118.3387 + km / (111.32 * Math.cos(34.1016 * Math.PI / 180))});
    const g = {wander: 1, by: 'Claude', mode: 'history', topic: 'trips', area: {name: 'Los Angeles day trips', lat: 34.1016, lon: -118.3387, summary: 'Stand-in.'}, places: [
      {id: 'Q4', name: 'Mission San Gabriel', type: 'religious', themes: ['roads', 'indigenous'], lat: at(21).lat, lon: at(21).lon, why: 'The fourth of the California missions, 1771.', time: '2 hours', summary: 'Stand-in summary.'},
      {id: null, name: 'Old Town Newhall', kind: 'Old main street', type: 'building', themes: ['film'], lat: at(30).lat, lon: at(30).lon, why: 'Western film history.', time: 'Half a day', summary: 'Stand-in.'}]};
    const msg = importGuide(JSON.stringify(g)); render();
    const mission = [...state.far.values()].filter(x => /Mission San Gabriel/.test(x.name));
    return {msg, mode: state.mode, mission: mission.length, ai: mission[0] && mission[0].ai && mission[0].ai.why, newhall: [...state.far.values()].some(x => x.name === 'Old Town Newhall' && x.topic === 'trip'), list: $('#gList').innerText}; });
  console.log(JSON.stringify(c));
  ok('a Day trips guide stays in History, its place merges with the live one, a new one joins Worth the drive', c.mode === 'history' && c.mission === 1 && /fourth/.test(c.ai || '') && c.newhall);
  await pg.evaluate(() => { $('#guide').open = false; const k = [...state.far.values()].find(x => /Mission San Gabriel/.test(x.name)).key; state.expanded.add(k); render(); });
  const card = await pg.evaluate(() => [...document.querySelectorAll('.card.trip')].find(a => /Mission San Gabriel/.test(a.innerText)).innerText);
  ok('its card opened: Why go and Time needed, and its themes', /Why go/.test(card) && /fourth of the California missions/.test(card) && /Time needed/.test(card) && /Old roads/.test(card));
  // Nature: Day trips with the specialised sections, then Worth the drive with nature types
  asked.length = 0;
  await pg.evaluate(async P => { $('#guide').open = false; setMode('nature'); state.pos = P; state.loading = false; await loadTrips(P.lat, P.lon); render(); }, P);
  await pg.waitForTimeout(300);
  const nat = await pg.evaluate(() => ({heads: [...document.querySelectorAll('#listWrap .farhead b')].map(b => b.textContent), band: (document.querySelector('[data-key="daytrips"]') || {}).innerText}));
  ok('Nature: Day trips with Hot springs, Fishing, Swimming holes, then Worth the drive; waterfalls and peaks asked, not rivers or valleys', /Day trips/.test(nat.band) && nat.heads.join() === 'Hot springs,Fishing,Swimming holes,Worth the drive'
    && asked.length > 0 && asked.every(q => /wd:Q34038/.test(q) && /wd:Q8502/.test(q) && !/wd:Q4022 /.test(q) && !/wd:Q39816/.test(q) && !/P1435/.test(q)));
  console.log(fails ? 'FAIL' : 'PASS'); console.log('errors', errs); await b.close(); process.exit(fails ? 1 : 0);
})();
