// History "About this area" with an AI guide (ChatGPT's Tokoname file, simulated Nominatim and Wikipedia):
// the closed card says an AI guide waits inside; opened, Wikipedia's intro stays and the AI summary leads a labelled
// "From your AI guide · <area>" section (key points, finds, sources; its timeline joins the card's timeline); area summaries follow the nearby radius.
const {chromium} = require('playwright'); const fs = require('fs'); const path = require('path');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, {recursive: true});
const J = (r, body) => r.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)});
const ADDR = {quarter: '字仲井', city: 'Tokoname', province: 'Aichi Prefecture', 'ISO3166-2-lvl4': 'JP-23', country: 'Japan', country_code: 'jp'};
const NOM = {14: {name: '字仲井', addresstype: 'quarter', address: ADDR, extratags: null}, 12: {name: 'Tokoname', addresstype: 'city', address: ADDR, extratags: {wikidata: 'Q209683'}}};   // real answers, trimmed
const C = {lat: 34.88832, lon: 136.84567}, MI = 1609.34 / 111195;   // the guide's centre; one mile in degrees of latitude
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block'});
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/^https?:\/\//, r => { const u = new URL(r.request().url()), h = u.hostname, sp = u.searchParams;
    if(/cdnjs|fonts/.test(h)) return r.continue();
    if(h === 'nominatim.openstreetmap.org') return J(r, /search/.test(u.pathname) ? [] : NOM[sp.get('zoom')] || NOM[12]);
    if(h === 'www.wikidata.org') return J(r, {entities: Object.fromEntries((sp.get('ids') || 'Q209683').split('|').map(q => [q, {sitelinks: {enwiki: {title: 'Tokoname'}}}]))});
    if(/wikipedia\.org$/.test(h) && sp.get('titles')) return J(r, {query: {pages: sp.get('titles').split('|').map(t => ({title: t, extract: `${t} is a city in Aichi Prefecture, Japan. (stand-in Wikipedia text)`, fullurl: 'https://en.wikipedia.org/wiki/' + encodeURIComponent(t)}))}});
    if(/wikipedia\.org$/.test(h)) return J(r, {query: {pages: []}});
    if(h === 'query.wikidata.org') return J(r, {results: {bindings: []}});
    return r.abort(); });
  await pg.goto('file://' + path.resolve(__dirname, '..') + '/index.html'); await pg.evaluate(() => localStorage.clear()); await pg.reload(); await pg.waitForTimeout(400);
  let fails = 0; const ok = (t, c) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if(!c) fails++; };
  await pg.evaluate(t => importGuide(t), fs.readFileSync(path.join(__dirname, 'fixtures', 'tokoname-guide.json'), 'utf8'));
  const card = () => pg.evaluate(() => { const a = document.querySelector('#areaWrap .card.area'); return a ? {toggle: (a.querySelector('[data-act="areatoggle"]').getAttribute('aria-label') || '') + ' | ' + a.querySelector('[data-act="areatoggle"]').textContent, text: a.innerText,
    intro: (a.querySelector(':scope > p.text') || {}).textContent || '', gh: (a.querySelector('.gd .gh') || {}).textContent || '', gdLead: (a.querySelector('.gd > p.text') || {}).textContent || ''} : null; });

  await pg.evaluate(c => setManual(c.lat, c.lon), C); await pg.waitForFunction(()=>!state.loading && document.querySelector('#areaWrap .card.area'));
  let c = await card(); console.log('closed:', c && c.toggle);
  ok('closed card: one round button, "More about Tokoname", tagged AI guide', c && /^More about Tokoname, with your AI guide \| AI guide$/.test(c.toggle));
  await pg.evaluate(() => document.querySelector('#areaWrap').scrollIntoView()); await pg.screenshot({path: OUT + '/area-guide-closed.png'});
  await pg.click('#areaWrap [data-act="areatoggle"]'); await pg.waitForTimeout(400); c = await card();
  console.log('intro:', c.intro); console.log('heading:', c.gh);
  ok('opened: Wikipedia\'s intro stays at the top', /^Tokoname is a city in Aichi Prefecture/.test(c.intro));
  ok('…the AI summary leads the labelled section, named for the guide\'s area', /^From your AI guide · Tokoname, Aichi, Japan$/.test(c.gh) && /^Archaeological evidence from the municipality/.test(c.gdLead));
  ok('…with key points, local finds and sources; its 8-step timeline in the card\'s timeline (3.30.0)', /Six Ancient Kilns/.test(c.text) && /Middle Jomon period/.test(c.text) && /pipe-firing supports/.test(c.text) && /Japan Tourism Agency: Pottery Footpath/.test(c.text)
    && await pg.evaluate(() => { const s = TL.sets.get([...TL.sets.keys()].find(k => k.startsWith('a:'))); return !!s && s.ev.filter(e => e.srcs.includes('ai')).length === 8 && s.ev.some(e => /A Whisker Away depicted/.test(e.text)); }));
  ok('…no tag once open', /\| Show less$/.test(c.toggle.trim()));
  await pg.evaluate(() => document.querySelector('#areaWrap').scrollIntoView()); await pg.screenshot({path: OUT + '/area-guide-open.png'});

  // reach: 5 mi away no, 7 mi away no
  await pg.evaluate(c => setManual(c.lat + 5 * c.MI, c.lon), {...C, MI}); await pg.waitForFunction(()=>!state.loading && document.querySelector('#areaWrap .card.area')); c = await card();
  ok('5 mi from the guide\'s centre: the guide is out of range', c && !c.gh && await pg.evaluate(() => !state.areaGuide));
  await pg.evaluate(c => setManual(c.lat + 7 * c.MI, c.lon), {...C, MI}); await pg.waitForFunction(()=>!state.loading && document.querySelector('#areaWrap .card.area')); c = await card();
  ok('7 mi away: no AI guide on the area card', c && !c.gh && !/Six Ancient Kilns/.test(c.text) && await pg.evaluate(() => !state.areaGuide));

  // Nature follows the selected radius
  const nat = await pg.evaluate(c => { const g = {wander: 1, mode: 'nature', area: {name: 'Tokoname land', lat: c.lat, lon: c.lon, summary: 'Sandstone hills (stand-in).', ground: {}}, places: []};
    addGuide(g); state.mode = 'nature'; state.radius = 3219; const res = {}; state.pos = {lat: c.lat + 1.5 * c.MI, lon: c.lon}; applyGuides(); res.near = !!state.areaGuide;
    state.pos = {lat: c.lat + 4 * c.MI, lon: c.lon}; applyGuides(); res.far = !!state.areaGuide; state.mode = 'history'; return res; }, {...C, MI});
  ok('Nature: ground facts within 2 mi (1.5 mi yes, 4 mi no)', nat.near && !nat.far);
  console.log(fails ? 'FAIL' : 'PASS'); console.log('errors', errs); await b.close(); process.exit(fails ? 1 : 0);
})();
