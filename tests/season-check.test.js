// In season: a species is seasonal when it has plenty of records in these three months and next to none six months on;
// "Here all year" needs records then too; with too few records the tile makes no claim. Simulated iNaturalist and GBIF.
const {chromium} = require('playwright');
const J = (r, body) => r.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)});
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const m = new Date().getMonth() + 1, around = x => [(x + 10) % 12 + 1, x, x % 12 + 1], NOW = around(m).join(','), OPP = around((m + 5) % 12 + 1).join(',');
const oppSpan = (() => { const o = around((m + 5) % 12 + 1); return `${MON[o[0] - 1]}–${MON[o[2] - 1]}`; })();
const taxon = (id, name, common) => ({id, name, preferred_common_name: common, iconic_taxon_name: 'Aves', default_photo: null});
const SP = {101: ['Visitor wintering', 'Winter warbler'], 102: ['Resident common', 'Town sparrow'], 103: ['Rarus rarus', 'Rare wanderer'], 104: ['Resident few', 'Quiet dove'], 105: ['Resident lumpy', 'Patchy woodpecker'], 106: ['Buteo duplex', 'Twice-counted hawk'], 107: ['Partly here', 'Partial migrant']};
const NOWC = {101: 40, 102: 30, 103: 3, 104: 6, 105: 7, 106: 2, 107: 20}, OPPC = {101: 0, 102: 28, 103: 0, 104: 3, 105: 0, 106: 0, 107: 6};
(async () => {
  const srv = await require('./serve.js')(8775);
  const b = await chromium.launch(); const pg = await (await b.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block'})).newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); const asked = [];
  await pg.route(/^https?:\/\//, r => { const u = new URL(r.request().url()), h = u.hostname, P = u.searchParams;
    if(h === 'localhost' || /cdnjs/.test(h)) return r.continue();
    if(h === 'api.inaturalist.org'){ asked.push(u.pathname + ' month=' + P.get('month') + (P.get('taxon_id') ? ' taxa' : ''));
      if(u.pathname.endsWith('/observations')) return J(r, {total_results: P.get('month') === NOW ? 1000 : P.get('month') === OPP ? 900 : 5000});
      if(u.pathname.endsWith('/species_counts')){
        if(P.get('term_id')) return J(r, {total_results: 0, results: []});
        const ids = P.get('taxon_id') ? P.get('taxon_id').split(',').map(Number) : Object.keys(SP).map(Number), C = P.get('month') === OPP ? OPPC : NOWC;
        return J(r, {total_results: ids.length, results: ids.filter(i => C[i]).map(i => ({count: C[i], taxon: taxon(i, ...SP[i])}))}); }
      return J(r, {results: []}); }
    if(h === 'api.gbif.org'){ const months = P.getAll('month').join(','), opp = months === OPP;
      // GBIF: a winter-only species only it has, and the woodpecker, which GBIF records in summer too
      const counts = opp ? [{name: 'Resident lumpy Smith, 1900', count: 10}] : [{name: 'Gbifus hiemalis Jones, 1850', count: 20}, {name: 'Resident lumpy Smith, 1900', count: 6}, {name: 'Buteo duplex L.', count: 2}];
      return J(r, {count: opp ? 4000 : 2000, facets: [{counts}]}); }   // a much busier summer in GBIF
    return r.abort(); });
  await pg.goto('http://localhost:8775/index.html');
  await pg.evaluate(() => { localStorage.clear(); localStorage.setItem('wander.mode', '"nature"'); }); await pg.reload(); await pg.waitForTimeout(300);
  const out = await pg.evaluate(async () => {
    const s = await loadSeason(34.1425, -118.2551, 800);
    state.pos = {lat: 34.1425, lon: -118.2551}; state.place = 'Test'; state.lastLoadTime = Date.now();
    state.nature = {key: 'nature', lat: 34.1425, lon: -118.2551, season: s, speciesRadius: 800}; state.expanded.add('nature'); render();
    const sec = [...document.querySelectorAll('.layer')].find(x => /In season/.test(x.querySelector('h4').textContent));
    return {list: s.list.map(x => ({sci: x.sci, seasonal: x.seasonal, allYear: x.allYear, opp: x.opp})),
      tiles: Object.fromEntries([...sec.querySelectorAll('.sp')].map(a => [a.querySelector(':scope > i').textContent, a.querySelector(':scope > small').textContent])), intro: sec.querySelector('.ldesc').textContent};
  });
  let fails = 0; const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; };
  const v = sci => out.list.find(x => x.sci === sci) || {};
  console.log(JSON.stringify(out, null, 1));
  ok('winter visitor (40 now, none then) is seasonal', v('Visitor wintering').seasonal === true);
  ok('…and its tile says it is not recorded six months on', out.tiles['Visitor wintering'] === `Not recorded here in ${oppSpan}`);
  ok('seasonal ones come first', out.list[0].seasonal && out.list[1].seasonal);
  ok('common resident is here all year', v('Resident common').allYear === true && /Here all year/.test(out.tiles['Resident common']));
  ok('resident with few records (6 now, 3 then) is here all year, not seasonal', v('Resident few').allYear === true && !v('Resident few').seasonal);
  ok('a species with 3 records makes no claim either way', !v('Rarus rarus').seasonal && !v('Rarus rarus').allYear && /3 sightings/.test(out.tiles['Rarus rarus']));
  ok('none in summer on iNaturalist but 10 in GBIF: not seasonal', !v('Resident lumpy').seasonal && v('Resident lumpy').allYear);
  ok('a species only GBIF has, winter only, is seasonal', v('Gbifus hiemalis').seasonal === true && /Not recorded/.test(out.tiles['Gbifus hiemalis'] || ''));
  ok('2 sightings in both sources, busier summer: no claim (not counted twice, not scaled up)', !v('Buteo duplex').seasonal && !v('Buteo duplex').allYear);
  ok('20 now, 6 then: neither seasonal nor all year', !v('Partly here').seasonal && !v('Partly here').allYear && /20 sightings/.test(out.tiles['Partly here']));
  ok('intro names the opposite months', out.intro.includes(oppSpan));
  ok('no more iNaturalist requests than before (5: list, flowering, 2 effort counts, opposite season; group counts and name lookups as before)', asked.filter(a => !/iconic|\/taxa /.test(a)).length === 5); console.log('iNaturalist asked:', asked);
  // a season saved by an older version (share, seasonal, no allYear) makes no claim
  const old = await pg.evaluate(() => { state.nature.season = {month: 12, total: 9, list: [{sci: 'Old savedus', common: 'Old bird', count: 9, share: .8, seasonal: true, group: 'Bird', url: '#'}], flowering: []}; render();
    const sec = [...document.querySelectorAll('.layer')].find(x => /In season/.test(x.querySelector('h4').textContent)); return sec.querySelector('.sp small').textContent; });
  ok('a season saved by the old version shows its count, no claim', old === 'Bird · 9 sightings');
  console.log(fails ? 'FAIL' : 'PASS', 'errors', errs);
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
