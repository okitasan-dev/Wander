// What only the AI guide can find (3.39.0, the owner's picks from a guide's research notes). Places: a public spot to see
// them from ("Best seen from", with directions; the card's Google Maps link and Walk a loop go there), who lets you in
// (Access) and what hasn't been confirmed on site. The Nature land card: official figures in the section they belong to,
// beside the app's own; where the water goes; how people changed the land; local inventories. All three prompts ask for them.
const {chromium} = require('playwright');
const J = (r, body) => r.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)});
const C = {lat: 32.91423, lon: -117.0744};
const NATURE = {wander: 1, mode: 'nature', area: {name: 'Fairbrook', lat: C.lat, lon: C.lon, summary: 'Mesa and canyon land on Eocene sandstone.',
  ground: {bedrock: {name: 'Mission Valley Formation', rock: 'sandstone', age: 'Eocene'}, soil: 'Cobbly loam over a hardpan.',
    official: [{what: 'Elevation', value: '243 m', source: 'USGS 3DEP 1 m elevation', url: 'https://epqs.nationalmap.gov/'},
      {what: 'Soil map unit', value: 'Redding cobbly loam, 9–30% slopes (ReE)', source: 'USDA soil survey CA638'},
      {what: 'Rainfall, 30-year normal', value: '292 mm (11.5 in)', source: 'NOAA normals 1991–2020, Miramar NAS', url: 'https://www.ncei.noaa.gov/'},
      {what: 'Bedrock age', value: '42.8 ± 0.2 million years', source: 'CGS 2008, bentonite bed date'},
      {what: 'Groundwater depth', value: 'none in borings to 9 m', source: 'Renzulli geotechnical report'}],
    flow: 'Beeler Creek → Poway Creek → Los Peñasquitos Creek → Los Peñasquitos Lagoon',
    changes: [{date: '2003', text: 'The Cedar Fire burned about 95% of the Elliott reserve.', url: 'https://nrs.ucsd.edu/reserves/elliott/'},
      {date: '1960', text: 'Miramar Reservoir filled behind its dam.'}, {date: '1990s', text: 'The northern canyon was graded twice and filled.'}],
    inventories: [{title: 'City street-tree inventory', text: '10,690 public trees within 2 mi; commonest: eucalyptus (1,936), carrotwood (703), African fern pine (699).', url: 'https://webmaps.sandiego.gov/'}]}},
  places: [{id: null, name: 'Miramar Reservoir', kind: 'Reservoir', lat: 32.9145, lon: -117.0940, summary: 'A drinking-water reservoir.', seeToday: 'Waterbirds on the east arm.',
    view: {lat: 32.9156, lon: -117.0860, note: 'The public landing on the paved loop, east shore'}, access: 'City reservoir, paved loop open daily', notChecked: 'Current water level not checked.'},
    {id: null, name: 'Far away viewpoint', kind: 'Viewpoint', lat: 32.92, lon: -117.07, view: {lat: 33.5, lon: -117.07, note: 'too far'}}]};
