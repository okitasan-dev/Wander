// Vanished places from OpenHistoricalMap (3.84.0). Its answer and Wikipedia's are simulated in their documented formats.
const {chromium} = require('playwright');
const path = require('path');
const LAT = 51.513, LON = -.09;
let id = 0;
const node = (name, tags, dy = 0, dx = 0) => ({type: 'node', id: ++id, lat: LAT + dy / 111000, lon: LON + dx / 69000, tags: {name, ...tags}});
const way = (name, tags, dy, dx) => { const n = node(name, tags, dy, dx); return {type: 'way', id: n.id, center: {lat: n.lat, lon: n.lon}, tags: n.tags}; };
const gb = (name, dy, dx) => node(name, {tourism: 'hotel', project: 'Negro Motorist Green Book', start_date: '1947', 'start_date:edtf': '[..1947]', end_date: '1947', 'end_date:edtf': '[1947..]'}, dy, dx);
const ELEMENTS = [
  way('Salters\' Hall', {building: 'livery_hall', start_date: '1827', end_date: '1941-05-10', architect: 'Henry Carr'}, 60, 0),
  node('Salters\' Hall', {amenity: 'community_centre', start_date: '1830', end_date: '1941'}, 65, 5),                       // the same hall again
  way('Sears Tower', {building: 'office', start_date: '1973-05', end_date: '2009-07-15'}, 0, 300),                          // renamed, still open
  way('Willis Tower', {building: 'office', start_date: '2009-07-16'}, 2, 300),
  way('Executive House', {tourism: 'hotel', start_date: '1920', end_date: '1931'}, 0, 500),                                 // renamed, then closed
  way('Executive Plaza', {tourism: 'hotel', start_date: '1932', end_date: '1960'}, 0, 505),
  node('Guildhall School', {amenity: 'college', start_date: '1887', end_date: '1935', 'end_date:note': 'Date when renamed'}, 200, 0),
  way('Angelus Hotel', {tourism: 'hotel', start_date: '1921', end_date: '1970', 'end_date:fixme': 'arbitrary'}, -200, 0),    // a filler end
  gb('Louise', -300, 0), gb('Pile A', -400, 0), gb('Pile B', -400, 0), gb('Pile C', -400, 0),                              // three on one point: never placed
  node('Coal Shed', {building: 'yes', start_date: '1845', end_date: '1885'}, 700, 0), node('Coal Shed', {building: 'yes', start_date: '1845', end_date: '1885'}, 0, 1100), node('Coal Shed', {building: 'yes', start_date: '1845', end_date: '1885'}, -900, 0),
  node('Lost Works', {man_made: 'works', start_date: '1800', end_date: '1850', note: 'Location approximate.'}, 100, 100),
  node('Rose Theatre', {amenity: 'theatre', start_date: '1587', end_date: '1605', wikipedia: 'en:The Rose (theatre)', wikidata: 'Q1'}, 0, -300),
  node('Curia Julia', {building: 'public', start_date: '-0028', end_date: '0630', wikipedia: 'en:Curia Julia', wikidata: 'Q2'}, 0, -400),   // still stands
  node('Stocks Market', {amenity: 'marketplace', start_date: '1282', end_date: '1737', wikidata: 'Q3', wikipedia: 'en:Stocks Market'}, 50, -50),  // has a card
  node('Old Bank', {amenity: 'bank', start_date: '1889', end_date: '1931'}, 20, 200),                                       // a card whose opening isn't known
  node('City Library', {amenity: 'library', start_date: '1880', end_date: '1920'}, 20, -200),                              // a card that still stands
  node('Temple of Saturn', {amenity: 'place_of_worship', start_date: '-0496', end_date: '0400', 'end_date:edtf': '0400~'}, -100, -100),
  node('Video Shop', {shop: 'video', start_date: '1995', end_date: '2008'}, 10, 10),
  node('Far Mill', {man_made: 'windmill', start_date: '1700', end_date: '1800'}, 1500, 0),                                 // outside half a mile
];
const LEADS = {'The Rose (theatre)': 'The Rose was an Elizabethan theatre. It is remembered today.', 'Curia Julia': 'The Curia Julia (which was begun by Caesar) is the third named curia in Rome.'};
(async () => {
  const b = await chromium.launch(), errors = []; let fails = 0, asked = 0, query = '', down = false;
  const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; };
  const p = await b.newPage({viewport: {width: 390, height: 844}, serviceWorkers: 'block'});
  p.on('pageerror', e => errors.push(e.message));
  await p.route(/^https?:/, r => {
    const u = new URL(r.request().url()), json = x => r.fulfill({contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(x)});
    if(/cdnjs/.test(u.host)) return r.continue();
    if(/openhistoricalmap/.test(u.host)){ asked++; query = u.searchParams.get('data'); return down ? r.fulfill({status: 429, headers: {'access-control-allow-origin': '*'}, body: ''}) : json({elements: ELEMENTS}); }
    if(/en\.wikipedia/.test(u.host) && u.searchParams.get('titles')) return json({query: {pages: u.searchParams.get('titles').split('|').map(t => ({title: t, extract: LEADS[t] || '', fullurl: 'https://en.wikipedia.org/wiki/' + t.replace(/ /g, '_')}))}});
    return r.abort();
  });
  await p.goto('file://' + path.resolve(__dirname, '../index.html'));
  const run = () => p.evaluate(async ([lat, lon]) => {
    const card = (key, title, dy, dx, facts, extra = {}) => [key, {key, src: 'Wikidata', lat: lat + dy / 111000, lon: lon + dx / 69000, facts, factsLoaded: true, versions: {en: {title, extract: '', url: '#' + key}}, ...extra}];
    Object.assign(state, {pos: {lat, lon}, manual: true, mode: 'history', langs: ['en'], userLang: 'en', cc: 'gb', radius: 805, loading: false, useOsm: true,
      items: new Map([card('Q3', 'Stocks Market', 50, -50, [], {qid: 'Q3'}), card('b', 'Old Bank', 22, 200, ['Closed or demolished 1931']), card('l', 'City Library', 22, -200, ['Library'])])});
    searchController = new AbortController(); missingSources.clear(); showNearbyNotice(); initMap();
    await discoverGone(); render();
    return {items: [...state.items.values()].map(i => ({t: Object.values(i.versions)[0].title, src: i.src, f: i.facts, van: isVanished(i), cat: catOf(i), th: themesOf(i), age: histAge(i), h: historyLabel(historyOf(i)).replace(/<[^>]+>/g, '')})),
      shown: [...document.querySelectorAll('#listWrap article[data-key] h3')].map(h => h.textContent.replace(/^\d+/, '').trim()),
      card: document.querySelector('#listWrap article[data-key^="ohm:way/1"]')?.textContent.replace(/\s+/g, ' '),
      link: [...document.querySelectorAll('#listWrap article[data-key="ohm:way/1"] a')].map(a => a.textContent + ' ' + a.href).find(x => /^OpenHist/.test(x)),
      filter: [document.querySelector('#filter .g-ohm').hidden, document.querySelector('#filter .g-ohm .lg-n').textContent], notice: document.querySelector('#nearbyNotice').textContent};
  }, [LAT, LON]);
  const r = await run(), get = t => r.items.find(i => i.t === t), ohm = r.items.filter(i => i.src === 'OpenHistoricalMap').map(i => i.t);
  console.log(ohm.join(', ')); console.log(r.card); console.log(r.link);
  ok('one request, named places with an end date and what still stands beside them', asked === 1 && /\[end_date\]/.test(query) && /\[!end_date\]\(around\.g/.test(query) && !/highway|boundary|bridge/.test(query));
  ok('a vanished hall is one card, with its dates and architect', ohm.filter(t => t === 'Salters\' Hall').length === 1 && get('Salters\' Hall').h === 'Established 1827 · Closed or demolished 1941' && get('Salters\' Hall').f.includes('Architect: Henry Carr'));
  ok('its card links to its OpenHistoricalMap page', /openhistoricalmap\.org\/way\/1$/.test(r.link || ''));
  ok('it counts as vanished, a lost place, in the Lost places theme', get('Salters\' Hall').van && get('Salters\' Hall').cat === 'ruin' && get('Salters\' Hall').th.includes('lost'));
  ok('a renamed building that still stands is left out, renamed by note too', !ohm.some(t => /Sears|Willis|Guildhall/.test(t)));
  const ex = r.items.filter(i => /Executive/.test(i.t));
  ok('a hotel renamed, then closed, is one card with both names', ex.length === 1 && ex[0].h.includes('1920') && ex[0].h.includes('1960') && ex[0].f.some(f => /^Former name: Executive/.test(f)));
  ok('a filler end date is not shown as a closing date', get('Angelus Hotel').h === 'First recorded 1921 · Date lost unknown');
  ok('a Green Book listing says when it was recorded and in what', get('Louise').h.startsWith('First recorded 1947') && get('Louise').f.some(f => /1947 Green Book/.test(f)));
  ok('left out: entries piled on one point, roughly placed, names shared by three, out of range', !ohm.some(t => /Pile|Lost Works|Coal Shed|Far Mill/.test(t)));
  ok('with an article: kept when it speaks of the past, left out when the place still stands', ohm.includes('The Rose (theatre)') && !ohm.includes('Curia Julia'));
  ok('no second card for a place already listed', r.items.filter(i => /Stocks|Old Bank|City Library/.test(i.t)).length === 3);
  ok('a card that says it closed gets its opening date; one still standing is left alone', get('Old Bank').f.includes('Est. 1889') && get('City Library').f.length === 1 && !get('City Library').van);
  ok('years before 1000 and BCE are read', get('Temple of Saturn').h === 'Established 497 BCE · Closed or demolished ≈ 400');
  ok('a shop from 1995 waits behind the date rule', get('Video Shop').age === 'out' && !r.shown.includes('Video Shop') && r.shown.some(t => /Salters/.test(t)));
  ok('Filter has its own entry with the count', r.filter[0] === false && +r.filter[1] === ohm.length);
  if(process.env.SHOT){ await p.evaluate(() => { document.querySelector('#listWrap article[data-key="ohm:way/1"]').scrollIntoView({block: 'start'}); }); await p.waitForTimeout(700); await p.screenshot({path: process.env.SHOT}); }
  const again = await run();
  ok('the same spot is answered from memory', asked === 1 && again.items.length === r.items.length);
  const off = await p.evaluate(() => { const c = document.querySelector('#srcOsm'); refresh = async () => {}; c.checked = false; c.onchange({target: c}); return [...state.items.values()].filter(i => i.src === 'OpenHistoricalMap').length; });
  ok('switching the source off in Settings takes them away', off === 0);
  down = true; await p.evaluate(() => { footprints.clear(); });
  const bad = await run();
  ok('when it does not answer, the notice names it and nothing else changes', bad.items.length === 3 && /OpenHistoricalMap/.test(bad.notice));
  console.log(fails ? 'FAIL' : 'PASS', 'errors', JSON.stringify(errors)); await b.close(); process.exit(fails || errors.length ? 1 : 0);
})();
