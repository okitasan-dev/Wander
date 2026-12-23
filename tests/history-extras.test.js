// History additions from a ChatGPT research handoff for Glendale (3.40.0). The AI guide's new fields: a lost place (built, gone,
// what stands there now), sources that disagree, listings, people, an old photo to match; its old maps on the area card. What
// stood here… shows a lost place only in the years it stood. US National Register listings (from Wikidata's heritage query,
// simulated: the Park Service's own map service sends no CORS header) get "Listed <year>" and a Listing link to the Park
// Service's record. The Library of Congress's fire-insurance maps (simulated) list by year on the area card.
const {chromium} = require('playwright');
const J = (r, body) => r.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)});
const C = {lat: 34.15248, lon: -118.26897};
const WDR = (q, label, lon, lat, since, nrhp) => ({item: {value: 'http://www.wikidata.org/entity/' + q}, itemLabel: {value: label, 'xml:lang': 'en'}, coord: {value: `Point(${lon} ${lat})`},
  herLabel: {value: 'National Register of Historic Places listed place'}, typeLabel: {value: 'building'}, ...(since ? {since: {value: since}} : {}), ...(nrhp ? {nrhp: {value: nrhp}} : {})});
const GUIDE = {wander: 1, area: {name: 'Glendale', lat: C.lat, lon: C.lon, summary: 'A railroad and streetcar town.',
  oldMaps: [{title: 'Bird\'s-eye view of Glendale', year: '1910', url: 'https://www.loc.gov/item/glendale-birdseye/'}]},
  places: [
    {id: null, name: 'First Glendale City Hall', kind: 'Lost civic building', lat: 34.1468, lon: -118.2523, built: '1912', gone: '1942', standsNow: 'A bank building on the northeast corner',
      confidence: 'high', located: 'Sanborn map 1921, sheet 4', sources: [{title: 'Sanborn 1921', url: 'https://example.org/sanborn1921'}],   // a lost place needs evidence for its spot
      summary: 'Glendale\'s first city hall.', people: [{name: 'Leslie C. Brand', role: 'donated the lot', years: '1912', url: 'https://example.org/brand'}]},
    {id: null, name: 'Hotel Glendale', kind: 'Hotel', lat: 34.14655, lon: -118.24695, built: '1924', summary: 'A 1920s hotel.',
      conflicts: [{what: 'Built', claims: [{value: '1924', source: 'Glendale Register', url: 'https://example.org/register'}, {value: '1925', source: 'the plaque'}]},
        {what: 'Architect', claims: [{value: 'Only one claim'}]}],
      designations: [{name: 'Glendale Register of Historic Resources, No. 17', year: '1997', url: 'https://example.org/reg17'}],
      photos: [{title: 'Broadway looking east', year: '1926', url: 'https://example.org/photo1926', lat: 34.1466, lon: -118.2475, facing: 'east', note: 'Stand on the south sidewalk'},
        {title: 'A photo pinned far away', year: '1930', url: 'https://example.org/far', lat: 35.5, lon: -118.24}]}]};
