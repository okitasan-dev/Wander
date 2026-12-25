// Walking tours (3.61.0): an AI guide's published walks read and merged, the row of tour cards, an opened tour (stops in order,
// matched to the cards, route and numbered stops on the map, other pins faded), Walk (the icon under the map and the panel's
// buttons) opening Google Maps walking directions in legs of 10 stops, Seen, the theme lens, Done, and the Walking tours prompt
const {ROOT, OUT} = require('./paths');
const {chromium} = require('playwright');
const P = {lat: 34.1016, lon: -118.3387};
const blvd = Array.from({length: 12}, (_, i) => ({name: ['El Capitan Theatre', "Grauman's Chinese Theatre", 'Hollywood Roosevelt Hotel', 'Dolby Theatre', 'Hollywood Museum', 'Egyptian Theatre', 'Musso & Frank Grill', 'Pantages Theatre', 'Capitol Records Building', 'Hollywood and Vine', 'Avalon Hollywood', 'Fonda Theatre'][i],
  id: i === 8 ? 'Q2' : null, lat: 34.1018 + (i % 2) * .0004, lon: -118.3395 + i * .0011, note: i === 1 ? 'Handprints in the forecourt' : i === 8 ? 'The stack-of-records tower, 1956' : ''}));
blvd[1].lat = 34.10215; blvd[1].lon = -118.34085;   // within a few metres of the Wikipedia card
blvd[8].lat = 34.1032; blvd[8].lon = -118.3267;
const guide = {wander: 1, by: 'Claude', mode: 'history', area: {name: 'Hollywood', lat: P.lat, lon: P.lon},
  tours: [
    {name: 'Hollywood Boulevard landmarks', source: 'City heritage walk (PDF)', url: 'https://example.org/walk.pdf', length: '1.4 mi', time: '1 h 10 min', themes: ['film', 'architecture'], summary: 'Starts at the El Capitan.', stops: blvd},
    {name: 'Old Hollywood ghosts', source: "A ghost-tour company's route", length: '2.1 mi', time: '1 h 40', themes: ['ghosts', 'film'], stops: [blvd[2], blvd[7], {name: 'Hollywood Forever Cemetery', lat: 34.0907, lon: -118.3206, note: 'Graves of the stars'}]},
    {name: 'One stop only', stops: [blvd[0]]},
    {name: 'Far away walk', stops: [{name: 'Malibu Pier', lat: 34.0378, lon: -118.6773}, {name: 'Surfrider Beach', lat: 34.0353, lon: -118.6809}]},
    {name: 'No positions', stops: [{name: 'A'}, {name: 'B'}]}],
  places: [{id: null, name: 'Hollywood Roosevelt Hotel', type: 'building', themes: ['ghosts'], lat: blvd[2].lat, lon: blvd[2].lon, summary: 'Said to be haunted by Marilyn Monroe.'}]};
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({viewport: {width: 390, height: 844}, deviceScaleFactor: 1});
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/^https?:\/\//, r => /cdnjs/.test(r.request().url()) ? r.continue() : r.abort());
  await pg.goto('file://' + ROOT + '/index.html'); await pg.waitForTimeout(400);
  let fails = 0; const ok = (what, cond) => { if(!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + what); };
  const g = await pg.evaluate(G => { const n = normalizeGuide(G); return {tours: n.tours.map(t => t.name + ':' + t.stops.length), places: n.places.map(p => p.name), cem: n.places.find(p => /Cemetery/.test(p.name))}; }, guide);
  console.log(JSON.stringify(g.tours));
  ok('tours read: a one-stop tour and one without positions dropped', g.tours.join() === 'Hollywood Boulevard landmarks:12,Old Hollywood ghosts:3,Far away walk:2');
  ok('stops not among the places become places (once), noting their tour', g.places.filter(n => n === 'Hollywood Roosevelt Hotel').length === 1 && g.cem && /A stop on Old Hollywood ghosts/.test(g.cem.located) && g.places.includes('Fonda Theatre'));
  await pg.evaluate(([P, G]) => { localStorage.clear(); state.pos = P; state.manual = true; state.langs = ['en']; state.place = 'Hollywood'; state.loading = false; state.radius = 1609;
    state.items.set('w1', {key: 'w1', qid: 'Q1', lat: 34.1022, lon: -118.3409, versions: {en: {title: "Grauman's Chinese Theatre", extract: 'A movie palace.', url: '#'}}, facts: ['Movie theater']});
    state.items.set('w2', {key: 'w2', qid: 'Q2', lat: 34.10322, lon: -118.32675, versions: {en: {title: 'Capitol Records Building', extract: 'An office tower.', url: '#'}}, facts: ['Skyscraper']});
    importGuide(JSON.stringify(G)); $('#guide').open = false; render(); }, [P, guide]);
  await pg.waitForTimeout(300);
  const row = await pg.evaluate(() => ({head: (document.querySelector('.tours-sec h2') || {}).innerText, cards: [...document.querySelectorAll('.tcard')].map(c => c.innerText.replace(/\s+/g, ' ').trim()),
    walk: document.querySelector('[data-tool="walk"]').getAttribute('aria-label'), list: (updateGuideSheet(), $('#gList').textContent)}));
  console.log(JSON.stringify(row, null, 1));
  ok('a row of walking tours over the list: the two near here, nearest start first (not the far one)', /Walking tours/.test(row.head) && /2 near here/.test(row.head) && row.cards.length === 2 && /^Hollywood Boulevard landmarks/.test(row.cards[0]) && /1\.4 mi · about 1 h 10 min · 12 stops/.test(row.cards[0]) && /City heritage walk/.test(row.cards[0]) && /Film & TV/.test(row.cards[0]));
  ok('the guide list counts its tours; the Walk icon is the loop while no tour is open', /3 walking tours/.test(row.list) && /^Walk a loop/.test(row.walk));
  // open the Boulevard tour
  await pg.click('.tcard[data-tour="tour:hollywood boulevard landmarks"]'); await pg.waitForTimeout(500);
  const open = await pg.evaluate(() => { const w = document.querySelector('[data-tool="walk"]');
    return {panel: (document.querySelector('.tour-open') || {}).innerText, stops: [...document.querySelectorAll('.stops li')].map(l => l.innerText.replace(/\s+/g, ' ').trim()), row: !!document.querySelector('.tours-sec'),
      feat: !!document.querySelector('.featured'), touring: document.querySelector('#map').classList.contains('touring'), tpins: document.querySelectorAll('.tstop').length, line: !!document.querySelector('path.tour-line'),
      pins: [...document.querySelectorAll('.tstop .tpin')].map(p => p.textContent).join(','), walk: {cls: w.className, label: w.getAttribute('aria-label'), href: w.href},
      btns: [...document.querySelectorAll('.tour-btns a')].map(a => [a.textContent, a.href]), stopsMatched: tourStops(openTour()).map(x => x.it ? x.it.key : '-'), follow: M.follow}; });
  console.log(open.panel); console.log(JSON.stringify({stops: open.stops.slice(0, 3), walk: open.walk, btns: open.btns.map(x => x[0]), matched: open.stopsMatched}, null, 1));
  ok('opened: the panel with its source, summary, themes and 12 stops in order, the row put away', /Walking tour/i.test(open.panel) && /City heritage walk/.test(open.panel) && /Starts at the El Capitan/.test(open.panel) && open.stops.length === 12 && /^1 El Capitan/.test(open.stops[0]) && /^2 Grauman.*Handprints/.test(open.stops[1]) && !open.row);
  ok('stops matched to their cards: by name (the Chinese Theatre) and by Wikidata id (Capitol Records)', open.stopsMatched[1] === 'w1' && open.stopsMatched[8] === 'w2');
  ok('the map: the route and 12 numbered stops, the other pins faded, map following stopped', open.touring && open.tpins === 12 && open.line && open.pins.startsWith('1,2,3') && open.follow === false);
  const u = new URL(open.walk.href), wp = (u.searchParams.get('waypoints') || '').split('|');
  ok('the Walk icon now walks the tour: Google Maps walking directions from stop 1, through stops 2–9, to stop 10 (first leg)', /tour-on/.test(open.walk.cls) && /^Walk this tour: Hollywood Boulevard landmarks, 12 stops \(stops 1–10 first\)/.test(open.walk.label)
    && u.searchParams.get('travelmode') === 'walking' && u.searchParams.get('origin') === '34.101800,-118.339500' && wp.length === 8 && u.searchParams.get('destination') === '34.102200,-118.329600');
  ok('the panel: Walk stops 1–10 and 10–12, the second leg picking up at stop 10', open.btns.length === 2 && open.btns[0][0] === 'Walk stops 1–10' && open.btns[1][0] === 'Walk stops 10–12'
    && new URL(open.btns[1][1]).searchParams.get('origin') === '34.102200,-118.329600' && new URL(open.btns[1][1]).searchParams.get('destination') === '34.102200,-118.327400');
  await pg.screenshot({path: OUT + '/walking-tour.png'});
  // following GPS near the start: from where you are, so the first stop is a waypoint
  const here = await pg.evaluate(() => { state.watchId = 99; render(); const h = document.querySelector('[data-tool="walk"]').href; state.watchId = null; render(); return h; });
  const uh = new URL(here);
  ok('following GPS near the start: no origin (from where you are), stops 1–9 as waypoints, to stop 10', !uh.searchParams.get('origin') && uh.searchParams.get('waypoints').split('|').length === 9);
  // Seen, and a stop tapped
  await pg.evaluate(() => { const a = document.querySelector('article[data-key="w2"] [data-seen]'); a.click(); });
  await pg.waitForTimeout(200);
  const seen = await pg.evaluate(() => ({line: document.querySelector('.tour-open .tm').innerText, stop: document.querySelectorAll('.stops li')[8].innerText, dot: !!document.querySelectorAll('.tstop')[8].querySelector('.seen-dot, svg')}));
  ok('a stop ticked Seen shows on the tour (Seen, 1 seen) and its map stop', /1 seen/.test(seen.line) && /Seen/.test(seen.stop) && seen.dot);
  await pg.click('.stops li:nth-child(3) button'); await pg.waitForTimeout(400);
  ok('tapping a stop opens it on the map', await pg.evaluate(() => /3\. Hollywood Roosevelt Hotel/.test((document.querySelector('.leaflet-popup-content') || {}).innerText || '')));
  // the ghost tour, through the lens; Done
  await pg.$eval('.tour-open', e => e.scrollIntoView()); await pg.screenshot({path: OUT + '/tour-title.png'});
  await pg.click('.tour-open h3 .ttl-btn'); await pg.waitForTimeout(200);
  ok('a tap on the tour\'s title closes it (3.87.0)', await pg.evaluate(() => !document.querySelector('.tour-open') && !!document.querySelector('.tours-sec')));
  await pg.click('.tcard[data-tour="tour:hollywood boulevard landmarks"]'); await pg.waitForTimeout(400);
  await pg.click('.tour-btns [data-tour-close]'); await pg.waitForTimeout(200);
  const done = await pg.evaluate(() => ({panel: !!document.querySelector('.tour-open'), row: !!document.querySelector('.tours-sec'), touring: document.querySelector('#map').classList.contains('touring'), tpins: document.querySelectorAll('.tstop').length, walk: document.querySelector('[data-tool="walk"]').getAttribute('aria-label')}));
  ok('Done: the row back, the route and stops gone, the Walk icon a loop again', !done.panel && done.row && !done.touring && done.tpins === 0 && /^Walk a loop/.test(done.walk));
  await pg.evaluate(() => setLens(new Set(['ghosts'])));
  ok('the Ghosts & folklore lens keeps only the ghost tour', await pg.evaluate(() => [...document.querySelectorAll('.tcard h4')].map(h => h.textContent).join() === 'Old Hollywood ghosts'));
  await pg.evaluate(() => setLens(new Set()));
  // the same tour again from another guide: replaced, not doubled
  await pg.evaluate(G => { const t = {...G.tours[1], stops: G.tours[1].stops.slice(0, 2), time: '1 h'}; importGuide(JSON.stringify({wander: 1, by: 'ChatGPT', mode: 'history', area: G.area, tours: [t], places: []})); $('#guide').open = false; render(); }, guide);
  const again = await pg.evaluate(() => toursNear().filter(t => t.name === 'Old Hollywood ghosts').map(t => t.stops.length + '|' + t.time));
  ok('a tour imported again replaces the old copy', again.join() === '2|1 h');
  // the prompt
  await pg.evaluate(() => openGuide());
  const vis = await pg.evaluate(() => document.querySelector('input[name="gTopic"][value="tours"]').closest('label').offsetParent !== null);
  await pg.click('input[name="gTopic"][value="tours"]'); await pg.waitForTimeout(150);
  const pr = await pg.evaluate(() => ({p: $('#gPrompt').value, area: !$('#gAreaRow').hidden}));
  ok('History\'s guide sheet: Walking tours, with the area sizes', vis && pr.area);
  ok('the Walking tours prompt: published walks with sources, their order, stop positions, tours in part 1, the tours I have, guidebooks, food rule, schema', /published walking tours and trails/.test(pr.p) && /keep its stops in its own order/.test(pr.p) && /Every stop needs its position/.test(pr.p)
    && /Put every tour in part 1/.test(pr.p) && /TOURS I ALREADY HAVE[^]*Hollywood Boulevard landmarks/.test(pr.p) && /Rick Steves/.test(pr.p) && /ghost tours/.test(pr.p) && /food is only for shops/.test(pr.p) && /"tours":\[\{"name"/.test(pr.p) && /"mode":"history"/.test(pr.p) && /Q2 \| Capitol Records/.test(pr.p));
  const nat = await pg.evaluate(() => { $('#guide').open = false; setMode('nature'); state.pos = {lat: 34.1016, lon: -118.3387}; state.loading = false; render(); openGuide(); document.querySelector('input[name="gTopic"][value="tours"]').click(); return {p: $('#gPrompt').value, row: !!document.querySelector('.tours-sec')}; });
  ok('Nature: no History tours; its prompt asks for nature and interpretive trails', !nat.row && /interpretive trails/.test(nat.p) && /"mode":"nature"/.test(nat.p) && !/food is only/.test(nat.p));
  console.log(fails ? 'FAIL' : 'PASS'); console.log('errors', errs); await b.close(); process.exit(fails ? 1 : 0);
})();