(async () => {
  const srv = await require('./serve.js')(8804);
  const b = await chromium.launch(); const pg = await (await b.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block'})).newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/^https?:\/\//, r => { const h = new URL(r.request().url()).hostname;
    if(h === 'localhost' || /cdnjs|fonts\.|tile\.openstreetmap/.test(h)) return r.continue();
    if(h === 'nominatim.openstreetmap.org') return J(r, {name: 'Fairbrook', addresstype: 'suburb', address: {suburb: 'Fairbrook', city: 'San Diego', country_code: 'us'}, extratags: {}});
    if(h === 'query.wikidata.org') return J(r, {results: {bindings: []}});
    return r.abort(); });
  let fails = 0; const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; };
  await pg.goto('http://localhost:8804/index.html'); await pg.evaluate(() => { localStorage.clear(); localStorage.setItem('wander.mode', '"nature"'); }); await pg.reload(); await pg.waitForTimeout(400);

  // reading the guide: fields kept and cleaned, a viewpoint 65 km off dropped
  const g = await pg.evaluate(j => normalizeGuide(j), NATURE);
  ok('guide read: official figures, water path (split from "A → B"), changes, inventories', g.area.ground.official.length === 5 && g.area.ground.flow.join('|') === 'Beeler Creek|Poway Creek|Los Peñasquitos Creek|Los Peñasquitos Lagoon'
    && g.area.ground.changes.length === 3 && g.area.ground.inventories.length === 1);
  ok('…a place\'s viewpoint, access and what isn\'t checked kept; a viewpoint 65 km away dropped', g.places[0].view && g.places[0].view.note === 'The public landing on the paved loop, east shore'
    && g.places[0].access === 'City reservoir, paved loop open daily' && /water level/.test(g.places[0].notChecked) && g.places[1].view === null);

  await pg.evaluate(c => setManual(c.lat, c.lon), C); await pg.waitForFunction(() => !state.loading && state.loads > 0, null, {timeout: 30000});
  await pg.evaluate(j => { importGuide(JSON.stringify(j)); }, NATURE); await pg.waitForTimeout(600);
  await pg.evaluate(() => { state.nature = Object.assign(state.nature || {}, {loading: false, elev: 225, soil: {name: 'Luvisol', words: 'clay-enriched'}, water: {watershed: 'Carroll Canyon'}}); $('#guide').open = false; state.expanded.add('nature'); render(); });
  await pg.waitForTimeout(500);
  const land = await pg.evaluate(() => { const sec = h => { const s = [...document.querySelectorAll('#areaWrap .layer')].find(x => x.querySelector('h4').textContent === h); return s ? s.innerText : ''; };
    return {bedrock: sec('Bedrock'), ground: sec('Ground'), water: sec('Water'), climate: sec('Climate'), changes: sec('How people changed this land'), inv: sec('Local inventories'),
      order: [...document.querySelectorAll('#areaWrap .layer h4')].map(h => h.textContent)}; });
  console.log(JSON.stringify(land.order));
  ok('Ground: the app\'s 225 m and the official 243 m, both shown with their sources', /225 m|738 ft/.test(land.ground) && /Elevation\s*243 m/.test(land.ground) && /USGS 3DEP 1 m/.test(land.ground)
    && /Soil map unit\s*Redding cobbly loam/.test(land.ground) && /SoilGrids/.test(land.ground));
  ok('Climate: the 30-year normal with its station and period (a section of its own when the app had none)', /Rainfall, 30-year normal\s*292 mm/.test(land.climate) && /Miramar NAS/.test(land.climate));
  ok('Bedrock: the dated age; Water: the groundwater figure', /Bedrock age\s*42\.8/.test(land.bedrock) && /Groundwater depth/.test(land.water));
  ok('Water: where the water goes, in order', /Where the water goes\s*Beeler Creek → Poway Creek → Los Peñasquitos Creek → Los Peñasquitos Lagoon/.test(land.water));
  ok('How people changed this land: oldest first (1960, 1990s, 2003)', /1960[\s\S]*1990s[\s\S]*2003/.test(land.changes) && /Cedar Fire/.test(land.changes));
  ok('Local inventories: the street-tree count', /City street-tree inventory/.test(land.inv) && /10,690 public trees/.test(land.inv));
  ok('…the new sections after Shaping forces / Plants', land.order.indexOf('How people changed this land') > land.order.indexOf('Climate'));
  await pg.evaluate(() => document.querySelector('#areaWrap .layer .offl').closest('.layer').scrollIntoView({block: 'start'})); await pg.waitForTimeout(200);
  await pg.screenshot({path: require('./paths').OUT + '/guide-extras-land.png'});

  // the reservoir's card: Best seen from (with directions), Access, Not checked on site; Google Maps and the walk go to the landing
  const card = await pg.evaluate(() => { const it = [...state.items.values()].find(i => i.ai && i.ai.name === 'Miramar Reservoir'); if(!it) return null;
    state.expanded.add(it.key); render(); const el = document.querySelector(`article[data-key="${CSS.escape(it.key)}"]`);
    const gm = [...el.querySelectorAll('.actions a')].find(a => a.textContent === 'Google Maps');
    return {text: el.innerText, gm: gm && gm.href, dir: (el.querySelector('.see a') || {}).href, key: it.key}; });
  console.log(card && card.text.slice(0, 400));
  ok('the card: "Best seen from" the landing, "Access", "Not checked on site"', card && /Best seen from\s*The public landing on the paved loop, east shore/.test(card.text) && /Access\s*City reservoir/.test(card.text) && /Not checked on site\s*Current water level/.test(card.text));
  ok('"Directions there" and the card\'s Google Maps link go to the landing, not the water', card && /query=32\.915600,-117\.086000/.test(card.dir) && /query=32\.915600,-117\.086000/.test(card.gm));
  await pg.evaluate(k => document.querySelector(`article[data-key="${CSS.escape(k)}"] .see`).scrollIntoView({block: 'center'}), card.key); await pg.waitForTimeout(200);
  await pg.screenshot({path: require('./paths').OUT + '/guide-extras-card.png'});
  const walk = await pg.evaluate(() => { state.radius = 3219; render(); const a = document.querySelector('#lgTools a[data-tool="walk"]'); return a && new URL(a.href).searchParams.get('waypoints'); });
  ok('Walk a loop stops at the landing', !!walk && walk.split('|').includes('32.915600,-117.086000') && !walk.split('|').includes('32.914500,-117.094000'));

  // merging a newer guide keeps the older one's extras and adds to them
  const m = await pg.evaluate(j => { const a = normalizeGuide(j), b = normalizeGuide({...j, area: {...j.area, ground: {official: [{what: 'Elevation', value: '242.7 m', source: 'USGS EPQS'}], changes: [{date: '2017', text: 'Pure Water work began.'}]}}});
    return mergeGround(a.area.ground, b.area.ground); }, NATURE);
  ok('merging guides: the newer figure for the same measure wins, changes add up, the water path and inventory stay', m.official.find(x => x.what === 'Elevation').value === '242.7 m' && m.official.length === 5
    && m.changes.length === 4 && m.flow.length === 4 && m.inventories.length === 1);

  // the prompts ask for all of it
  const pr = await pg.evaluate(() => ({nat: naturePrompt(false, 805), hist: (state.mode = 'history', guidePrompt(false, 805)), far: farPrompt('springs', false, 40234)}));
  ok('Nature prompt asks for view, access, notChecked, official, flow, changes and inventories', ['"view":{', '"access":', '"notChecked":', '"official":[', '"flow":[', '"changes":[', '"inventories":['].every(k => pr.nat.includes(k))
    && /from official records only/.test(pr.nat) && /notChecked says/.test(pr.nat));
  ok('History prompt asks for view, access and notChecked', ['"view":{', '"access":', '"notChecked":'].every(k => pr.hist.includes(k)) && /view is a public spot/.test(pr.hist) && !pr.hist.includes('"official":['));
  ok('hot-springs prompt asks for view and notChecked', ['"view":{', '"notChecked":'].every(k => pr.far.includes(k)) && /notChecked says/.test(pr.far));
  console.log(fails ? 'FAIL' : 'PASS', 'errors', errs);
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