(async () => {
  const srv = await require('./serve.js')(8805);
  const b = await chromium.launch(); const pg = await (await b.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block'})).newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  const asked = {her: 0, loc: 0};
  await pg.route(/^https?:\/\//, r => { const u = new URL(r.request().url()), h = u.hostname;
    if(h === 'localhost' || /cdnjs|fonts\.|tile\.openstreetmap/.test(h)) return r.continue();
    if(h === 'nominatim.openstreetmap.org') return J(r, {name: 'Glendale', addresstype: 'city', address: {city: 'Glendale', state: 'California', country_code: 'us'}, extratags: {}});
    if(h === 'query.wikidata.org'){ const q = u.searchParams.get('query') || '';
      if(/wdt:P1435 \[\]\./.test(q) && /SELECT DISTINCT \?item \?dist/.test(q)) return J(r, {results: {bindings: ['Q4718966', 'Q5568480'].map((id, i) => ({item: {value: 'http://www.wikidata.org/entity/' + id}, dist: {value: String(i / 10)}}))}});   // step 1: the nearest listed items
      if(/wdt:P1435 \?her\./.test(q) && /P649/.test(q)){ asked.her++; return J(r, {results: {bindings: [WDR('Q4718966', 'Alex Theatre', -118.25478, 34.14878, '1996-02-16T00:00:00Z', '96000102'),
        WDR('Q5568480', 'Hotel Glendale', -118.24687, 34.14654, '1994-10-07T00:00:00Z', '94001197')]}}); }
      return J(r, {results: {bindings: []}}); }
    if(h === 'www.loc.gov'){ asked.loc++; const it = (d, n) => ({title: 'Sanborn Fire Insurance Map from Glendale, Los Angeles County, California.', date: d, id: `http://www.loc.gov/item/sanborn00568_00${n}/`, url: `https://www.loc.gov/item/sanborn00568_00${n}/`});
      return J(r, {results: [it('1908-11', 1), it('1912-11', 2), it('1919-06', 3), it('1925', 4), it('1925', 5), it('1950', 6), it('1950', 7), it('1950', 8)]}); }
    return r.abort(); });
  let fails = 0; const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; };
  await pg.goto('http://localhost:8805/index.html'); await pg.evaluate(() => localStorage.clear()); await pg.reload(); await pg.waitForTimeout(400);

  // reading the guide
  const g = await pg.evaluate(j => normalizeGuide(j), GUIDE);
  const p0 = g.places[0], p1 = g.places[1];
  ok('a lost place: built, gone (lost set by "gone" alone), what stands there now, people', p0.lost === true && p0.built === '1912' && p0.gone === '1942' && /bank building/.test(p0.standsNow) && p0.people[0].name === 'Leslie C. Brand');
  ok('sources that disagree kept with each claim\'s source; a "disagreement" with one claim dropped', p1.conflicts.length === 1 && p1.conflicts[0].claims.length === 2 && p1.conflicts[0].claims[0].source === 'Glendale Register');
  ok('listings and old photos kept; a photo\'s stand-here spot 150 km away dropped (the photo kept)', p1.designations[0].name === 'Glendale Register of Historic Resources, No. 17' && p1.photos.length === 2 && p1.photos[0].lat === 34.1466 && p1.photos[1].lat === undefined);
  ok('the area\'s old maps kept', g.area.oldMaps.length === 1 && g.area.oldMaps[0].year === '1910');

  await pg.evaluate(c => setManual(c.lat, c.lon), C); await pg.waitForFunction(() => !state.loading && state.loads > 0, null, {timeout: 30000});
  await pg.waitForTimeout(800);
  ok('the heritage query asks Wikidata for each listing\'s start date and National Register number', asked.her >= 1);
  // the Alex Theatre (a Wikipedia card) and Hotel Glendale (a new card): listed year and a Listing link to the Park Service's record
  await pg.evaluate(() => { state.items.set('Q4718966', Object.assign(state.items.get('Q4718966') || {}, {key: 'Q4718966', qid: 'Q4718966', lat: 34.14878, lon: -118.25478, versions: {en: {title: 'Alex Theatre', extract: 'A theatre.', url: '#'}}, factsLoaded: true, chainChecked: 2})); });
  await pg.evaluate(async c => { state.radius = 3219; mergeWD(await fetchWDAround(c.lat, c.lon)); render(); }, C); await pg.waitForTimeout(300);
  const nr = await pg.evaluate(() => { const a = state.items.get('Q4718966'), h = state.items.get('Q5568480'); const el = h && document.querySelector('article[data-key="Q5568480"]');
    return {alex: a && a.facts, alexLink: a && a.heLink, hotel: h && h.facts, hotelLink: h && h.heLink, btn: el ? [...el.querySelectorAll('.actions a')].map(x => x.textContent) : []}; });
  console.log(JSON.stringify(nr));
  ok('a listed place says when it was listed ("Listed 1996") and links to the Park Service\'s record', nr.alex && nr.alex.includes('Listed 1996') && /npgallery\.nps\.gov\/AssetDetail\/NRIS\/96000102$/.test(nr.alexLink));
  ok('…a listing without an article too, with a Listing button', nr.hotel && nr.hotel.includes('Listed 1994') && /NRIS\/94001197$/.test(nr.hotelLink) && nr.btn.includes('Listing'));

  // the AI guide: its places on cards
  await pg.evaluate(j => importGuide(JSON.stringify(j)), GUIDE); await pg.waitForTimeout(500);
  await pg.waitForFunction(() => { render(); return [...state.items.values()].some(i => i.ai && i.ai.name === 'First Glendale City Hall'); }, null, {timeout: 15000}).catch(() => console.log('city hall never appeared'));
  const cards = await pg.evaluate(() => { render(); const v = [...state.items.values()].filter(i => i.ai); v.forEach(i => state.expanded.add(i.key)); render();
    const txt = n => { const it = v.find(i => i.ai.name === n); const el = it && document.querySelector(`article[data-key="${CSS.escape(it.key)}"]`); return el ? el.innerText : ''; };
    return {lost: txt('First Glendale City Hall'), hotel: txt('Hotel Glendale')}; });
  console.log(cards.hotel.slice(0, 600));
  console.log(cards.lost.slice(0, 300));
  ok('the lost place\'s card: "Lost place" and when it went up top (once), then "Lost place · 1912–1942" with what stands there now', /Lost place/.test(cards.lost) && /Gone 1942|1912–1942/.test(cards.lost.split('Stands there now')[0]) && !/gone 1942/.test(cards.lost) && /Lost place · 1912–1942\s*Stands there now: A bank building/.test(cards.lost));
  ok('…and "Who was here"', /Who was here\s*Leslie C\. Brand, donated the lot/.test(cards.lost));
  ok('Hotel Glendale (one card, the listing\'s and the guide\'s): Sources disagree, Built: 1924 (Glendale Register) · 1925 (the plaque)', /Sources disagree\s*Built: 1924 \(Glendale Register\) · 1925 \(the plaque\)/.test(cards.hotel));
  ok('…its listing by name, and an old photo to match with where to stand', /Listings\s*Glendale Register of Historic Resources, No\. 17 \(1997\)/.test(cards.hotel) && /Match an old photo\s*1926 · Broadway looking east/.test(cards.hotel) && /Where to stand/.test(cards.hotel));
  await pg.evaluate(() => { const it = [...state.items.values()].find(i => i.ai && i.ai.name === 'Hotel Glendale'); document.querySelector(`article[data-key="${CSS.escape(it.key)}"] .disagree`).scrollIntoView({block: 'center'}); });
  await pg.waitForTimeout(200); await pg.screenshot({path: require('./paths').OUT + '/history-extras-card.png'});

  // Then and now (3.76.0): the lost city hall (1912–1942) is a vanished place, grouped by when it went
  await pg.evaluate(() => setHist({status: 'vanished', before: 50})); await pg.waitForTimeout(200);
  const gone = await pg.evaluate(() => { const it = [...state.items.values()].find(i => i.ai && i.ai.name === 'First Glendale City Hall');
    const el = document.querySelector(`#listWrap article[data-key="${CSS.escape(it.key)}"]`); let h = el && el.previousElementSibling;
    while(h && !h.classList.contains('gone-head')) h = h.previousElementSibling;
    return {shown: !!el, head: h ? h.firstChild.textContent.trim() : null}; });
  console.log(JSON.stringify(gone));
  ok('Vanished: the lost city hall is listed without a decade heading', gone.shown && gone.head === null);
  await pg.evaluate(() => setHist({status: 'standing'})); await pg.waitForTimeout(200);
  ok('…and not under Still here', await pg.evaluate(() => ![...document.querySelectorAll('#listWrap article h3')].some(h => /First Glendale City Hall/.test(h.textContent))));
  await pg.evaluate(() => setHist({status: 'both'}));

  // old maps of Glendale on the area card: the Library of Congress's by year, and the AI guide's
  await pg.evaluate(async () => { state.area = [{key: 'A1', qid: 'Q485716', versions: {en: {title: 'Glendale, California', extract: 'Glendale is a city.', url: '#'}}, details: {}}];
    await loadOldMaps(); state.expanded.add('A1'); render(); }); await pg.waitForTimeout(300);
  const om = await pg.evaluate(() => { const c = document.querySelector('#areaWrap .card.area'); return c ? c.innerText : ''; });
  console.log(om.slice(om.indexOf('Old maps'), om.indexOf('Old maps') + 300));
  ok('area card: "Old maps of Glendale", fire-insurance maps by year with volume counts, a link to them all', /Old maps of Glendale/.test(om) && /1908 · 1912 · 1919 · 1925 \(2\) · 1950 \(3\)/.test(om) && /All at the Library of Congress/.test(om));
  ok('…and the AI guide\'s old map', /Bird's-eye view of Glendale\s*1910/.test(om));
  ok('the Library of Congress asked once per town (remembered)', await pg.evaluate(async () => { await loadOldMaps(); return true; }) && asked.loc === 1);
  await pg.evaluate(() => { const h = [...document.querySelectorAll('#areaWrap h4')].find(x => /Old maps/.test(x.textContent)); h.scrollIntoView({block: 'start'}); }); await pg.waitForTimeout(200);
  await pg.screenshot({path: require('./paths').OUT + '/history-extras-maps.png'});

  // the History prompt asks for it all
  const pr = await pg.evaluate(() => guidePrompt(true, 3219));
  ok('the History prompt asks for built, lost, gone, standsNow, designations, people, photos, conflicts and the area\'s oldMaps',
    ['"built":', '"lost":', '"gone":', '"standsNow":', '"designations":[', '"people":[', '"photos":[', '"conflicts":[', '"oldMaps":['].every(k => pr.includes(k)) && /conflicts lists facts on which good sources disagree/.test(pr));
  console.log(fails ? 'FAIL' : 'PASS', 'errors', errs);
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
