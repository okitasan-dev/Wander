// 3.91.1: a closed everyday business (OpenStreetMap's was:/disused:/abandoned: tags) with nothing to say it matters isn't a history card.
const {chromium} = require('playwright');
let fails = 0; const ok = (t, c, x = '') => { console.log((c ? 'ok   ' : 'FAIL ') + t, c ? '' : JSON.stringify(x)); if(!c) fails++; };
(async () => {
  const srv = await require('./serve')(0), base = 'http://localhost:' + srv.address().port, b = await chromium.launch(), errs = [];
  const pg = await b.newPage({viewport: {width: 390, height: 844}, serviceWorkers: 'block'}); pg.on('pageerror', e => errs.push(e.message));
  await pg.route(u => !u.href.startsWith(base), r => r.abort()); await pg.goto(base + '/index.html');
  const T = {'Chipotle': {'disused:amenity': 'fast_food', brand: 'Chipotle', 'brand:wikidata': 'Q465751'}, 'Plain Chipotle': {'was:amenity': 'fast_food'}, 'Sears': {'disused:shop': 'department_store', building: 'retail'},
    'Sears by brand item': {'was:shop': 'department_store', 'was:brand:wikidata': 'Q1', wikidata: 'Q1'}, 'Corner Shop': {'abandoned:shop': 'convenience'}, 'Chain Cinema': {'disused:amenity': 'cinema', brand: 'Megaplex'},
    'Old General Store': {'disused:shop': 'general', start_date: '1921'}, 'New Diner': {'disused:amenity': 'restaurant', start_date: '2004'}, 'Regent Cinema': {'was:amenity': 'cinema'}, 'Listed Bank': {'was:amenity': 'bank', historic: 'building'},
    'Told Cafe': {'was:amenity': 'cafe', description: 'Where the club met.'}, 'Known Pharmacy': {'was:shop': 'chemist', wikidata: 'Q2'}, 'Plaque': {historic: 'memorial', memorial: 'plaque'}, 'Gone Store': {'was:shop': 'shoes', 'demolished:building': 'yes'}};
  const r = await pg.evaluate(T => { Object.assign(state, {pos: {lat: 34, lon: -118}, manual: true, cc: 'us', mode: 'history', langs: ['en'], loading: false, lastLoadTime: Date.now()});
    const els = Object.entries(T).map(([name, t], i) => ({type: 'node', id: i + 1, lat: 34 + (i + 1) * .0006, lon: -118, tags: {name, ...t}}));
    const names = () => [...document.querySelectorAll('#listWrap article h3')].map(h => h.innerText.trim().replace(/^\d+\s*/, ''));
    mergeOSM(els); render(); const live = names();
    // a search saved by an older version still has their cards
    state.items.set('osm:node/99', {key: 'osm:node/99', src: 'OpenStreetMap', versions: {en: {title: 'Saved Sears', extract: '', url: ''}}, lat: 34.002, lon: -118.001, facts: ['Historic place', 'Previous use: department store'], tags: {name: 'Saved Sears', 'was:shop': 'department_store'}, factsLoaded: true}); render();
    return {live, saved: names(), pins: M.pins ? M.pins.has('osm:node/99') : false}; }, T);
  const keep = ['Old General Store', 'Regent Cinema', 'Listed Bank', 'Told Cafe', 'Known Pharmacy', 'Plaque', 'Gone Store'];
  ok('closed chains and ordinary shops with no date are left out; dated, civic, listed, described and Wikidata ones stay', r.live.slice().sort().join() === keep.slice().sort().join(), r.live);
  ok('a saved search loses them too, on the list and map', r.saved.length === r.live.length && !r.pins, r.saved);
  await b.close(); srv.close(); console.log((fails ? 'FAIL' : 'PASS') + ' errors', errs); process.exit(fails || errs.length ? 1 : 0);
})();
